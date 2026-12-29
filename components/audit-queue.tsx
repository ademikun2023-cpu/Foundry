"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  FileUp,
  LoaderCircle,
  RefreshCw,
} from "@/components/icons";
import { api, downloadFile } from "@/lib/client";
import { websiteLabel } from "@/lib/website";
import {
  inspectImport,
  ImportError,
  type PreviewOutcome,
} from "@/lib/import-prospects";
import type { Audit, AuditJob, Business } from "@/lib/types";
export default function AuditQueue({
  remaining,
  onUsage,
  demo,
  inbox,
  reload,
  showForm,
  onAudits,
  onOpen,
}: {
  remaining: number;
  onUsage: () => void;
  demo: boolean;
  inbox: Business[];
  reload: () => void;
  showForm: boolean;
  onAudits: (a: Audit[]) => void;
  onOpen: (id: string) => void;
}) {
  const [jobs, setJobs] = useState<AuditJob[]>([]),
    [text, setText] = useState(""),
    [duplicates, setDuplicates] = useState(0),
    [preview, setPreview] = useState<Business[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [chosen, setChosen] = useState<string[]>([]),
    [filter, setFilter] = useState(""),
    [expanded, setExpanded] = useState(false);
  const activeRef = useRef(false);
  const inboxRequest = useRef<string | null>(null);
  const requestId = useRef<string | null>(null),
    previous = useRef(""),
    onAuditsRef = useRef(onAudits),
    hasPending = useRef(false);
  onAuditsRef.current = onAudits;
  const refresh = useCallback(async () => {
    const result = await api<{ jobs: AuditJob[] }>("/api/jobs");
    setJobs(result.jobs);
    hasPending.current = result.jobs.some(
      (j) => j.status === "queued" || j.status === "running",
    );
    const signature = result.jobs
      .filter((j) => j.status === "completed")
      .map((j) => j.id)
      .join();
    if (signature !== previous.current) {
      const { audits } = await api<{ audits: Audit[] }>("/api/audits");
      previous.current = signature;
      if (activeRef.current) onAuditsRef.current(audits);
    }
    return result.jobs;
  }, []);
  useEffect(() => {
    if (demo) {
      setJobs([]);
      return;
    }
    activeRef.current = true;
    let active = true;
    async function sync() {
      if (!active || document.hidden) return;
      try {
        await refresh();
      } catch {
        if (active)
          setError(
            "Queue updates are unavailable. Refresh to check your saved progress.",
          );
      }
    }
    void sync();
    // Recover persisted queued jobs after interrupted deployments; no extra usage is charged.
    void api("/api/jobs", { action: "resume" }).catch(() => {});
    const timer = setInterval(() => {
      if (hasPending.current) void sync();
    }, 5000);
    const visible = () => {
      if (!document.hidden) void sync();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      activeRef.current = false;
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [demo, refresh]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
      onUsage();
    }
  }
  function trackPreview(reason: PreviewOutcome) {
    if (!demo) void api("/api/daily/preview", { reason }).catch(() => {});
  }
  function updateText(value: string) {
    setDuplicates(0);
    setText(value);
    setPreview([]);
    setError("");
    requestId.current = null;
  }
  const running = jobs.filter(
    (j) => j.status === "running" || j.status === "queued",
  );
  const selected = inbox.filter((b) => chosen.includes(b.website!));
  const visible = jobs
    .filter((j) => j.status !== "completed" || jobs.indexOf(j) < 5)
    .slice(0, 10);
  const stalled = running.some((j) =>
    j.status === "queued"
      ? Date.now() - Date.parse(j.created_at) > 300000
      : j.started_at && Date.now() - Date.parse(j.started_at) > 300000,
  );
  return (
    <div className="audit-queue">
      {showForm && (
        <section className="bulk-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">LESS COPYING. MORE PROSPECTING.</span>
              <h2>Audit a list of websites.</h2>
              <p>Save up to 500 leads from a CSV. Audit up to 5 at a time.</p>
            </div>
            <button
              className="btn"
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
            >
              <FileUp size={16} />
              {expanded ? "Close import" : "Import websites"}
            </button>
          </div>
          {expanded && (
            <div className="bulk-form">
              <label>
                One domain per line, or a CSV with name and website columns
                <textarea
                  rows={5}
                  value={text}
                  onChange={(e) => updateText(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={"example.com\nanother-business.com"}
                  onPaste={(e) => {
                    const t = e.currentTarget;
                    if (
                      t.value.length -
                        (t.selectionEnd - t.selectionStart) +
                        e.clipboardData.getData("text").length >
                      50000
                    ) {
                      e.preventDefault();
                      trackPreview("size");
                      setError("Paste a smaller list. Nothing was pasted.");
                    }
                  }}
                  maxLength={50000}
                />
              </label>
              <div className="button-row">
                <label className="btn file-button">
                  <FileUp size={15} />
                  Choose CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      e.target.value = "";
                      updateText("");
                      if (file.size > 50000) {
                        trackPreview("size");
                        setError("Choose a CSV smaller than 50 KB.");
                        return;
                      }
                      try {
                        updateText(await file.text());
                      } catch {
                        trackPreview("file");
                        setError(
                          "Could not read this file. Try exporting your CSV again.",
                        );
                      }
                    }}
                  />
                </label>
                <button
                  className="text-link"
                  onClick={() =>
                    downloadFile(
                      "foundry-import-template.csv",
                      "name,website\nExample business,example.com\n",
                      "text/csv",
                    )
                  }
                >
                  Download template
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    try {
                      const result = inspectImport(text);
                      setPreview(result.items);
                      setDuplicates(result.duplicates);
                      if (result.duplicates) trackPreview("duplicates");
                      setError("");
                    } catch (e) {
                      trackPreview(
                        e instanceof ImportError ? e.reason : "file",
                      );
                      setError((e as Error).message);
                    }
                  }}
                >
                  Preview import
                </button>
              </div>
              {preview.length > 0 && (
                <>
                  {duplicates > 0 && (
                    <p role="status">
                      {duplicates} duplicate {duplicates === 1 ? "row" : "rows"}{" "}
                      skipped in this file.
                    </p>
                  )}
                  <ul className="import-preview">
                    {preview.map((b) => (
                      <li key={b.website}>
                        <Check size={14} />
                        <strong>{b.name}</strong>
                        <span>{websiteLabel(b.website!)}</span>
                      </li>
                    ))}
                  </ul>
                  {!demo && (
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          const { added, skipped } = await api<{
                            added: number;
                            skipped: number;
                          }>("/api/daily", { text });
                          setNotice(
                            added +
                              " added to your inbox. " +
                              skipped +
                              " skipped (duplicate or already saved).",
                          );
                          updateText("");
                          setExpanded(false);
                          reload();
                        })
                      }
                    >
                      Save {preview.length} to inbox · no credits
                    </button>
                  )}
                  {demo ? (
                    <a className="btn primary" href="/login?mode=signup">
                      Create your free account
                      <ArrowRight size={16} />
                    </a>
                  ) : (
                    preview.length <= 5 && (
                      <button
                        className="btn primary"
                        disabled={
                          busy ||
                          running.length > 0 ||
                          preview.length > remaining
                        }
                        onClick={() =>
                          action(async () => {
                            requestId.current ??= crypto.randomUUID();
                            await api("/api/jobs", {
                              action: "create",
                              requestId: requestId.current,
                              businesses: preview,
                            });
                            setNotice(
                              `${preview.length} websites queued. You can leave this page; progress is saved.`,
                            );
                            setText("");
                            setPreview([]);
                            requestId.current = null;
                          })
                        }
                      >
                        {busy ? (
                          <LoaderCircle className="spin" size={16} />
                        ) : (
                          <ArrowRight size={16} />
                        )}
                        Queue {preview.length} audits
                      </button>
                    )
                  )}
                  <small>
                    {preview.length > remaining
                      ? `You have ${remaining} credits left. Save this list to your inbox for free and audit fewer sites at a time.`
                      : "Each queued website uses one credit. Duplicate URLs are removed."}
                  </small>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {!demo && inbox.length > 0 && (
        <section className="queue-card">
          <div className="section-heading">
            <div>
              <h2>Lead inbox · {inbox.length}</h2>
              <p>Pick up to five websites. Completed audits leave the inbox.</p>
            </div>
            <button
              className="btn primary"
              disabled={
                !selected.length ||
                selected.length > remaining ||
                busy ||
                !!running.length
              }
              onClick={() =>
                action(async () => {
                  inboxRequest.current ??= crypto.randomUUID();
                  await api("/api/jobs", {
                    action: "create",
                    requestId: inboxRequest.current,
                    businesses: selected,
                  });
                  setNotice(
                    selected.length + " queued. See audit activity below.",
                  );
                  setChosen([]);
                  inboxRequest.current = null;
                })
              }
            >
              Audit selected · {selected.length} credits
            </button>
          </div>
          <input
            aria-label="Filter leads"
            value={filter}
            placeholder="Search imported leads"
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="lead-list">
            {inbox
              .filter((b) =>
                (b.name + " " + b.website)
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
              )
              .map((b) => {
                const url = b.website!,
                  checked = selected.includes(b);
                return (
                  <div className="hub-row" key={url}>
                    <label className="deal-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          busy ||
                          (!checked &&
                            selected.length >= Math.min(5, remaining))
                        }
                        onChange={() => {
                          inboxRequest.current = null;
                          setChosen(
                            checked
                              ? chosen.filter((v) => v !== url)
                              : [...chosen, url],
                          );
                        }}
                      />
                      <span>
                        {b.name}
                        <small>{websiteLabel(url)}</small>
                      </span>
                    </label>
                    <button
                      className="text-link"
                      disabled={busy || !!running.length}
                      onClick={() =>
                        action(async () => {
                          await api("/api/daily", { website: url }, "DELETE");
                          setChosen(chosen.filter((v) => v !== url));
                          inboxRequest.current = null;
                          reload();
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      {!demo && visible.length > 0 && (
        <section className="queue-card">
          <div className="section-heading">
            <div>
              <h2>
                {running.length
                  ? `${running.length} audits in progress`
                  : "Recent audit activity"}
              </h2>
              <p>Results are saved as each website finishes.</p>
            </div>
            {stalled && (
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await api("/api/jobs", { action: "resume" });
                  })
                }
              >
                <RefreshCw size={15} />
                Resume unfinished
              </button>
            )}
          </div>
          <div className="queue-list" aria-live="polite">
            {visible.map((j) => (
              <div key={j.id} className="queue-row">
                <span className={`job-status ${j.status}`}>
                  {j.status === "running" ? (
                    <LoaderCircle className="spin" size={15} />
                  ) : j.status === "completed" ? (
                    <Check size={15} />
                  ) : (
                    <span />
                  )}
                </span>
                <div>
                  <strong>{j.business.name}</strong>
                  <small>
                    {j.error ||
                      (j.status === "running"
                        ? "Checking website and mobile performance…"
                        : j.status === "queued"
                          ? "Waiting to start"
                          : j.status === "completed"
                            ? "Report saved"
                            : "Could not complete")}
                  </small>
                </div>
                {j.audit_id ? (
                  <button
                    className="text-link"
                    onClick={() => onOpen(j.audit_id!)}
                  >
                    Open report
                    <ArrowRight size={14} />
                  </button>
                ) : j.status === "failed" && j.attempts < 3 ? (
                  <button
                    className="btn small"
                    disabled={busy}
                    onClick={() =>
                      action(async () => {
                        await api("/api/jobs", { action: "retry", id: j.id });
                      })
                    }
                  >
                    Retry
                  </button>
                ) : (
                  <span className="queue-label">{j.status}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
