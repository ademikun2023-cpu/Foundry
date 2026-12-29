"use client";
import { useEffect, useState } from "react";
import { logActivity } from "@/lib/client";
import { Copy, Mail, FileCheck2 } from "@/components/icons";
import type {
  AgencyProfile,
  DraftOptions,
  Audit,
  AuditChanges,
  Outreach,
} from "@/lib/types";
import { draftEvidence, suggestFocus } from "@/lib/outreach";
import ChoiceGroup from "./choice-group";
export default function OutreachEditor({
  audit,
  profile,
  aiAvailable,
  onDraft,
  onUpdate,
}: {
  audit: Audit;
  profile: AgencyProfile;
  aiAvailable: boolean;
  onDraft: (a: Audit, options?: DraftOptions) => Promise<Outreach>;
  onUpdate: (id: string, changes: AuditChanges) => Promise<void>;
}) {
  const [draft, setDraft] = useState(audit.outreach),
    [service, setService] = useState(
      audit.outreach?.service ?? profile.service,
    ),
    [focus, setFocus] = useState<DraftOptions["focus"]>(audit.outreach?.focus),
    [instructions, setInstructions] = useState(""),
    [useAI, setUseAI] = useState(false),
    [tone, setTone] = useState(audit.outreach?.tone ?? profile.tone),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  useEffect(() => setDraft(audit.outreach), [audit.outreach]);
  const choices = draftEvidence(audit);
  const selected =
    choices.find((item) => item.id === focus) ?? suggestFocus(choices, service);
  const requestAI = Boolean(aiAvailable && selected && useAI);
  const original = choices.find((item) => item.id === draft?.focus);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="report-body">
      <div className="outreach-intro">
        <span className="soft-icon">
          <Mail size={23} />
        </span>
        <div>
          <span className="eyebrow">FROM FINDING TO FIRST CONVERSATION</span>
          <h3>A specific reason to reach out.</h3>
        </div>
      </div>
      <p className="muted-copy">
        Pick a finding to lead with. You can edit the email, DM and follow-up
        before copying them.
      </p>
      {choices.length > 0 && (
        <ChoiceGroup
          label="Lead with"
          variant="chips"
          value={focus ?? "auto"}
          disabled={busy}
          onChange={(value) => setFocus(value === "auto" ? undefined : value)}
          options={[
            { value: "auto" as const, label: "Best match" },
            ...choices.map((item) => ({
              value: item.id,
              label: item.id === "reviews" ? "Review gap" : item.title,
            })),
          ]}
        />
      )}
      <div className="draft-evidence" aria-live="polite">
        <FileCheck2 size={19} style={{ flexShrink: 0 }} />
        <div>
          <strong>{selected?.title ?? "Introduction"}</strong>
          <p>
            {selected?.fact ??
              "No finding matches this service. The draft will ask about the business instead of claiming a problem."}
          </p>
          {selected && (
            <small>
              {selected.source} ·{" "}
              {new Date(audit.createdAt).toLocaleDateString()}
            </small>
          )}
        </div>
      </div>
      <div className="outreach-options">
        <label>
          Service you offer
          <input
            disabled={busy}
            value={service}
            onChange={(e) => setService(e.target.value)}
            maxLength={160}
          />
        </label>
        <ChoiceGroup<AgencyProfile["tone"]>
          disabled={busy}
          label="Tone"
          value={tone}
          onChange={setTone}
          options={[
            { value: "friendly", label: "Friendly" },
            { value: "direct", label: "Direct" },
          ]}
        />
      </div>
      {aiAvailable && selected && (
        <ChoiceGroup
          label="Drafting method"
          variant="chips"
          disabled={busy}
          value={useAI ? "ai" : "template"}
          onChange={(value) => setUseAI(value === "ai")}
          options={[
            { value: "template", label: "Standard" },
            { value: "ai", label: "Claude · Paid" },
          ]}
        />
      )}
      {requestAI && (
        <label className="writing-brief">
          Writing preferences
          <textarea
            rows={3}
            maxLength={500}
            disabled={busy}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Keep it conversational. Offer a quick screen recording instead of a call."
          />
          <small>
            Claude will receive the business name, selected finding, audit date,
            service, tone and these preferences. Your private notes stay here.
          </small>
        </label>
      )}
      <button
        className="btn primary"
        disabled={busy || service.trim().length < 2}
        onClick={() =>
          action(async () => {
            if (
              draft &&
              JSON.stringify(draft) !== JSON.stringify(audit.outreach) &&
              !confirm("Replace your unsaved draft edits?")
            )
              return;
            const next = await onDraft(audit, {
              service: service.trim(),
              tone,
              focus: selected?.id,
              useAI: requestAI,
              instructions: requestAI ? instructions : undefined,
            });
            setDraft(next);
            if (requestAI && next.source !== "ai")
              setMessage(
                "AI suggestions weren’t available or didn’t pass the evidence check. A template was used instead.",
              );
          })
        }
      >
        <Mail size={16} />
        {busy ? "Working…" : draft ? "Regenerate drafts" : "Generate drafts"}
      </button>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      {draft && (
        <>
          <div className="draft-meta">
            {draft.source === "ai"
              ? "AI-assisted draft"
              : "Evidence-based template"}{" "}
            {original && <>· {original.title} </>}· Nothing has been sent
          </div>
          <div className="stack-form">
            <label>
              Email subject
              <input
                disabled={busy}
                value={draft.subject}
                maxLength={200}
                onChange={(e) =>
                  setDraft({ ...draft, subject: e.target.value })
                }
              />
            </label>
            <label>
              Email
              <textarea
                rows={10}
                maxLength={6000}
                disabled={busy}
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
            </label>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                action(async () => {
                  await navigator.clipboard.writeText(
                    `Subject: ${draft.subject}\n\n${draft.email}`,
                  );
                  if (!audit.demo) logActivity("copy");
                  setMessage("Email copied.");
                })
              }
            >
              <Copy size={15} />
              Copy email
            </button>
            <label>
              Short DM
              <textarea
                rows={4}
                maxLength={2000}
                disabled={busy}
                value={draft.dm || ""}
                onChange={(e) => setDraft({ ...draft, dm: e.target.value })}
              />
            </label>
            <button
              className="btn"
              disabled={busy || !draft.dm}
              onClick={() =>
                action(async () => {
                  await navigator.clipboard.writeText(draft.dm!);
                  if (!audit.demo) logActivity("copy");
                  setMessage("DM copied.");
                })
              }
            >
              <Copy size={15} />
              Copy DM
            </button>
            <label>
              Follow-up
              <textarea
                rows={5}
                maxLength={4000}
                disabled={busy}
                value={draft.followUp}
                onChange={(e) =>
                  setDraft({ ...draft, followUp: e.target.value })
                }
              />
            </label>
            <div className="button-row">
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await navigator.clipboard.writeText(draft.followUp);
                    if (!audit.demo) logActivity("copy");
                    setMessage("Follow-up copied.");
                  })
                }
              >
                <Copy size={15} />
                Copy follow-up
              </button>
              <button
                className="btn primary"
                disabled={
                  busy ||
                  JSON.stringify(draft) === JSON.stringify(audit.outreach)
                }
                onClick={() =>
                  action(async () => {
                    await onUpdate(audit.id, { outreach: draft });
                    setMessage("Draft edits saved.");
                  })
                }
              >
                Save all edits
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
