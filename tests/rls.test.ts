/**
 * Runs every migration on PGlite (Postgres in WebAssembly) and checks the access rules of the
 * study tables with two students, without needing a Supabase project. Supabase's own pieces
 * (auth.users, auth.uid(), roles, storage) are replaced by small stand-ins.
 */
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const CLASS_A = "aaaaaaaa-0000-0000-0000-000000000001";
let db: PGlite;

/** Runs SQL as a signed-in student (or signed out), as Supabase does with the request's token. */
async function as(user: string | null, sql: string) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`,
  );
  try {
    return {
      rows: (await db.query<Record<string, unknown>>(sql)).rows,
      error: null as string | null,
    };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    await db.exec("reset role;");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  }
  await db.exec(`
    grant all on all tables in schema public to anon, authenticated, service_role;
    insert into auth.users values ('${A}', 'a@x.test'), ('${B}', 'b@x.test');
    insert into public.classes (id, user_id, title, subject, pack, status)
      values ('${CLASS_A}', '${A}', 'T', 'Bio', '{"x":1}', 'ready');
  `);
}, 60_000);

describe("migrations", () => {
  it("apply in order and turn RLS on for every table", async () => {
    const { rows } = await db.query<{
      tablename: string;
      rowsecurity: boolean;
    }>(
      "select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename",
    );
    expect(rows.map((r) => r.tablename)).toEqual([
      "admin_audit",
      "app_settings",
      "class_usage",
      "classes",
      "exams",
      "review_states",
      "study_days",
      "subscriptions",
    ]);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });
});

describe("study tables", () => {
  it("keep review progress to its owner", async () => {
    const saved = await as(
      A,
      `insert into public.review_states (card_key, class_id, due) values ('${CLASS_A}:q0', '${CLASS_A}', '2026-12-25') returning user_id`,
    );
    expect(saved.error).toBeNull();
    expect(saved.rows[0]?.user_id).toBe(A);
    expect(
      (
        await as(
          A,
          `insert into public.review_states (user_id, card_key, class_id, due) values ('${B}', 'x', '${CLASS_A}', '2026-12-25')`,
        )
      ).error,
    ).not.toBeNull();
    expect((await as(B, "select * from public.review_states")).rows).toEqual(
      [],
    );
    expect(
      (await as(B, "update public.review_states set ease = 1.3 returning *"))
        .rows,
    ).toEqual([]);
    expect((await as(null, "select * from public.review_states")).rows).toEqual(
      [],
    );
    expect(
      (await as(A, "update public.review_states set ease = 9 where true"))
        .error,
    ).not.toBeNull();
  });

  it("keep study days private, and students cannot delete them", async () => {
    expect(
      (
        await as(
          A,
          "insert into public.study_days (day, cards, correct) values ('2026-12-24', 6, 5) returning user_id",
        )
      ).rows[0]?.user_id,
    ).toBe(A);
    expect((await as(B, "select * from public.study_days")).rows).toEqual([]);
    expect(
      (await as(A, "delete from public.study_days returning *")).rows,
    ).toEqual([]);
  });

  it("keep exam dates private, and let the owner remove theirs", async () => {
    expect(
      (
        await as(
          A,
          "insert into public.exams (subject_key, subject_name, exam_date) values ('bio', 'Bio', '2027-01-10') returning user_id",
        )
      ).error,
    ).toBeNull();
    expect((await as(B, "select * from public.exams")).rows).toEqual([]);
    expect((await as(B, "delete from public.exams returning *")).rows).toEqual(
      [],
    );
    expect(
      (
        await as(
          A,
          "delete from public.exams where subject_key = 'bio' returning *",
        )
      ).rows,
    ).toHaveLength(1);
  });

  it("go away with the class or the account they belong to", async () => {
    await db.exec(`delete from public.classes where id = '${CLASS_A}'`);
    expect(
      (
        await db.query<{ n: number }>(
          "select count(*)::int as n from public.review_states",
        )
      ).rows[0].n,
    ).toBe(0);
    await db.exec(`delete from auth.users where id = '${A}'`);
    expect(
      (
        await db.query<{ n: number }>(
          "select (select count(*) from public.study_days) + (select count(*) from public.exams) as n",
        )
      ).rows[0].n,
    ).toBe(0);
  });
});
