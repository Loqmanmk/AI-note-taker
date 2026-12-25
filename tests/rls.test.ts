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
      "ai_requests",
      "app_settings",
      "class_photos",
      "class_shares",
      "class_usage",
      "classes",
      "exam_papers",
      "exams",
      "parent_links",
      "review_states",
      "study_days",
      "subject_insights",
      "subscriptions",
    ]);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });
});

describe("student tables", () => {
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

  it("keep past papers, insights and AI requests private; AI requests cannot be deleted", async () => {
    const paper = await as(
      A,
      `insert into public.exam_papers (subject_key, subject_name, questions) values ('svt', 'SVT', '[{"text":"q","topic":"t"}]') returning user_id`,
    );
    expect(paper.error).toBeNull();
    expect(paper.rows[0]?.user_id).toBe(A);
    expect(
      (
        await as(
          A,
          `insert into public.exam_papers (subject_key, subject_name, questions) values ('svt', 'SVT', '{"not":"a list"}')`,
        )
      ).error,
    ).not.toBeNull();
    expect((await as(B, "select * from public.exam_papers")).rows).toEqual([]);
    expect(
      (await as(B, "delete from public.exam_papers returning *")).rows,
    ).toEqual([]);

    expect(
      (
        await as(
          A,
          `insert into public.subject_insights (subject_key, insights, source_hash) values ('svt', '{}', 'h')`,
        )
      ).error,
    ).toBeNull();
    expect((await as(B, "select * from public.subject_insights")).rows).toEqual(
      [],
    );
    expect(
      (
        await as(
          B,
          "update public.subject_insights set source_hash = 'x' returning *",
        )
      ).rows,
    ).toEqual([]);

    expect(
      (
        await as(
          A,
          "insert into public.ai_requests (kind) values ('ask') returning user_id",
        )
      ).rows[0]?.user_id,
    ).toBe(A);
    expect(
      (
        await as(
          A,
          "insert into public.ai_requests (kind) values ('something')",
        )
      ).error,
    ).not.toBeNull();
    expect(
      (
        await as(
          A,
          `insert into public.ai_requests (user_id, kind) values ('${B}', 'ask')`,
        )
      ).error,
    ).not.toBeNull();
    expect((await as(B, "select * from public.ai_requests")).rows).toEqual([]);
    expect(
      (await as(A, "delete from public.ai_requests returning *")).rows,
    ).toEqual([]);
  });

  it("let photos be added only to the student's own classes and folder", async () => {
    const ok = await as(
      A,
      `insert into public.class_photos (class_id, path, taken_at_seconds) values ('${CLASS_A}', '${A}/x.jpg', 60) returning user_id`,
    );
    expect(ok.error).toBeNull();
    // Someone else's class, or a path outside their own folder, is refused.
    expect(
      (
        await as(
          B,
          `insert into public.class_photos (class_id, path, taken_at_seconds) values ('${CLASS_A}', '${B}/y.jpg', 1)`,
        )
      ).error,
    ).not.toBeNull();
    expect(
      (
        await as(
          A,
          `insert into public.class_photos (class_id, path, taken_at_seconds) values ('${CLASS_A}', '${B}/z.jpg', 1)`,
        )
      ).error,
    ).not.toBeNull();
    expect((await as(B, "select * from public.class_photos")).rows).toEqual([]);
  });

  it("share a class through a link: a preview for anyone, a copy for a signed-in classmate", async () => {
    const token = "AbCdEfGhIjKlMnOpQrStUv";
    expect(
      (
        await as(
          B,
          `insert into public.class_shares (token, class_id) values ('${token}', '${CLASS_A}')`,
        )
      ).error,
    ).not.toBeNull();
    expect(
      (
        await as(
          A,
          `insert into public.class_shares (token, class_id) values ('${token}', '${CLASS_A}')`,
        )
      ).error,
    ).toBeNull();
    expect((await as(B, "select * from public.class_shares")).rows).toEqual([]);

    const preview = await as(
      null,
      `select * from public.shared_class_preview('${token}')`,
    );
    expect(preview.rows).toHaveLength(1);
    expect(Object.keys(preview.rows[0]).sort()).toEqual([
      "created_at",
      "subject",
      "summary",
      "title",
    ]);
    expect(
      (
        await as(
          null,
          "select * from public.shared_class_preview('nope-nope-nope-nope-nope')",
        )
      ).rows,
    ).toEqual([]);
    expect(
      (await as(null, `select public.save_shared_class('${token}')`)).error,
    ).not.toBeNull();

    const copy = await as(
      B,
      `select public.save_shared_class('${token}') as id`,
    );
    expect(copy.error).toBeNull();
    const again = await as(
      B,
      `select public.save_shared_class('${token}') as id`,
    );
    expect(again.rows[0].id).toBe(copy.rows[0].id);
    expect(
      (await as(B, "select title, source_share from public.classes")).rows,
    ).toEqual([{ title: "T", source_share: token }]);
    // The owner gets their own class back, not a copy.
    expect(
      (await as(A, `select public.save_shared_class('${token}') as id`)).rows[0]
        .id,
    ).toBe(CLASS_A);

    // Stopping the share closes the link; the copy already saved stays with the classmate.
    expect(
      (await as(A, "delete from public.class_shares returning token")).rows,
    ).toHaveLength(1);
    expect(
      (await as(null, `select * from public.shared_class_preview('${token}')`))
        .rows,
    ).toEqual([]);
    expect(
      (await as(B, "select count(*)::int as n from public.classes")).rows[0].n,
    ).toBe(1);
  });

  it("let a student create, see and stop only their own parent link", async () => {
    const token = "ParentLinkToken0123456789";
    expect(
      (
        await as(
          A,
          `insert into public.parent_links (token) values ('${token}') returning user_id`,
        )
      ).rows[0]?.user_id,
    ).toBe(A);
    // One link per student, and nobody can create one for someone else.
    expect(
      (
        await as(
          A,
          "insert into public.parent_links (token) values ('AnotherToken0123456789ab')",
        )
      ).error,
    ).not.toBeNull();
    expect(
      (
        await as(
          B,
          `insert into public.parent_links (token, user_id) values ('BToken0123456789abcdefgh', '${A}')`,
        )
      ).error,
    ).not.toBeNull();
    expect((await as(B, "select * from public.parent_links")).rows).toEqual([]);
    expect((await as(null, "select * from public.parent_links")).rows).toEqual(
      [],
    );
    expect(
      (await as(B, "delete from public.parent_links returning token")).rows,
    ).toEqual([]);
    expect(
      (await as(A, "delete from public.parent_links returning token")).rows,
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
          `select (select count(*) from public.study_days) + (select count(*) from public.exams)
             + (select count(*) from public.exam_papers) + (select count(*) from public.subject_insights)
             + (select count(*) from public.ai_requests) as n`,
        )
      ).rows[0].n,
    ).toBe(0);
  });
});
