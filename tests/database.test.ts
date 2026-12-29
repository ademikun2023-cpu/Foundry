import { authFields } from "./auth-fixture";
import { usdCents } from "../lib/plans";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
const userA = "11111111-1111-4111-8111-111111111111",
  userB = "22222222-2222-4222-8222-222222222222";
test("database migration enforces ownership, quotas and billing authority", async (t) => {
  const db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values('${userA}'),('${userB}');`,
  );
  await db.exec(authFields);
  // Reproduce Supabase's direct default grants, not just vanilla PostgreSQL.
  await db.exec(
    "alter default privileges in schema public grant execute on functions to anon, authenticated, service_role",
  );
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(migrations))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(await readFile(new URL(file, migrations), "utf8"));
  }
  await db.exec(
    `grant usage on schema public to authenticated,anon,service_role;set role authenticated;set request.jwt.claim.sub='${userA}';`,
  );
  await t.test("new accounts start on free with zero usage", async () => {
    const { rows } = await db.query<{
      account: { plan: string; usage: { used: number }[] };
    }>("select get_account() as account");
    assert.equal(rows[0].account.plan, "free");
    assert.ok(rows[0].account.usage.every((u) => u.used === 0));
  });
  await t.test("five free uses are shared across searches and audits", async () => {
    const values = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        db.query<{ result: { allowed: boolean } }>(
          "select consume_usage($1) as result", [i % 2 ? "audit" : "search"],
        ),
      ),
    );
    assert.equal(values.filter((v) => v.rows[0].result.allowed).length, 5);
    const { rows } = await db.query<{ usage: { action: string; used: number; allowance: number }[] }>(
      "select get_account()->'usage' as usage",
    );
    assert.deepEqual(rows[0].usage.find((u) => u.action === "audit"), {
      action: "audit", used: 5, allowance: 5,
    });
    await assert.rejects(db.query("select private.reserve_usage($1,'audit')", [userB]));
    await assert.rejects(db.query("select claim_due_watch($1,now(),now())", [userA]));
    assert.equal((await db.query<{ ok: boolean }>("select consume_usage('outreach')->'allowed' as ok")).rows[0].ok, true);
  });
  await t.test(
    "server creates evidence; owner can read and annotate it",
    async () => {
      await db.exec("reset role");
      await db.query("insert into audits(user_id,payload) values($1,$2)", [
        userA,
        JSON.stringify({ business: { name: "A business" } }),
      ]);
      await db.exec("set role authenticated");
      const { rows } = await db.query("select * from audits");
      assert.equal(rows.length, 1);
      await db.query("update audits set notes='My note',stage='Contacted'");
      await assert.rejects(db.query("update audits set payload='{}'"));
      await assert.rejects(
        db.query("insert into audits(user_id,payload) values($1,$2)", [
          userA,
          "{}",
        ]),
      );
    },
  );
  await t.test(
    "second account cannot read, update, delete or insert the first account’s data",
    async () => {
      await db.exec(`set request.jwt.claim.sub='${userB}'`);
      assert.equal((await db.query("select * from audits")).rows.length, 0);
      assert.equal(
        (await db.query("update audits set notes='hijacked' returning id")).rows
          .length,
        0,
      );
      assert.equal(
        (await db.query("delete from audits returning id")).rows.length,
        0,
      );
      await assert.rejects(
        db.query("insert into audits(user_id,payload) values($1,$2)", [
          userA,
          "{}",
        ]),
      );
    },
  );
  await t.test(
    "authenticated users cannot set their plan or forge a webhook",
    async () => {
      await assert.rejects(db.query("update accounts set plan='agency'"));
      await assert.rejects(
        db.query(
          "select apply_subscription('fake',1,'cus_test','sub_test','agency','active',now())",
        ),
      );
      await assert.rejects(db.query("update usage_counters set used=0"));
    },
  );
  await t.test("monthly allowance cannot be exceeded", async () => {
    await db.exec(
      `reset role;delete from usage_counters where user_id='${userA}' and length(period)>7;set role authenticated;set request.jwt.claim.sub='${userA}';`,
    );
    const { rows } = await db.query<{
      result: { allowed: boolean; reason: string };
    }>("select consume_usage('audit') as result");
    assert.equal(rows[0].result.allowed, false);
    assert.match(rows[0].result.reason, /Monthly/);
  });
  await t.test("scheduled checks respect the same pool, reset monthly and claim once", async () => {
    await db.exec("reset role; set role service_role");
    const claim = () => db.query<{ ok: boolean }>(
      "select claim_due_watch(id,watch_next,now()+interval '1 hour') as ok from audits where user_id=$1",
      [userA],
    );
    await db.query("update audits set watch_next=now() where user_id=$1", [userA]);
    assert.equal((await claim()).rows[0].ok, false);
    assert.equal((await db.query<{ paused: boolean }>(
      "select watch_next = (date_trunc('month',now() at time zone 'UTC')+interval '1 month') at time zone 'UTC' as paused from audits where user_id=$1", [userA],
    )).rows[0].paused, true);
    await db.query("update usage_counters set period='2020-01' where user_id=$1 and length(period)=7", [userA]);
    await db.query("update audits set watch_next=now() where user_id=$1", [userA]);
    assert.equal((await claim()).rows[0].ok, true);
    assert.equal((await claim()).rows[0].ok, false);
    assert.equal((await db.query<{ used: number }>(
      "select private.month_used($1,'free','audit') as used", [userA],
    )).rows[0].used, 1);
    await db.exec("reset role");
  });
  await t.test("active paid accounts keep separate quotas and burst protection", async () => {
    await db.exec(`update accounts set plan='starter',subscription_status='active',
      subscription_expires_at=now()+interval '1 day' where user_id='${userA}';
      set role authenticated;set request.jwt.claim.sub='${userA}';`);
    const spend = async (action: string) =>
      (await db.query<{ result: { allowed: boolean; allowance: number; reason: string } }>(
        "select consume_usage($1) as result", [action],
      )).rows[0].result;
    for (let i = 0; i < 5; i++) assert.equal((await spend("search")).allowed, true);
    assert.match((await spend("search")).reason, /minute/);
    assert.equal((await spend("audit")).allowance, 100);
    await db.exec(`reset role;update accounts set subscription_expires_at=now()-interval '1 day'
      where user_id='${userA}'; set role authenticated`);
    assert.match((await spend("audit")).reason, /Monthly/);
    await db.exec("reset role");
  });
  await t.test(
    "webhooks are idempotent and older events cannot downgrade newer state",
    async () => {
      await db.exec(
        `reset role;update accounts set stripe_customer_id='cus_test' where user_id='${userA}';select apply_subscription('evt_new',200,'cus_test','sub_test','growth','active',now()+interval '1 month');select apply_subscription('evt_old',100,'cus_test','sub_test','free','canceled',now());select apply_subscription('evt_new',201,'cus_test','sub_test','free','canceled',now());`,
      );
      const { rows } = await db.query<{ plan: string }>(
        `select plan from accounts where user_id='${userA}'`,
      );
      assert.equal(rows[0].plan, "growth");
    },
  );
  await t.test("expired paid plans cannot retain paid allowances", async () => {
    await db.exec(
      `update accounts set subscription_expires_at=now()-interval '1 day' where user_id='${userA}';set role authenticated;set request.jwt.claim.sub='${userA}';`,
    );
    const { rows } = await db.query<{ account: { plan: string } }>(
      "select get_account() as account",
    );
    assert.equal(rows[0].account.plan, "free");
  });
  await t.test(
    "Paystack checkout reservations serialize, and payments enforce ownership, prices and idempotency",
    async () => {
      await db.exec(
        `reset role;update accounts set stripe_customer_id=null,subscription_status=null,subscription_expires_at=null where user_id='${userA}';set role service_role`,
      );
      const reserve = (ref: string) =>
        db.query<{ result: { reference: string; fresh: boolean } }>(
          "select reserve_paystack_checkout($1,$2,'PLN_year','starter','yearly','owner@example.com') as result",
          [userA, ref],
        );
      const reserved = await Promise.all([
        reserve("foundry-one"),
        reserve("foundry-two"),
      ]);
      assert.equal(reserved.filter((r) => r.rows[0].result.fresh).length, 1);
      assert.equal(
        reserved[0].rows[0].result.reference,
        reserved[1].rows[0].result.reference,
      );
      const ref = reserved[0].rows[0].result.reference;
      const pay = (
        reference: string,
        amount = 7400,
        currency = "USD",
        date = new Date().toISOString(),
      ) =>
        db.query(
          "select apply_paystack_payment($1,$2,'CUS_test','PLN_year','starter','yearly',$3,$4,$5)",
          [reference, userA, amount, currency, date],
        );
      await assert.rejects(pay(ref, 1529));
      await assert.rejects(pay(ref, 7400, "NGN"));
      await assert.rejects(
        db.query(
          "select apply_paystack_payment($1,$2,'CUS_test','PLN_year','starter','yearly',7400,'USD',now())",
          [ref, userB],
        ),
      );
      await pay(ref);
      const before = (
        await db.query<{ subscription_expires_at: Date }>(
          "select subscription_expires_at from accounts where user_id=$1",
          [userA],
        )
      ).rows[0];
      await pay(ref, 7400, "USD", new Date(Date.now() + 60000).toISOString());
      const after = (
        await db.query<{ subscription_expires_at: Date }>(
          "select subscription_expires_at from accounts where user_id=$1",
          [userA],
        )
      ).rows[0];
      assert.deepEqual(before, after);
      assert.equal(
        (await db.query("select * from paystack_payments")).rows.length,
        1,
      );
      await assert.rejects(pay("unknown-renewal"));
      await db.query(
        "update accounts set paystack_subscription_code='SUB_test',paystack_status='non-renewing' where user_id=$1",
        [userA],
      );
      await pay(
        "older-renewal",
        7400,
        "USD",
        new Date(Date.now() - 86400000).toISOString(),
      );
      assert.deepEqual(
        (
          await db.query(
            "select subscription_expires_at from accounts where user_id=$1",
            [userA],
          )
        ).rows[0],
        before,
      );
      await db.exec(
        `set role authenticated;set request.jwt.claim.sub='${userA}'`,
      );
      assert.equal(
        (await db.query<{ a: { plan: string } }>("select get_account() as a"))
          .rows[0].a.plan,
        "starter",
      );
      await assert.rejects(reserve("fake"));
      await assert.rejects(pay("fake"));
      await assert.rejects(db.query("select * from paystack_payments"));
      await assert.rejects(
        db.query("update accounts set paystack_customer_code='CUS_other'"),
      );
    },
  );
  await t.test(
    "anonymous callers cannot consume quotas or see audits",
    async () => {
      await db.exec("reset role;set role anon");
      await assert.rejects(db.query("select consume_usage('audit')"));
      await assert.rejects(db.query("select * from audits"));
    },
  );
  await t.test(
    "founder metrics require a verified, provisioned account and exclude it by default",
    async () => {
      await assert.rejects(
        db.query("select founder_metrics()"),
        /permission denied/,
      );
      await db.exec(`reset role;
      update auth.users set email='owner@example.org', email_confirmed_at=now() where id='${userA}';
      insert into private.founder_access values ('${userA}', 'owner@example.org');
      insert into audits(user_id,payload,created_at) values
        ('${userB}','{}',now()),('${userB}','{}',now()-interval '1 day');
      set role service_role;
      select record_import('${userA}','file',0,0), record_import('${userB}','saved',2,1),
        record_import('${userB}','quotes',0,0),record_import('${userB}','quotes',0,0),
        record_import('${userB}','duplicates',0,0);
      reset role;
      set role authenticated; set request.jwt.claim.sub='${userB}'`);
      await assert.rejects(db.query("select * from private.import_health"),/permission denied/);
      await assert.rejects(db.query("select private.import_summary(true)"),/Founder access required/);
      await assert.rejects(db.query(`select record_import('${userB}','file',0,0)`),/permission denied/);
      await assert.rejects(
        db.query("select founder_metrics(true)"),
        /Founder access required/,
      );
      await assert.rejects(
        db.query("select private.founder_metrics(false)"),
        /Founder access required/,
      );
      await assert.rejects(
        db.query("select * from private.founder_access"),
        /permission denied/,
      );
      await db.exec(`set request.jwt.claim.sub='${userA}'`);
      const result = await db.query<{
        allowed: boolean;
        total: number;
        metrics: {
          registered: number;
          audits: number;
          returning: number;
          imports: unknown;
          timeline: { audits: number }[];
        };
      }>(
        "select (get_account()->>'isFounder')::boolean allowed, (founder_metrics(true)->>'registered')::int total, founder_metrics() metrics",
      );
      const { allowed, total, metrics } = result.rows[0];
      assert.equal(allowed, true);
      assert.equal(total, 2);
      assert.deepEqual(metrics.imports, { saved:1,added:2,skipped:1,warnings:1,failed:2,reasons:{quotes:2} });
      assert.equal((await db.query<{n:number}>("select (founder_metrics(true)->'imports'->>'failed')::int n")).rows[0].n,3);
      assert.equal(metrics.registered, 1);
      assert.equal(metrics.audits, 2);
      assert.equal(metrics.returning, 1);
      await assert.rejects(db.query("select * from private.product_events"), /permission denied/);
      await assert.rejects(db.query("select record_product_event($1,'draft')", [userB]), /permission denied/);
      await db.exec("reset role;set role service_role");
      for (const k of ["intro","setup","skip","empty","search","intro","copy","copy"]) {
        await db.query("select record_product_event($1,$2)", [userB,k]);
      }
      await db.query("select record_product_event($1,'search')", [userA]);
      await db.exec("reset role;set role authenticated");
      const product = (await db.query<{p:unknown}>("select founder_metrics()->'product' p")).rows[0].p;
      assert.deepEqual(product, {
        searches: 2, searchers: 1, empty: 1, pitches: 2, intros: 2, writers: 1,
        returning: 1, optedIn: 0, onboarding: {
          started: 1, searched: 1, matched: 1, withinMinute: 1, drafted: 1, copied: 1, skipped: 0,
        },
      });
      assert.equal(metrics.timeline.length, 30);
      assert.deepEqual(
        metrics.timeline.slice(-2).map((day) => day.audits),
        [1, 1],
      );
      await db.exec(
        "reset role; update auth.users set email_confirmed_at=null; set role authenticated",
      );
      await assert.rejects(
        db.query("select founder_metrics()"),
        /Founder access required/,
      );
    },
  );
  await t.test("only opted-in verified owners get one claim; unsubscribing cancels pending mail", async () => {
    await db.exec("reset role;set role authenticated");
    await assert.rejects(db.query("select * from private.reminders"), /permission denied/);
    await assert.rejects(db.query("select * from claim_reminders(50)"), /permission denied/);
    await db.query("select reminder_preference(true)");
    await db.exec("reset role;update private.reminders set enabled_at=now()-interval '2 days';set role service_role");
    assert.equal((await db.query("select * from claim_reminders(50)")).rows.length,0);
    await db.exec("reset role;update auth.users set email_confirmed_at=now();set role service_role");
    const batch = await db.query<{subscription:string;recipient:string}>("select * from claim_reminders(50)");
    assert.equal(batch.rows.length,1);
    const {subscription, recipient} = batch.rows[0];
    assert.equal(recipient,"owner@example.org");
    assert.equal((await db.query("select * from claim_reminders(50)")).rows.length,0);
    await db.query("select finish_reminder($1,(now() at time zone 'Africa/Lagos')::date,false,'https://example.org/')",[subscription]);
    await db.exec("reset role;set role authenticated");
    assert.deepEqual((await db.query("select weekly_suggestion() site")).rows,[{site:"https://example.org/"}]);
    await db.exec("reset role;set role authenticated;set request.jwt.claim.sub='"+userB+"'");
    assert.deepEqual((await db.query("select weekly_suggestion() site,reminder_preference() enabled")).rows,[{site:null,enabled:false}]);
    await db.exec("reset role;update private.reminders set last_checked=last_checked-1;set role service_role");
    assert.deepEqual((await db.query("select opportunity from claim_reminders(50)")).rows,[{opportunity:false}]);
    await db.query("select unsubscribe_reminder($1)",[subscription]);
    assert.deepEqual((await db.query("select check_reminder($1,$2) active",[subscription,recipient])).rows,[{active:false}]);
    await db.exec("reset role;set role authenticated;set request.jwt.claim.sub='"+userA+"'");
    assert.deepEqual((await db.query("select weekly_suggestion() site")).rows,[{site:null}]);
  });
  await t.test("Agency annual payments must match the current USD price", async () => {
    await db.exec(
      `reset role; set role authenticated; set request.jwt.claim.sub='${userB}'; select get_account(); set role service_role`,
    );
    await db.query(
      "select reserve_paystack_checkout($1,'agency-year','PLN_agency','agency','yearly','agency@example.com')",
      [userB],
    );
    const pay = (amount: number) =>
      db.query(
        "select apply_paystack_payment('agency-year',$1,'CUS_agency','PLN_agency','agency','yearly',$2,'USD',now())",
        [userB, amount],
      );
    await assert.rejects(pay(149900), /Invalid payment/);
    await pay(usdCents("agency", "yearly"));
    const result = await db.query("select plan from accounts where user_id=$1", [userB]);
    assert.deepEqual(result.rows, [{ plan: "agency" }]);
  });
  await db.close();
});
