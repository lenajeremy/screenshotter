# Glassine — Product Direction & Architecture Decisions

> Complete product direction, monetization tiers, online-first architecture, web sharing, zero-Agentman agent bridge, platform roadmap, and phased build plan.

---

## 1. Strategic Positioning & Moat

- **Core thesis:** An HTML/CSS-native design canvas where humans and coding agents collaborate live on the same board, bringing their own coding agent subscriptions (**BYOA** — Claude Code, Codex, Antigravity, opencode).
- **Distribution wedge:** Online-first boards + browser sharing (`https://glassine.thesunset.live`) remove the Apple Silicon Mac bottleneck so clients, PMs, founders, and Windows/Linux teammates can view, inspect (when allowed), and comment with zero install.
- **Unit-economics discipline:** **Free users cost near-$0 in variable COGS** (BYO local agents, zero Glassine-hosted AI image generation).
- **Anti-double-billing ethos:** Pro users can invite other Pro users to co-edit individual boards without paying twice; Team is for organizations that need company ownership, shared workspaces, roles, billing, and admin controls.
- **Desktop vs. Browser split (v1):**
  - **Browser:** Web Dashboard (`/`), Board Viewer (`/b/<id>`), permission-gated Inspect/Copy Code & Export, Published Version browsing, live cursors (signed-in), and commenting (Pro/Team boards), including mobile/tablet touch support.
  - **Desktop Engine:** Full canvas editing, local coding agents, MCP bridge, imports/exports, and (v2) repo-linked code sync.
  - **v2 / Future:** Browser-based editing.

---

## 2. Plans & Monetization Tiers

Three tiers with strict server-side entitlement enforcement, **unlimited online-first boards for everybody**, and **$0 AI COGS on Free users**:

| Feature | **Free** ($0) | **Pro (Personal)** ($15/mo yearly · $18 monthly) | **Team** ($20/seat/mo yearly · $24 monthly) |
|---|---|---|---|
| Online-first boards & pages (synced with hidden local MCP cache) | **Unlimited** | **Unlimited** | **Unlimited** |
| BYO local agents (Claude Code, Codex, Antigravity, opencode) | Included | Included | Included |
| Website & Figma `.fig` import | Included | Included | Included |
| Desktop inspect / copy code / export (for yourself) | Included | Included | Included |
| Repo-linked "Apply to Code" & live verify *(v2)* | **Included** ($0 local COGS) | Included | Included |
| Shareable web links (`glassine.thesunset.live/b/<id>`) | **View-only** | **View + Comments + Handoff toggles** (Inspect/Copy Code, Export) | Everything in Pro |
| Published Version Milestones on shared links | — | **Included** (choose which versions reviewers see) | Included |
| Version history retention | 30 days | **Unlimited** | Unlimited |
| Glassine-hosted AI image generation | **None ($0 COGS)** | **Included** (monthly quota) | Included (per-seat quota) |
| Live co-editing on personal boards | — | **Included with other Pro users** (invite by email per board, no double-billing; Free invitees prompted to upgrade to edit) | Included |
| **Team & Admin features:** Company-owned workspace & boards, Owner/Admin/Member roles, centralized billing, invites & instant offboarding, org-level share controls, shared team libraries *(v2)* | — | — | **Included** |
| Private/internal vs. client comments *(v2)* | — | **Included** | Included |

*Note: Payments (Stripe) are wired in Phase 4; server schema & entitlement checks enforce `free` | `pro` | `team` from Phase 1.*

---

## 3. Online-First Storage, Sharing & Permissions

### Online-First Architecture
- **All boards are online by default** (both Personal boards and Team boards live on `glassine.thesunset.live`), so signing in from **any browser** immediately opens a **Web Dashboard (`/`)** listing all of your Personal & Team boards, and clicking any board opens `/b/<id>`.
- **Hidden local synced replica on desktop:** The desktop app silently keeps a local cached copy of synced boards on disk so local MCP calls (`board_read`, `board_write_html`, `board_edit`, `board_screenshot`) run at full local speed and sync continuously to the cloud over the existing WebSocket sync engine (`src/cloud/sync.ts`).
- **No "Local vs. Move to Cloud" split:** Every board is immediately shareable via a link toggle.

### Default-Closed Share Permissions (Per-Board, Owner-Controlled)
- **Host (v1):** `https://glassine.thesunset.live` (`/` dashboard when signed in, `/b/<id>` board viewer).
- When link sharing is turned on, **everything except viewing is OFF by default** unless the owner explicitly enables it:

