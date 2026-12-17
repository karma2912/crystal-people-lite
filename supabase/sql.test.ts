// Runs supabase/schema.sql and supabase/seed.sql against an in-memory Postgres
// (PGlite + pgcrypto), each twice, to prove they are re-runnable, then checks
// the constraints and the seeded "stories".
import type { PGlite } from "@electric-sql/pglite";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSupabaseLikeDb, migration002Sql, schemaSql, seedSql } from "./test-db";

let db: PGlite;

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}

/** Overall scores for one employee, oldest month first. */
async function history(name: string) {
  return rows<{ oq: number; att: number; overall: string }>(
    `select r.output_quality as oq, r.attendance as att, r.overall::text as overall
       from public.reviews r join public.people p on p.id = r.employee_id
      where p.name = $1 order by r.review_month`,
    [name],
  );
}

beforeAll(async () => {
  db = await createSupabaseLikeDb();
  await db.exec(schemaSql);
  await db.exec(schemaSql);
  await db.exec(migration002Sql); // no-op on a fresh schema, and re-runnable
  await db.exec(migration002Sql);
  await db.exec(seedSql);
  await db.exec(seedSql);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("seed data", () => {
  it("creates 1 manager and 20 employees reporting to her", async () => {
    const [counts] = await rows<{ managers: number; employees: number; reporting: number }>(`
      select count(*) filter (where role = 'manager')::int as managers,
             count(*) filter (where role = 'employee')::int as employees,
             count(*) filter (where manager_id = (select id from public.people where name = 'Ananya Sen'))::int as reporting
        from public.people`);
    expect(counts).toEqual({ managers: 1, employees: 20, reporting: 20 });
  });

  it("mixes preferred languages", async () => {
    const langs = await rows<{ preferred_language: string }>(
      "select distinct preferred_language from public.people order by 1",
    );
    expect(langs.map((l) => l.preferred_language)).toEqual(["bn", "en", "hi"]);
  });

  it("has 116 reviews over the last 6 completed months and none this month", async () => {
    const [stats] = await rows<{ reviews: number; months: number; current: number; oldest_ok: boolean }>(`
      with base as (select date_trunc('month', now() at time zone 'Asia/Kolkata')::date as m)
      select count(*)::int as reviews,
             count(distinct review_month)::int as months,
             count(*) filter (where review_month >= base.m)::int as current,
             min(review_month) = (base.m - interval '6 months')::date as oldest_ok
        from public.reviews, base group by base.m`);
    expect(stats).toEqual({ reviews: 116, months: 6, current: 0, oldest_ok: true });
  });

  it("hashes every PIN with bcrypt so bcryptjs accepts 1234", async () => {
    const hashes = await rows<{ pin_hash: string }>("select pin_hash from public.people");
    expect(new Set(hashes.map((h) => h.pin_hash)).size).toBe(21); // unique salts
    for (const { pin_hash } of hashes) expect(pin_hash).toMatch(/^\$2a\$/);
    expect(await bcrypt.compare("1234", hashes[0].pin_hash)).toBe(true);
  });

  it("has a few acknowledged older reviews with responses", async () => {
    const [acks] = await rows<{ acked: number; responses: number; ack_before_review: number }>(`
      select count(*) filter (where employee_ack_at is not null)::int as acked,
             count(*) filter (where employee_response is not null)::int as responses,
             count(*) filter (where employee_ack_at < created_at or employee_ack_at > now())::int as ack_before_review
        from public.reviews`);
    expect(acks.acked).toBeGreaterThanOrEqual(5);
    expect(acks.responses).toBeGreaterThanOrEqual(4);
    expect(acks.ack_before_review).toBe(0);
  });

  it("starts with no AI summaries", async () => {
    expect(await rows("select 1 from public.ai_summaries")).toHaveLength(0);
  });
});

describe("seeded stories", () => {
  it.each(["Rahul Das", "Priya Ghosh", "Mohammed Arif Ansari"])("%s improves steadily", async (name) => {
    const overall = (await history(name)).map((r) => Number(r.overall));
    expect(overall).toHaveLength(6);
    expect(overall[5] - overall[0]).toBeGreaterThanOrEqual(1);
    expect(overall[3] + overall[4] + overall[5]).toBeGreaterThan(overall[0] + overall[1] + overall[2]);
  });

  it("Sanjay Yadav has attendance <= 2 for the last 3 months", async () => {
    expect((await history("Sanjay Yadav")).slice(-3).every((r) => r.att <= 2)).toBe(true);
  });

  it("Rina Mondal has attendance <= 2 for the last 2 months", async () => {
    expect((await history("Rina Mondal")).slice(-2).every((r) => r.att <= 2)).toBe(true);
  });

  it("Arijit Banerjee's output quality drops suddenly last month", async () => {
    const h = await history("Arijit Banerjee");
    expect(h.slice(0, -1).every((r) => r.oq >= 4)).toBe(true);
    expect(h[h.length - 1].oq).toBeLessThanOrEqual(2);
  });

  it.each(["Sneha Chatterjee", "Debasish Roy", "Kavita Sharma"])(
    "%s is consistently strong (>= 4.5 for 3+ months)",
    async (name) => {
      expect((await history(name)).slice(-3).every((r) => Number(r.overall) >= 4.5)).toBe(true);
    },
  );

  it("Ayesha Khatun is a new joiner with 2 months of history", async () => {
    expect(await history("Ayesha Khatun")).toHaveLength(2);
  });

  it("Subhajit Paul declines for 3 months in a row", async () => {
    const overall = (await history("Subhajit Paul")).map((r) => Number(r.overall));
    const [a, b, c, d] = overall.slice(-4);
    expect(a > b && b > c && c > d).toBe(true);
  });
});

describe("schema constraints", () => {
  const insert = `
    insert into public.reviews (employee_id, manager_id, review_month, output_quality, attendance, teamwork, comment)
    select e.id, e.manager_id, $1::date, $2, 3, 3, $3
      from public.people e where e.name = 'Ayesha Khatun'`;

  it("computes overall as the average of the three scores", async () => {
    const [r] = await rows<{ overall: string }>(`
      select r.overall::text from public.reviews r join public.people p on p.id = r.employee_id
       where p.name = 'Rahul Das' order by r.review_month desc limit 1`);
    expect(r.overall).toBe("4.33"); // (4 + 4 + 5) / 3
  });

  it("allows only one review per employee per month", async () => {
    const [{ month }] = await rows<{ month: string }>(`
      select r.review_month::text as month from public.reviews r
        join public.people p on p.id = r.employee_id where p.name = 'Ayesha Khatun' limit 1`);
    await expect(db.query(insert, [month, 3, "Duplicate review for the same month."])).rejects.toThrow(
      /reviews_employee_month_key/,
    );
  });

  it("requires review_month to be the 1st of a month", async () => {
    await expect(db.query(insert, ["2020-01-15", 3, "Mid-month review is not allowed."])).rejects.toThrow(
      /check constraint/,
    );
  });

  it("rejects scores outside 1-5 and too-short comments", async () => {
    await expect(db.query(insert, ["2020-01-01", 6, "Score six is out of range."])).rejects.toThrow(
      /check constraint/,
    );
    await expect(db.query(insert, ["2020-01-01", 3, "  ok       "])).rejects.toThrow(/check constraint/);
  });

  async function updatedAtChanges(set: string, name: string) {
    const [r] = await rows<{ changed: boolean }>(`
      with target as (
        select r.id, r.updated_at from public.reviews r
          join public.people p on p.id = r.employee_id where p.name = '${name}' order by r.review_month limit 1
      ), upd as (
        update public.reviews set ${set} from target
         where reviews.id = target.id returning reviews.updated_at
      )
      select (select updated_at from upd) > (select updated_at from target) as changed`);
    return r.changed;
  }

  it("bumps updated_at when the manager's content changes", async () => {
    expect(await updatedAtChanges("comment = comment || ' Edited.'", "Neha Agarwal")).toBe(true);
    expect(await updatedAtChanges("teamwork = 6 - teamwork", "Moumita Sarkar")).toBe(true);
  });

  it("does not bump updated_at for translations or acknowledgements (keeps the summary cache valid)", async () => {
    expect(await updatedAtChanges(`translations = '{"hi": "अनुवाद"}'`, "Priya Ghosh")).toBe(false);
    expect(await updatedAtChanges("employee_ack_at = now(), employee_response = 'Noted.'", "Rahul Das")).toBe(false);
  });

  it("defaults translations to an empty object on reviews and summaries", async () => {
    const columns = await rows<{ table_name: string; column_name: string; column_default: string; is_nullable: string }>(`
      select table_name, column_name, column_default, is_nullable from information_schema.columns
       where table_schema = 'public' and column_name in ('translations', 'source_updated_at', 'latest_review_at')
       order by table_name, column_name`);
    expect(columns).toEqual([
      { table_name: "ai_summaries", column_name: "source_updated_at", column_default: null, is_nullable: "NO" },
      { table_name: "ai_summaries", column_name: "translations", column_default: "'{}'::jsonb", is_nullable: "NO" },
      { table_name: "reviews", column_name: "translations", column_default: "'{}'::jsonb", is_nullable: "NO" },
    ]);
  });

  it("grants service_role (secret key) access and gives anon/authenticated nothing", async () => {
    const privileges = await rows<{ role: string; table: string; can_select: boolean; can_write: boolean }>(`
      select r.role, t.table,
             has_table_privilege(r.role, 'public.' || t.table, 'select') as can_select,
             has_table_privilege(r.role, 'public.' || t.table, 'insert, update, delete') as can_write
        from (values ('service_role'), ('anon'), ('authenticated')) as r(role)
       cross join (values ('people'), ('reviews'), ('ai_summaries')) as t("table")`);
    expect(privileges).toHaveLength(9);
    const wrong = privileges.filter(
      (p) => p.can_select !== (p.role === "service_role") || p.can_write !== (p.role === "service_role"),
    );
    expect(wrong).toEqual([]);
  });

  it("enables RLS on every table", async () => {
    const tables = await rows<{ relname: string; relrowsecurity: boolean }>(`
      select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`);
    expect(tables).toEqual([
      { relname: "ai_summaries", relrowsecurity: true },
      { relname: "people", relrowsecurity: true },
      { relname: "reviews", relrowsecurity: true },
    ]);
  });
});

describe("migration_002 on a database created before it", () => {
  let old: PGlite;

  beforeAll(async () => {
    old = await createSupabaseLikeDb();
    await old.exec(schemaSql);
    // Recreate the pre-migration shape: no translations, latest_review_at instead of
    // source_updated_at, and the old "always bump" trigger.
    await old.exec(`
      alter table public.reviews drop column translations;
      alter table public.ai_summaries drop column translations, drop column source_updated_at;
      alter table public.ai_summaries add column latest_review_at timestamptz not null default now();
      create or replace function public.set_updated_at() returns trigger language plpgsql as $$
      begin new.updated_at := now(); return new; end; $$;
    `);
    await old.exec(seedSql);
    await old.exec(`
      insert into public.ai_summaries (employee_id, summary, review_count)
      select id, '{"headline": "old"}', 6 from public.people where name = 'Sanjay Yadav'`);
    await old.exec(migration002Sql);
    await old.exec(migration002Sql); // idempotent
  }, 60_000);

  afterAll(async () => {
    await old?.close();
  });

  it("adds the new columns and removes latest_review_at", async () => {
    const columns = (
      await old.query<{ column_name: string }>(`
        select table_name || '.' || column_name as column_name from information_schema.columns
         where table_schema = 'public' and table_name in ('reviews', 'ai_summaries')
           and column_name in ('translations', 'source_updated_at', 'latest_review_at') order by 1`)
    ).rows.map((r) => r.column_name);
    expect(columns).toEqual(["ai_summaries.source_updated_at", "ai_summaries.translations", "reviews.translations"]);
  });

  it("existing reviews get empty translations, and stale cache rows are dropped", async () => {
    const [counts] = (
      await old.query<{ reviews: number; empty: number; summaries: number }>(`
        select (select count(*)::int from public.reviews) as reviews,
               (select count(*)::int from public.reviews where translations = '{}'::jsonb) as empty,
               (select count(*)::int from public.ai_summaries) as summaries`)
    ).rows;
    expect(counts).toEqual({ reviews: 116, empty: 116, summaries: 0 });
  });

  it("installs the new trigger and keeps the grants", async () => {
    const [r] = (
      await old.query<{ bumped: boolean; can_write: boolean; anon: boolean }>(`
        with t as (select id, updated_at from public.reviews limit 1),
             u as (update public.reviews set translations = '{"bn": "x"}' from t where reviews.id = t.id returning reviews.updated_at)
        select (select updated_at from u) > (select updated_at from t) as bumped,
               has_table_privilege('service_role', 'public.ai_summaries', 'insert, update, delete') as can_write,
               has_table_privilege('anon', 'public.reviews', 'select') as anon`)
    ).rows;
    expect(r).toEqual({ bumped: false, can_write: true, anon: false });
  });
});
