/**
 * Postgres: Better Auth's tables (people, sessions, teams, members, invitations, Macs signing in)
 * and the server's own: user plans, online-first personal & team boards, board collaborators,
 * revision ops, assets, uploaded LOD bitmaps, version checkpoints, and synced comment threads.
 */
import { getMigrations } from "better-auth/db/migration";
import pg from "pg";
import type { Auth } from "./auth.js";

export function makePool(url: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on("error", (err) => console.error("[db] idle client error:", err.message));
  return pool;
}

const OWN = `
-- Plans have a source ('preview' for teams started while everything was unlocked for testing,
-- 'manual', later 'stripe') and an end (null: they don't end).
-- Personal plan per account ('free' | 'pro'). Team memberships confer Team entitlements separately.
create table if not exists user_plans (
  user_id text primary key references "user"(id) on delete cascade,
  plan text not null default 'free',
  updated_at timestamptz not null default now()
);
alter table user_plans add column if not exists source text not null default 'manual';
alter table user_plans add column if not exists ends_at timestamptz;
create table if not exists team_plans (
  team_id text primary key references organization(id) on delete cascade,
  plan text not null default 'team',
  seats integer,
  source text not null default 'manual',
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Online-first boards: Personal boards (team_id IS NULL, owner_id set) and Team boards (team_id set).
create table if not exists boards (
  id text primary key,
  team_id text references organization(id) on delete cascade,
  owner_id text references "user"(id) on delete set null,
  name text not null,
  rev integer not null default 0,
  comment_rev integer not null default 0,
  doc jsonb not null,
  link_enabled boolean not null default false,
  allow_comments boolean not null default false,
  allow_inspect boolean not null default false,
  allow_export boolean not null default false,
  created_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe, idempotent migrations for databases created before online-first personal boards & sharing.
alter table boards alter column team_id drop not null;
alter table boards add column if not exists owner_id text references "user"(id) on delete set null;
alter table boards add column if not exists comment_rev integer not null default 0;
alter table boards add column if not exists link_enabled boolean not null default false;
alter table boards add column if not exists allow_comments boolean not null default false;
alter table boards add column if not exists allow_inspect boolean not null default false;
alter table boards add column if not exists allow_export boolean not null default false;
update boards set owner_id = created_by where owner_id is null and created_by is not null;

create index if not exists boards_team on boards (team_id, updated_at desc);
create index if not exists boards_owner on boards (owner_id, updated_at desc);

-- What the board list shows about each board (pages, artboards, its first artboard), kept beside the
-- document so listing boards never unpacks documents (one is 8 MB). The trigger fills them in only
-- when a document is written; renames, share settings and comment counts don't touch them.
alter table boards add column if not exists page_count integer not null default 0;
alter table boards add column if not exists artboard_count integer not null default 0;
alter table boards add column if not exists first_artboard_id text;
create or replace function boards_keep_meta() returns trigger language plpgsql as $$
declare
  pages jsonb := case when jsonb_typeof(new.doc->'pages') = 'array' then new.doc->'pages' else '[]'::jsonb end;
begin
  new.page_count := jsonb_array_length(pages);
  new.first_artboard_id := pages->0->'children'->>0;
  new.artboard_count := coalesce((select sum(case when jsonb_typeof(p->'children') = 'array' then jsonb_array_length(p->'children') else 0 end)
                                  from jsonb_array_elements(pages) p), 0)::int;
  return new;
end $$;
create or replace trigger boards_keep_meta before insert or update of doc on boards for each row execute function boards_keep_meta();
-- Boards from before the columns: once, by touching the document column, which runs the trigger.
update boards set doc = doc where page_count = 0 and first_artboard_id is null and jsonb_typeof(doc->'pages') = 'array' and jsonb_array_length(doc->'pages') > 0;

-- Per-board collaborators on personal boards (Pro-to-Pro co-editing without double-billing).
create table if not exists board_collaborators (
  board_id text not null references boards(id) on delete cascade,
  user_id text not null references "user"(id) on delete cascade,
  role text not null default 'editor',
  invited_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);
create index if not exists board_collaborators_user on board_collaborators (user_id, created_at desc);

-- Pending email invitations for personal boards when the invitee hasn't signed up yet.
create table if not exists board_collaborator_invites (
  id text primary key,
  board_id text not null references boards(id) on delete cascade,
  email text not null,
  role text not null default 'editor',
  invited_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (board_id, email)
);
create index if not exists board_collaborator_invites_email on board_collaborator_invites (lower(email));

-- Every accepted change, by revision: the snapshot is the board at boards.rev; changes after it
-- (from a moment before the snapshot was written) are applied when the board is opened.
create table if not exists board_changes (
  board_id text not null references boards(id) on delete cascade,
  rev integer not null,
  ops jsonb not null,
  by_user text references "user"(id) on delete set null,
  by_agent text,
  at timestamptz not null default now(),
  primary key (board_id, rev)
);
-- Who changed a board lately (the editors metric, telemetry.ts).
create index if not exists board_changes_at on board_changes (at);

-- Pictures, videos and fonts boards use, content-addressed by SHA-1 per scope (team_id or 'u:<owner_id>').
-- The index of them all; their bytes are here, or in the project's bucket when bytes is null.
create table if not exists assets (
  team_id text not null,
  hash text not null,
  mime text not null,
  size integer not null,
  bytes bytea not null,
  created_at timestamptz not null default now(),
  primary key (team_id, hash)
);
-- Drop legacy team-only FK on existing databases so Personal boards can store 'u:<owner_id>' scoped assets.
alter table assets drop constraint if exists assets_team_id_fkey;
-- With a bucket (see files.ts), a file's bytes live there and its row keeps bytes null.
alter table assets alter column bytes drop not null;

-- Tiny WebP LOD bitmaps uploaded by desktop clients so large boards zoom at 60fps in the browser.
create table if not exists board_lods (
  board_id text not null references boards(id) on delete cascade,
  artboard_id text not null,
  tier text not null,
  rev integer not null default 0,
  mime text not null default 'image/webp',
  bytes bytea not null,
  updated_at timestamptz not null default now(),
  primary key (board_id, artboard_id, tier)
);

-- AI image generations requested through the API, for usage tracking (Pro & Team only).
create table if not exists image_generations (
  id text primary key,
  user_id text references "user"(id) on delete set null,
  provider text not null,
  model text not null,
  aspect text not null,
  quality text not null,
  edited boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists image_generations_user on image_generations (user_id, created_at desc);

-- Named checkpoints and periodic milestones; published=true exposes selected milestones to signed-in link viewers.
create table if not exists board_versions (
  id text primary key,
  board_id text not null references boards(id) on delete cascade,
  rev integer not null,
  kind text not null default 'manual',
  label text,
  note text,
  by_user text references "user"(id) on delete set null,
  by_name text not null default 'Member',
  by_agent text,
  published boolean not null default false,
  doc jsonb not null,
  created_at timestamptz not null default now()
);
alter table board_versions add column if not exists published boolean not null default false;
create index if not exists board_versions_board on board_versions (board_id, created_at desc);

-- Human-first synced comment threads and messages, shared live across Desktop & Browser.
create table if not exists board_comments (
  id text primary key,
  board_id text not null references boards(id) on delete cascade,
  anchor jsonb not null,
  created_by text references "user"(id) on delete set null,
  created_by_name text not null default 'Member',
  created_by_email text,
  created_by_image text,
  resolved_at timestamptz,
  resolved_by text references "user"(id) on delete set null,
  resolved_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists board_comments_board on board_comments (board_id, created_at asc);

create table if not exists board_comment_messages (
  id text primary key,
  thread_id text not null references board_comments(id) on delete cascade,
  board_id text not null references boards(id) on delete cascade,
  author_kind text not null default 'user',
  author_user_id text references "user"(id) on delete set null,
  author_name text not null default 'Member',
  author_email text,
  author_image text,
  agent_key text,
  agent_kind text,
  mentions jsonb,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table board_comment_messages add column if not exists mentions jsonb;
create index if not exists board_comment_messages_thread on board_comment_messages (thread_id, created_at asc);
create index if not exists board_comment_messages_board on board_comment_messages (board_id, created_at asc);

-- Published Design Systems (Libraries): any Personal or Team board published for reuse across projects.
create table if not exists libraries (
  board_id text primary key references boards(id) on delete cascade,
  team_id text references organization(id) on delete cascade,
  owner_id text references "user"(id) on delete set null,
  name text not null,
  version integer not null default 1,
  is_default boolean not null default false,
  hash text not null default '',
  token_count integer not null default 0,
  font_count integer not null default 0,
  shader_count integer not null default 0,
  component_count integer not null default 0,
  component_names jsonb not null default '[]'::jsonb,
  package jsonb not null,
  published_by text references "user"(id) on delete set null,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists libraries_team on libraries (team_id, published_at desc);
create index if not exists libraries_owner on libraries (owner_id, published_at desc);

-- When each person's connected app (ChatGPT, Claude...) last used Glassine over MCP (connections.ts).
create table if not exists mcp_uses (
  user_id text not null references "user"(id) on delete cascade,
  client_id text not null,
  at timestamptz not null default now(),
  primary key (user_id, client_id)
);

-- How many tool calls each person's connected apps have made, a row a month (mcp/allowance.ts).
create table if not exists mcp_calls (
  user_id text not null references "user"(id) on delete cascade,
  month date not null,
  calls integer not null default 0,
  primary key (user_id, month)
);
`;

/** Bring the database up to date: Better Auth's tables, then the server's own. */
export async function migrate(auth: Auth, pool: pg.Pool) {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await pool.query(OWN);
}

/** A person's place in a team: their role, or null when they aren't in it. */
export async function roleIn(pool: pg.Pool, userId: string, teamId: string): Promise<string | null> {
  const r = await pool.query(`select role from member where "organizationId" = $1 and "userId" = $2 limit 1`, [teamId, userId]);
  return r.rows[0]?.role ?? null;
}