| Capability | Default | Who Can Use It | Plan Gate |
|---|---|---|---|
| **View** (pan, zoom, switch pages) | On (when link enabled) | Anyone with link (anonymous allowed) | Free, Pro, Team |
| **Live cursors** (humans + agents) | On for signed-in | **Signed-in users only** | Free, Pro, Team |
| **Comment** | Off (owner toggle) | **Signed-in users only** (guests must create a free Glassine account) | **Pro & Team only** |
| **Inspect & Copy Code** | Off (owner toggle) | Viewers (when enabled by owner) | **Pro & Team only** |
| **Export** | Off (owner toggle) | Viewers (when enabled by owner) | **Pro & Team only** |
| **Published Versions** | Off (owner selects specific versions) | **Signed-in users only**; owner picks which checkpoints are visible | **Pro & Team only** |
| **Edit in browser** | Disabled | Not in v1 | **v2** |

### Core Schema Extensions (`server/src/db.ts`)
- `user.plan`: `'free' | 'pro'` (plus team membership grants team entitlements on team boards).
- `boards`: add `owner_id text references "user"(id)` and make `team_id` **nullable** (Personal board = `team_id IS NULL`; Team board = `team_id IS NOT NULL`).
- `boards` sharing columns: `link_enabled boolean default false`, `allow_comments boolean default false`, `allow_inspect boolean default false`, `allow_export boolean default false`.
- `board_versions`: add `published boolean not null default false` so owners curate exactly which milestone versions signed-in reviewers can view.
- `board_collaborators`: `(board_id, user_id, role, invited_by, created_at)` for Pro-to-Pro per-board co-editing on personal boards.
- `board_comments` & `board_comment_messages`: Postgres storage for synced comment threads (replacing local-only `comments/<id>.json`), broadcast over `/live` WebSockets.

---

## 4. Synced Comments & Zero-Agentman Agent Bridge

### Breaking Away from Agentman
- **Decision:** Remove the external Agentman daemon (`~/.agentman/am.sock`) dependency completely.
- **Target agents (v1):** **Claude Code, Codex, Antigravity, opencode** (Cursor out of scope).
- **Process-Bound Singleton WebSocket Bridge:**
  - Every external agent spawns one stdio child process of Glassine's MCP server (`dist/index.js`), whose lifetime matches the agent process lifetime.
  - Inside that MCP process, open **one singleton WebSocket** to Glassine's local Studio server (`ws://127.0.0.1:<port>/agent-bridge`), keyed by process/connection ID so **one agent process can never hold multiple connections**.
  - **Connection initiation:** Auto-connect lazily on the first `board_*` tool call, plus an optional explicit `board_connect` tool.
  - **Unique per-agent names (not generic tool labels):** Multiple Claude Code / Codex / Antigravity / opencode sessions can be connected simultaneously without `@mention` collisions. Each live agent is named by its real session/agent name (Claude Code `/rename` session name, tmux session, `GLASSINE_AGENT_NAME`, or `board_connect({ name })`), or automatically assigned a unique short codename (`Amber`, `Cedar`, `Flint`, …) when unnamed, with its harness + folder (`Claude Code · repo`) shown underneath and inline rename in Studio (`POST /api/bridge/rename`).
  - **Lifecycle:** When the agent exits or is killed, its stdio pipe closes → MCP process exits → WebSocket closes → Glassine immediately marks the agent offline.
  - **Wake-up adapter over the same bridge:**
    - **Claude Code:** Declare MCP `experimental: { "claude/channel": {} }` capability; when Glassine pushes comments over the WebSocket, the MCP process emits `notifications/claude/channel` to wake the live Claude Code session instantly.
    - **Codex / Antigravity / opencode:** Dispatch via Glassine's direct CLI runner (`src/agent/chat.ts`) or resolve an active `board_wait_comments` listen call over the bridge (adopting native MCP push-wake as those clients add it).

### Human-First Synced Comments Model
- **Human-first posting & `@human` mentions:** Comments are no longer agent-only drafts. Any authorized signed-in user (owner, teammate, or external reviewer) pins a comment on a layer or region, can **`@mention` humans** on the board (owner, team members, Pro collaborators, prior commenters — triggering targeted Resend mention emails), and posts immediately to Postgres + `/live` WebSockets.
- **Strict agent-ownership & active-connection boundary:**
  - Sending or `@tagging` an agent in a comment is strictly limited to **YOUR OWN local agents that currently have an active singleton WebSocket connection** (offline/historical agents and other teammates' agents cannot be tagged or triggered).
  - Even on a shared Team board, a signed-in user can **only send comments to their own actively connected local agents** — never to another team member's agents.
- **Resolving threads (✓):** **Board owners & team editors** can resolve/reopen/delete any thread; **comment authors** can resolve/edit/delete their own threads.
- **Visibility:**
  - **v1:** Everyone with comment access sees all comment threads on the board (including agent replies).
  - **v2:** Two-lane toggle — **Internal / Private** (owner + team only) vs. **Public / Shared** (visible to external reviewers).
- **Notifications:** Bundled **email digests via Resend** (`server/src/mail.ts`) when comments arrive while the owner/recipient isn't active on the board, plus an in-app unread badge in Glassine.

---

## 5. Web Rendering, Assets & Performance

- **Unified live sync:** All boards (Personal & Team) sync continuously between the hidden local desktop replica and `glassine.thesunset.live`. Frozen client milestones use **Published Versions**.
- **Board-scoped assets:** Shared boards serve images, videos, and custom fonts (`.woff2`/`.ttf`/`.otf`) through `/api/boards/:id/assets/:hash` (checking board access & verifying the hash belongs to that board).
- **Large-board browser performance (Web LOD):** Desktop lazily uploads its tiny locally-baked WebP LOD bitmaps (`w=256` / `w=768`, ~15–60 KB each) alongside board sync so browser viewers get 60fps zoomed-out performance on tall multi-artboard boards with **zero headless Chrome on the server** (gracefully falling back to live DOM if LODs aren't uploaded yet).
- **Mobile & tablet viewers (v1):** Touch pan, two-finger pinch-zoom, page switching, and tapping/reading/posting comments work smoothly on phones and iPads; Inspect/Code drawer stays desktop-oriented.
- **Blob storage scaling (v2):** Keep Postgres `bytea` for v1 launch; migrate blobs to S3/R2 object storage in v2.

---

## 6. Platforms & v2 Code-Sync Direction

- **Intel Mac support (quick win, near-term):** Ship `darwin-x64` (separate Intel `.dmg` or Universal `.dmg`) using Electron 45.4.1's prebuilt `darwin-x64` binary and optionally lower `LSMinimumSystemVersion` from `14.0` to `13.0` (zero app-code changes required — engine is pure JS + WASM).
- **Windows desktop app (`Glassine-Setup.exe`) — v2:** Deferred until after Online-First + Web Sharing + Zero-Agentman Bridge ship (browser access unblocks Windows reviewers/devs immediately).
- **Repo-Linked "Apply to Code" & Visual Verify Loop — v2 (Free):**
  - Link a board/artboard to a local repo folder + `localhost` route.
  - Auto-tag imported artboards with `sourceUrl` + baseline version checkpoint to compute an exact layer diff.
  - 1-click **"Apply to Repo"** runs the user's own local coding agent inside their repo with the layer diff + HTML/CSS + resolved comments to make idiomatic edits/PRs ($0 COGS → **Free**).
  - 1-click **"Verify live"** re-captures `localhost` side-by-side against the approved artboard to verify zero drift.

---

## 7. Phased Build Sequence

- **Quick Win (optional anytime):** **Intel Mac build** (`darwin-x64` / Universal DMG + landing page link).
- **Phase 1 — Core Foundation:**
  1. Online-first personal & team boards schema + `Free / Pro / Team` entitlements + `board_collaborators` + strict server-side AI image paywall (`pro`/`team` only).
  2. Hidden local synced replica on desktop so all boards sync continuously while keeping local MCP instant.
  3. Synced human-first comments in Postgres + `/live` WebSockets + Resend email digests.
  4. Zero-Agentman process-bound singleton WS agent bridge (`claude/channel` push-wake + direct runner/listener for Codex, Antigravity, opencode; strict own-agents-only dispatch).
- **Phase 2 — Web Experience (`glassine.thesunset.live`):**
  1. **Design first on a Glassine board:** Web Dashboard (`/`), Web Board Viewer (`/b/:id` — desktop + mobile), Published Versions switcher, and updated Share popover with default-closed toggles & Pro gates.
  2. Implement & ship Web Dashboard, Web Viewer, board-scoped assets, uploaded WebP LODs, and updated desktop Share & Plans UI.
- **Phase 3 — Billing (Stripe) + v2 Expansions:**
  - Wire Stripe checkout/subscriptions (`Pro` $15/$18 · `Team` $20/$24).
  - Repo-linked "Apply to Code" & live visual verify (Free).
  - Windows desktop build (`Glassine-Setup.exe` + GitHub Actions + Azure Trusted Signing).
  - Internal/private vs. client comments, browser editing, S3/R2 blob storage, shared team libraries.
