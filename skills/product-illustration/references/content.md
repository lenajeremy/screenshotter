# Content and realism

> Screens cited as `slug sNN` (or a page's name and its screen, `Linear s04`) are 2x screens of the studied pages, fetched with `board_design_guide { path: "linear-app s04" }`; the page's full study is `<slug>/illustrations.md`, and a screen's computed CSS is `<slug>/screens/sNN.json`. Open them to see what a rule means before you apply it.


How the best product illustrations make the product believable and carry one idea. This covers the moment shown, data, names, numbers, invented companies, density, skeleton bars versus real text, the type inside the UI, and keeping one story across a page.

Source: the content sections of 59 page studies (57 scored, plus Amie and Linear Agents unscored), the "outstanding" and "weaknesses" notes in each study, and screens checked by eye. Screens are cited as `slug sNN`. Counts are approximate because one page can use several patterns. Pixel sizes are CSS px at 1x unless marked.

---

## The short version

1. Every strong illustration is one sentence of product truth, shown at one frozen moment, inside the product's own UI.
2. The data is specific and it checks out. Polar's "Gross margin 61%" is (18,437.09 − 7,106.83) / 18,437.09. Warp's legend says "17 active" and the grid shows 17 blue cells.
3. The same invented company, people and IDs run through the whole page. Linear's `vehicle_state` bug sits in the hero issue and in the Slack thread. Mercury's "Ops / Payroll $2,023,267.12" appears in three tiles.
4. One line is readable at a glance. Everything else may be small, dense texture.
5. Real pages include bad news: a red row, a failed run, "Engagement: Poor".
6. Skeleton bars work only when the bar itself is the information (its colour, length or position). They fail when they replace the content the feature acts on.
7. Inside the UI, the type has three voices: the product's sans for UI, mono for anything a machine wrote, and sometimes a serif or display face for the one big number or word.

---

## 1. The patterns

### 1.1 The product's own UI, at true scale, with believable data

**About 50 of 59 pages.** This is the default of the field, not a differentiator. The exceptions are pages whose art is mood or metaphor: Vercel's hero triangle and blue slab, Mercury's glass discs and ripple, Orb's dither tiles, Resend's cube, Tines' flower beds, Attio's dark arc and funnel.

- Inner text is 11 to 14px, the size the real app uses. Examples: Linear Inter Variable 12-13px, Hex IBM Plex Sans 12px/16.8px, Zed 13-14px with 13px/20px mono, Cal.com -apple-system 12-13px, Stripe sohne-var 9-13px.
- The studies praise this in nearly the same words on 40-odd pages: "not lorem ipsum", "not Item 1". It is the minimum entry fee.
- **Works best on:** every page type. It is strongest for developer tools and fintech, where the UI and its data are the proof (Polar, Hex, Railway, Stripe, Ramp).

### 1.2 Freeze one moment mid-action

**About 45 of 59 pages freeze at least one scene mid-action.** A still screen says "here is a product". A frozen moment says "it is doing the job right now". The common moments:

| Moment | Pages (examples) |
|---|---|
| Typing caret mid-word | Attio "How do I win my deal with GreenL\|" (s00), Cal.com "Find 45 minutes with Priya for a design re\|" (s10), Granola "did I promise to \|" (s07), Linear Agents "@cha\|" (s02), Hex "Style this li\|" (s05), GitBook "How do I get started wit" (s00), Notion AI prompt with caret (s05), Railway, Polar, Cloudflare and xAI block carets. **About 12 pages.** |
| Work in progress | Railway "Deploying..." (s01), Render "Deploying" with spinner (s00), Plain "Working…" and "Searching Datadog logs…" (s04), Retool "Generating... (esc to interrupt)", Radar "BUILDING BUSINESS PROFILE... 1%" (s00), Ramp dotted spinners in invoice fields (s03), Polar "VAT 19% calculated" with spinner (s08), Mercury "Uploading 2/3" (s06), Trigger "2/3 translating pages.." (s07), Cloudflare "Building" and "Queued" rows (s06). **About 22 pages.** |
| Tooltip held on the key point | Hex "Quantum drives - Core Worlds / Q3 Revenue: $21.29M" (s02), Framer "Aug 5 / Pageviews 95,621" (s10), Lemon Squeezy "101 deliveries ... 1 failed" (s15), Vercel Observability "Visitors 595,106" (s00), Trigger "Run waiting 01:41:21" (s05), Neon "Resource limit reached / CPU load 120%" (s10). **About 10 pages.** |
| An object caught moving | Attio kanban card tilted about 3deg mid-drag (s06), xAI PDF chip tilted about 8deg over a 72% bar, Weavy toggle mid-flip (s16). |
| Something just arrived | Railway toast "Starting deployment..." (s01), Stripe Billing "Subscription created" toast (s02), Linear Customer Requests toast "Requested project completed" (s05), Slash "Credit approved! $90,000.00" (s03), Campsite "Started a call" with Join (s05). |
| A state change shown with strikethrough | incident.io "Severity: ~~Minor~~ → Major" (s10), Superhuman "~~48 hours~~ 36 hours" (s02), Warp "fail" struck through (s04). |

**Works best on:** AI and agent products. Their whole claim is "it works while you watch", so a caret, a "Thought for 11 seconds" row and a spinner are the claim itself (Hex, Linear, Plain, Cursor, Raycast). On dark pages the moment is usually a single bright line in a dim panel. On light pages it is usually a floating toast or popover.

### 1.3 Cause and effect in one frame

**About 20 pages.** The input and the result it produces sit side by side, so the picture explains itself.

- Stripe Tax s00: a postcode node leads by a dotted line to the tax line, which resolves from a grey placeholder to "US$2.05".
- Radar s03: a dotted line runs from the card-number field to "Risk score 28 Low risk".
- Loops s03: design tokens (#FC5200, 24px, Inter) beside the email they style.
- Vercel Observability s03: the query form beside the chart it made.
- Stripe Connect s10 and Stripe Tax s08: the API call beside the UI it builds, in cards of the same size.
- Resend s09: React code beside the rendered email.
- Framer s06 and Weavy s16: the prompt beside the result, and the result matches the words.
- Linear s04: a Slack request beside the board where the issues land.
- Hex s05: the prompt that built each dashboard tile hangs off its bottom edge.

**Works best on:** developer and infrastructure products ("one call gives you this UI"), and AI builders ("this prompt made that").

### 1.4 Before and after, or problem and fix

**About 13 pages.**

- Ramp s06 to s08: five real systems tied by dotted arrows ("Systems that never spoke"), then calm tiles ("Now sing together").
- incident.io s04: a Problem / Solution toggle (white pill on an `rgb(241,235,226)` track, 176 x 54) switches the scene.
- Cloudflare s04: a field of ghosted incident cards ("2931 Open incidents") beside one clean orange slab ("Pushed 108 new updates today").
- Neon s10: "Without Neon" in red against "With Neon" in green, on the same traffic shape.
- Better Stack s01: a full-width bar for $56,774 against a 13px dot for $687.
- Mercury s12: "$5M Mercury" against "$250K Industry standard", which really is 20x.
- Trigger s05: a hatched $0.06 bar against a $0.00 waiting line.
- Tuple s04: a drag-to-compare App Veil.
- Orb s03: a hollow "STATIC PRICING" circle fills to "ACTIVE PRICING".

**Works best on:** pricing, cost and reliability claims, where the number is the argument. Show the comparison as shape (bar versus dot, tall versus stub) so it reads before the numbers do.

### 1.5 The product inside the tools people already use

**About 24 pages.** The product is shown inside a Slack thread, a terminal, a Claude window, a macOS menu bar or a doc editor. These hosts are instantly recognised, which borrows their credibility.

- **Slack:** Linear s04, Hex s02, Cursor s04, incident.io s10, Better Stack s09, Plain s04 ("Started from Slack").
- **Terminal or CLI:** Cursor s00, Hex s02 (`hex thread create`, Thread ID, ISO timestamp), Polar s09, Render s00, Railway s01, Retool (Claude Code with `retool_generate_react_app (MCP)`), Cloudflare s07, Plain s01, Trigger s00.
- **AI chat windows:** Hex (a Claude window), Better Stack (a Claude-style chat), Framer MCP tabs (Claude / Cursor / Codex).
- **macOS desktop:** Cal.com s00 (a frosted menu bar over Safari), Tuple s00, Notion Calendar s02, Granola s15, incident.io s01 (a lock screen, a Mac window and a dock of integrations).
- **Doc editor:** Superhuman s02 (a Google Docs-like page with File Edit View menus).

**Works best on:** integrations, agents and anything that claims "works where you work". On dark pages, the terminal does this job. On light pages, Slack and the Mac desktop do.

### 1.6 One invented world and one story across the page

**About 18 pages** keep the same company, people or IDs through several illustrations:

| Page | Thread |
|---|---|
| Linear | One project: "Faster app launch" DRV-8852 and the `vehicle_state` sync bug in the hero, then "blocking initial render on a full vehicle_state sync" in the Slack thread (s04), with ENG IDs throughout |
| incident.io | INC-22189 "checkout-service returning 5xx" in the hero (s01), the On-call phone (s08) and Investigations (s09). The Response tab (s10) switches to an auth-service incident, which breaks the thread. |
| Mercury | "Ops / Payroll $2,023,267.12", AP and AR in the accounts panel (s03), the automations tree and the permissions card (s10) |
| Hex | NexaCorp in the agent, Claude, Slack and CLI windows (s02), "NEXACORP / APR-SEP REVENUE" on the dashboards (s05), `nexacorp.hex.tech` in the CLI |
| Railway | `backend`, `postgres` and `pg-data` recur from the deploy (s01) to the canvas (s03) to networking (s05) |
| Stripe family | Shared invented merchants across product pages: Roastery (home s01, Radar s00, Billing invoice s03), Cartsy (home, Radar), Queried (Billing, Radar), Toybox Labs (Connect, Radar), Showflix (Tax, Connect), Jane Smith (Radar, Tax, Billing) |
| Others | Granola (Northwind, Alex Park), Polar (Acme Inc), Cursor (Acme), Lemon Squeezy (Jojo's Store, "iPhone 12 Mockups"), Mixpanel (Northbeam), Resend (ACME), Loops (Acme lifecycle), Windsurf ("Migrate billing to Stripe v3" in two scenes), Linear Customer Requests (ACME and "Multi-cloud cost dashboard" in the hero, filter and toast) |

**Works best on:** long scrolling product pages. The page then reads as one day of work rather than a feature grid. The studies say exactly this of Linear: "a day of work and not a feature grid".

### 1.7 Skeleton bars instead of body text, with real labels kept

**About 10 pages** use bars, blurs or placeholder blocks where text would be. Only two lean on them across the whole page: Campsite and ReadMe.

- Campsite s03 and s05: 8px `rgb(240,240,240)` pills replace message bodies. Titles, names, "Started a call" and the green Join button stay real.
- ReadMe s04: 6px pills in `#8712FF` and `#E8CBFF`. The real words are only the labels that carry the mechanism: POST, GET, v3.1 LIVE, DEFAULT, API CALLS 354,530.
- GitBook s02: three mint bars and one orange `#FF5A1F` bar with a warning triangle. The orange bar is the story: "this line is wrong".
- Stripe Tax s00: a grey "obfuscator" sits over the unknown tax value until the number arrives.
- Radar s00: skeleton rows fill in as checks complete.
- Mercury s06: the bill is blurred and faded so only the three AI chips read ("Landon Green", "CC-4307", "$4,874.75").
- Failures: the Tuple s10 whiteboard (code drawn as purple, blue and grey bars, on a page whose hero shows real TypeScript), Mixpanel s05 ("grey and low-contrast; they carry little meaning") and Neon s01 (the one detail that would sell it, the model name, is blurred out).

**Works best on:** white-on-white light pages with a "calm" brand (Campsite, ReadMe, GitBook). Use them when the feature is about structure, flow or state rather than content. Avoid them on dark pages, where grey bars on near-black read as a page that has not loaded.

### 1.8 Density as texture versus density as content

**About 12 pages** use type too small to read on purpose (6 to 10px), so the density itself says "serious, full, real":

- Ramp s00: 10px agent cards ("the text is deliberately too small to read at a glance: it carries texture").
- Lemon Squeezy s00: 8-9px iPad dashboard.
- Notion Calendar s00: about 8px.
- Notion AI s07: 7-8px.
- Railway s10: 6px environment canvases.
- Also Retool's gallery, Better Stack's hero logs, Zed's dimmed editor tiles and Mercury's laptop dashboard.

The good ones pair texture with one readable line. Ramp sets the chat bubbles at about 20-22px over 10px documents ("there is always a human voice to read first"). Mercury puts 14-16px chips over a blurred bill. The weak ones have nothing readable at all: Notion Calendar, Lemon Squeezy and Mixpanel are all flagged as "unreadable at 1x" with no focal line.

**Works best on:** heroes and backgrounds, never on the card that explains a feature.

### 1.9 Three type voices inside the UI

- **Mono for machine strings: about 30 pages.** IDs, logs, CLI, filter expressions, tool names, meters and eyebrows. Examples: Polar `tokens.in 195,120`, Loops `plan is pro` / `signed up < 7d`, xAI `book_appointment - 0:28`, Radar "SCANNING...", Ramp's globe tags "LONDON OFFICE GBP48,000".
- **A serif or display face: about 10 pages.** It is used for the one big number or word, or for the brand of the invented customer shown inside the UI:
  - Loops "Healthy" at about 52px and the numerals 124 and 1,240 (s04, s07).
  - Plaid "1863".
  - Hex, a serif bold title for the Claude answer.
  - Cursor, a serif site being built inside the browser pane.
  - Stripe Connect, "THE BRUSH" in serif "to feel like a different company's brand".
  - Granola note titles.
- The studies name the effect: "this makes the UI look designed, not default" (Loops), and "the UI says technical and human at once" (xAI).

**Works best on:** mono works on any page. It carries most of the load on dark developer pages (Warp, Trigger, Neon, Railway, Polar). A serif works best on warm light pages (Loops, Granola, Cursor, Hex).

### 1.10 Numbers that carry the argument

**About 15 pages** let a number, or two numbers, be the whole idea. This goes beyond decoration:

- Stripe Connect s00: price pills on the connectors show the money splitting between customer, Shopify and merchant. "The numbers in the pills are the story."
- Dub s05: a funnel of 7.2K, 165 and $506 over a band that narrows.
- Trigger s05: "$0.06" against "$0.00".
- Better Stack s01: "approx. **$56,774** per month" against $687, with a 7-line footnote of assumptions "which makes it feel honest".
- Polar s00: "Gross margin 61%".
- Railway s14: a split-flap board reading "LOGS 1,041,989,517,139".

### 1.11 Honest data, bad news included

**About 15 pages** show something that went wrong:

- Resend s14: "Engagement: Poor", Opened 0%, and `jackson@xerox.com` bounced as Spam.
- Polar s06: "Atlas (Flex) −27%" in red.
- Hex: "down 8.4% vs prior period" in terracotta, and 2 failed evals.
- Vercel Observability s04: a full red 500 row `[FetchError]: Failed to load data`.
- Warp s04: struck-through fail rows.
- Neon s10: "Outage triggered".
- Linear s05: a red hatched overrun tail on a Gantt bar.
- Lemon Squeezy s15: "1 failed" with a Resend button.
- Cloudflare s04: "P0" badges.
- Slash s08: "WARNING: ACH flagged".
- Radar s03: "High 70/100".

The Resend study puts it directly: "A generic card would use Lorem and rounded round numbers."

**Works best on:** monitoring, security, billing and email: products whose job is to catch problems. On these pages a clean, all-green dashboard reads as fake.

### 1.12 State shown by brightness and colour, not words

**About 12 pages.**

- Polar s08: done is white, in progress is grey with a spinner, future steps are dim.
- Warp s00: queued ▩ at `rgba(26,21,34,.2)`, working ■ at `#2a1eff`.
- xAI: played waveform bars are dark (#555-#666), unplayed are light (#d9d9d9). The playing voice card has a dark waveform, the idle cards a pale one.
- Linear Customer Requests s05: a toast stack at opacity 1 / .7 / .4 / .1 / 0.
- Campsite: colour is rationed to one signal per scene (green `#22c55e` for resolved and join, blue `#3b82f6` for sent).
- Raycast s06: tool rows are dimmed to read as in progress.

---

## 2. Techniques, with real values

### 2.1 Names: companies, people, IDs

**Invented companies.** There are two strategies.

- **Your own workspace is called Acme.** About 12 pages do this: Loops, Polar ("Acme Inc / joe@acme.com"), Render ("Acme > Production", `github.com/acme/api`), Campsite ("Acme, Inc."), Dub (`acme.link`), Linear Customer Requests (ACME), Vercel Observability (`acme.co`), Cursor (`about-acme.md`, "Acme Labs"), GitBook, Resend ("Weekly Acme Newsletter"), Better Stack (tenant "Acme") and xAI ("Acme Support"). These are tools the viewer uses themselves, and Acme reads as "your company here".
- **A small business that fits the buyer.** Stripe invents merchants: Roastery (coffee, for in-person payments: "Mocha Latte US$5.50, Loyalty (10% off) −US$0.55"), The Brush (a salon marketplace, with "Hair Flair Salon EUR1,902.00"), Showflix (streaming, for digital tax), Cartsy (a marketplace), Togethere, Quantum and Powdur. Others:
  - Plaid: "Gingham Bank", "Brocade", "WonderWallet".
  - Lemon Squeezy: "Jojo's Store".
  - Mixpanel: "Northbeam".
  - Granola: "Northwind".
  - Mercury: "Bianca Cosmic".
  - Windsurf: real ML-research task titles ("Tune the WSD warmdown ratio").
- **Wit, used sparingly:**
  - Hex's NexaCorp sells "Teleportation pads, Quantum drives, Wormhole initiators" across "Core Worlds, Mid-Rim, Outer Rim".
  - Retool's accounts are "Corellia Reserve, Jedha Port Sweep, Mustafar Ridge Treasury".
  - Cal.com books "Get Rickrolled" with Rick Astley.
  - Tuple's last eyebrow reads "FINAL, DESPERATE CTA".
  - The joke never breaks the UI: the numbers and layout stay real.

**Real brands appear only as tools and integrations.** Examples: Datadog, Okta, Jira, PagerDuty, Wiz (Tines), Snowflake (Retool's prompt), Grafana (incident.io), model names (Claude Opus 5.5, GPT-5.6 Sol, Gemini 3.1 Pro). Real logos are proof of a real integration. A few pages put real companies into data rows (Attio's target-account table of OpenAI, Harvey, Cursor and Granola) or show real customers' own pages (Vercel: Notion, Zapier, Mintlify). That is a customer-proof choice the brand makes.

**Our rule overrides the study here:** use real company logos everywhere a logo belongs, the customer logo row and customer cards included. "This is just the first pass, which has to look as realistic as possible"; when a site goes live, the person swaps in their own customers or tells the agent to. Don't ask about it. Vendors and tools in the data (Figma, AWS, Gmail, Steam) get their real logos too. The story's own company, whose data runs through the illustrations, stays invented.

**People.** The names are varied and international, written the way each surface writes them:

- **Formal records use full names:** Jane Smith, Priya Shah, Dana Park, Joseph Myers, Theo Marshall, Maya White, Amanda Huynh, Lena Brandt, Hiroshi Tanaka, Elias Weber, Sophie Laurent, Shannon Rhee, Zeina El Tawil.
- **Chat uses lowercase handles:** Linear's "lena, didier, andreas" at 2:49 PM, and Cursor's "swhitmore 5m".
- **Casual threads use first names:** incident.io's "Matthew", "Nicole", "Rob H.".
- **Avatars** are small real photos (Linear 14-36px, Zed 16px with a `0 0 0 1px #ebebec` ring, Granola and Campsite faces). Never initials in a circle: reviewers flagged initials on every page that used them. Generate one consistent set of portraits (same light, same crop) or use Unsplash. Notion uses its own ink mascot faces as avatars, which ties the UI to the brand. Agents get brand marks or blob avatars, never human faces: Warp uses an `rgb(156,88,240)` blob with `border-radius:50% 50% 50% 5px`, and Cursor gives each bot a distinct coloured blob.

**IDs and machine strings** follow real formats:

- **Issue and ticket IDs:** INC-22189, ENG-926, MKT-1028, DRV-8852, T-2088, #ORD-88234.
- **Code and runtime IDs:** commit 3f9a2c1, branch `main`, UUID `586ae99a-f383-40e5-bebe-c3d8a4f2aad9`, sandbox IDs sbx-a04e / sbx-91c2, deploy versions v30492 / v30491 / v30490, PR #436, an ARN `arn:aws:iam::123456789012:role/factory-agent`.
- **Test conventions people recognise:**
  - Cards: Visa 4242 (Polar, Radar, Tax), "Mastercard ....1234" and "•••• 1234".
  - Bank accounts: "JPMORGAN **** 3145", "SEB •••• 9128".
  - Keys: `sk_test_...`.
  - Emails: `@example.com`, and Resend's own `delivered@resend.dev`.
  - Phone: a 555 number ("+1 (415) 555-0132").
  - EIN: "47-•••••••••".

### 2.2 Numbers

- **Not round.** Use cents and odd digits. Examples: Polar $18,437.09 and $20,936.09, Mercury $2,023,267.12, Lemon Squeezy $22,499.44 and MRR $25,488.55, Retool $42,837,219, Slash $68,026.43, Stripe Connect EUR12,382.22 against EUR10,205.13 for the previous period. The Polar study adds: "The numbers are not round and not repeated across screens."
- **Abbreviate with 2 to 3 significant digits.** Write 9.22B, 7.2K, 48.2K, 1.2M or 354,530. Never "9B" or "10K".
- **Make the arithmetic check out.** All of these were verified:
  - Polar s00: (18,437.09 − 7,106.83) / 18,437.09 = 61.5%, shown as "Gross margin 61%".
  - Stripe Tax s00: 10.25% of US$20.00 = US$2.05, total US$22.05.
  - Resend s14: 546 / 29,486 = 1.85% bounced, 137 / 29,486 = 0.46% unsubscribed, 2 / 29,486 rounds to 0.01%.
  - Mercury s12: $5M / $250K = 20x, the headline claim.
  - Lemon Squeezy s02: a $49.00 sale becomes a $46.50 payout after tax and fees.
  - Warp s00: the legend says "224 tasks · 17 active", the grid is 8 x 28 = 224 cells, and 17 of them are blue.
  - Radar s03: scores agree with their tags (28 Low, 24 Low, 70 High in pink `#EA2261`).
- **Mix currencies when the product is global.** Stripe Tax uses US$, EUR and INR ("INR 4,937,243 / INR 20,000,000 19%"). Polar takes EUR in and pays USD out ("€2,735.81" in, "$2,412.60" out). Ramp's tags read "EUR52,000 / GBP48,000 / JPY640,000 / MX$95,000".
- **Pair a dim count with a bright result.** Loops s05 shows "Free → Pro" with a grey count of 124 and a dark 3.2%. Polar, Resend and Vercel Observability do the same. The eye reads the result first and the count backs it up.
- **Set cents small and raised for big balances.** Mercury s03 does this for "$2,023,267.12".
- **Use tabular figures** wherever numbers stack in columns (Slash, Dub, Linear IDs, Trigger timers).
- **Let numbers move.** Railway has a split-flap board, Ramp rolls digits, Polar ticks numbers, Trigger's timer ticks live (01:41:20 to 01:41:21), and Stripe Connect s00 rolls "Total sales" as each order lands.

### 2.3 Time

- **Relative time for fresh events:** "now", "2m ago", "4 min ago", "12d", "Just now", "in 45m", "@Today", "@Last Monday".
- **Absolute time with the precision of the source:**
  - Chat: 12:32 and 2:49 PM.
  - Logs: "13:39:24.59" (Vercel Observability) and "Nov 12 00:06:30" (Railway).
  - CLI: ISO, "2026-07-30T16:06:34.601Z" (Hex).
  - Incidents: UTC, "12:13:20 UTC" (incident.io).
- **Regular steps that read as a real log.**
  - Cloudflare s06 deploys at 11:25, 11:28 and 11:32 PM.
  - Notion AI s04 steps back one week per row: @Today, @Last Monday, @Aug 17, 2026, @Aug 10, 2026, @Aug 3, 2026.
  - Its "Created by" column rotates three people: Jason, Catherine, Natalie.
- **Current dates.** Mercury's "Invoice date May 1, 2026" is noted as "dates are in 2026, so it is current". Tuple s00 and incident.io s01 both show "Fri Nov 13" a few minutes apart on the capture day, so they appear to read the visitor's clock. Lemon Squeezy's "Apr 02, 2021" and "26 Sep, 2023" date the page.

### 2.4 Charts

Generic charts are smooth sine waves with no event. The best charts have one event, real units, and marks that say what is final and what is not.

- **Irregular data with one event:**
  - Stripe Billing has about 45 bars of irregular height with one tall spike near 80% across.
  - Mixpanel has one line that dips from 28K to 21K and recovers to 27K: "one line, one story".
  - Vercel Observability s01 has a flat grey line that turns red, peaks and falls for "/api/auth error rate increased to 42%".
  - Loops s07: "a polyline with small kinks (looks like real data)".
- **Real axes with units:** "2.5 vCPU, 25 GB, 25 K" (Railway s07), "300k / 150k / 0" (Vercel Observability), "$200 to $800" (Dub), "0h / 1h / 2h / 3h" (Trigger), "12h ago / now".
- **Dashed for the unknown:**
  - Hex s05 continues a purple line as a dashed forecast after a dotted "Today" line.
  - Customer.io s01 dashes the last, incomplete segment.
  - Railway draws a dashed orange limit line, and Neon a limit line that the red spike crosses.
- **An end dot.** Loops ends its line in a 9px `#FC5200` dot with a `repDotIn` animation. Dub and Polar also end lines in dots.
- **Running off the edge.** Resend s14 cuts the last point at the right axis, so the series continues.
- **One semantic colour.** Vercel Observability marks the anomaly in red, with a `rgb(255,240,240)` band and pill; everything else is grey.

### 2.5 Type inside the UI

| Role | Size and style seen | Pages |
|---|---|---|
| Product UI text | 11-14px, the product's own sans | Linear 12-13 Inter Variable, Hex 12/16.8 IBM Plex Sans, Zed 13-14, Cal 12-13 -apple-system, Arc 13/16 at weight 350, Attio 13-15, Stripe 9-13 sohne-var |
| Node titles / subtitles | 14px semibold over 13px grey (Loops); 14px over 12px (Attio) | Loops s02, Attio s05 |
| Labels over values | 13px grey label over 14px/500 dark value | Radar s03 |
| Small caps labels | 11-13px uppercase with letter-spacing | Resend s14 (11px), Connect, Tax receipts |
| Mono, machine strings | 11-13px; Polar about 12px with wide spacing | Warp Azeret Semi Mono 11px, .88px tracking, `rgba(26,21,34,.45)`; Tines Roobert Mono 12px/13.8px 700, .48px tracking; Cloudflare Apercu Mono Pro 12px/16px, −0.48px; ReadMe Geist Mono 9px/12px, .18px caps |
| Mono uppercase concept labels | about 0.1-0.12em tracking | Orb s03, Linear Customer Requests "SUPPORT TOOLS" |
| Code | 13px/1.6 to 13px/22.75px mono | Stripe Connect, Warp, Stripe Tax (13px/24px), Zed 13px/20px rows |
| The one readable line | 16-28px | Ramp chat bubbles about 22px, Notion AI prompt about 22px, Plain question 19px/28px, Mercury chips 14-16px, Stripe Tax price about 28px bold, Resend "Good" 28px, Dub numbers 20px/600, Mixpanel KPIs 24-28px |
| Display number or word | 48-60px; light weight or serif | Loops "Healthy" about 52px serif, Hex numerals about 60px, Stripe stats 48px weight 300, −0.96px, gradient-clipped |
| Texture only | 6-10px | Railway s10 6px, Notion Calendar 8px, Lemon Squeezy 8-9px, Ramp hero 10px |

**Text fades instead of ellipses.** This is how real apps truncate:

- Zed: `mask: linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px))` on 24px thread rows.
- Arc: `.tab-title { mask: linear-gradient(90deg, #000 calc(100% - 18px), transparent) }`.
- Cursor: `mask-image: linear-gradient(to right, #000 80%, transparent)` on sidebar names.

**Shimmer on "working" labels:**

- Cursor: `linear-gradient(90deg, rgba(0,0,0,.38) 30%, #26251e 55%, rgba(0,0,0,.38) 70%) 0 0/300% 100%`, clipped to text, 2s linear infinite.
- Windsurf: `.36 / .7 / .36` alpha stops.
- Raycast Pro on dark: `white .2 / #fff / .2`.
- Granola: an AI-writing wipe in brand colours, `linear-gradient(90deg, #292929 0 33%, #febe29 40%, #ff91e0 45%, #cebef8 50%, #d2e4f8 55%, #d1e043 60%, transparent 67%)`.

**Text arriving.**

- Plain s06: each word is a `span.cac-w` with animation `cac-in` (opacity 0 and `blur(4px)` to clear, about .4s). The card grows by transitioning height.
- Linear: blur(8px) to 0 with opacity, staggered.
- Customer.io: one Lottie group per word.

**Inline chips in prose:**

- incident.io puts code chips inside an AI message (`POST /api/checkout`, `GatewayHighErrorRate`, `main.go:236`, `RecoverMiddleware`).
- Linear puts `vehicle_state` inline.
- ClickUp puts a violet @Brain mention chip in the thread.
- Raycast puts app chips with real 17px logos (Linear, Things) inside the user's bubble.

### 2.6 Skeletons and placeholders, exact values

- **Campsite skeleton text:** 8px-high pills in `rgb(240,240,240)` at 45/60/75/90% widths, `border-radius: 9999px`.
  - Grey bubbles: `rgb(240,240,240)`, radius 18px, lines `rgba(0,0,0,.1)`.
  - Sent bubble: `rgb(59,130,246)`, lines `rgba(219,234,254,.4)`.
  - Real titles and names always sit above the bars.
- **ReadMe:** 6px pills in purple `#8712FF` (display-p3 .53 .07 1), light `#E8CBFF` and grey. One saturated focal element per cell.
- **GitBook:** 20px-high pill bars in mint (`#A3F2D0`-ish), with one `#FF5A1F` bar and a warning icon. A toast reads "Checking the content for errors" at about 17px, with a short orange loading underline.
- **Stripe Tax obfuscator:** `linear-gradient(95deg, rgba(255,255,255,.3), rgba(255,255,255,0) 95%), linear-gradient(#fafafa, #ededed 90%)`, radius 4px, about 54 x 21px. The real number replaces it in about 2-3s.
- **Stripe loading placeholders as art:** 1px dashed `#FFD7EF` boxes on `#FFFAFD` with a conic-gradient sweep, then real content fills in.

### 2.7 People in motion

- **Name-tag cursors:**
  - Tuple: a pill with a 1px white border, `linear-gradient(#e06c48, #cd3e29)`, `drop-shadow(0 1px 1px rgba(0,0,0,.2))`, moved by translate transitions.
  - incident.io: "Ryan" in amber and "Nia" in blue, with 15px avatars.
- **System cursors:** Cal.com uses an SVG with `drop-shadow(0 2px 3px rgba(0,0,0,.25))`. Dub and Clerk place a black arrow on the exact control the story is about ("Confirm pending payouts", the password field).

---

## 3. What separates the best pages from the rest

The top pages (Stripe 9; Hex, incident.io, Linear, Loops, Railway, Ramp, Stripe Connect, Radar and Tax at 8) are not more realistic than the 6s and 7s. Most pages in the study use real-looking data. The difference is what the data is for.

**1. The data tells a story; it is not a sample.** In Hex s02 one question ("Can you break this out by region too?") is asked and answered in four surfaces at once: the Hex agent, a Claude window, a Slack thread and a CLI. The repetition is the claim ("ask from anywhere"). Polar is just as believable, but "after the third window they blur together and nothing says which one is the main idea". Windsurf (6) has "real product content" in every tile, yet "all tiles are the same shape and tone ... no diagram of how agents connect".

**2. The same world runs through the page.** In Linear, the hero issue's `vehicle_state` returns in the s04 Slack thread. incident.io's INC-22189 runs from the hero lock screen (s01) to the On-call phone (s08). Mercury's accounts repeat in three tiles. Compare Amie, where repeated "Week Kickoff" frames "feel samey": the same content is reused without moving the story forward. Repeating the world is good. Repeating the picture is not.

**3. The numbers do the arguing and they check out.** Stripe Connect's s00 pills split a payment in front of you. Polar's margin, Resend's percentages, Mercury's 20x and Warp's 17 active all compute. Vercel Observability is flagged for a slip ("21,0124"), Weavy for a "PROPMT" typo, and Resend shows Delivered 29,486 at 100% next to 546 bounced. A careful viewer catches each one, and it costs trust.

**4. One line is readable.** Ramp, rated 8, uses 10px documents but 20-22px chat bubbles, so a human voice reads first. Notion AI s04 sets its rows at about 19px with one lifted, teal-ringed row and a cursor on it. Notion Calendar (6), Lemon Squeezy (6) and Mixpanel (7) shrink whole products to 8-9px with no readable line, and each study flags it.

**5. The content admits failure.** The 8-rated monitoring and finance pages all have red somewhere: incident.io's whole product is an outage, Radar has "High 70/100", Hex has "down 8.4%" and 2 failed evals. The 6-rated Stripe Payments shows "flat and generic" charts in saturated cyan, blue and violet that "clash with the quiet palette", with no event in them.

**6. The moment is chosen, not defaulted.** Attio's hero is the home screen mid-typing "How do I win my deal with GreenL|". That one input carries "ask, don't click". Stripe Tax's hero waits on a placeholder, then the postcode resolves it. Compare Cal.com, where "several scenes are cropped so far that their story is lost (s00 shows only a strip of the window)". Even strong pages lose points here when the moment is not pointed out: Cursor has "no annotation or callouts for what to look at; the user has to find the idea in dense UI", and Linear has "no callouts or captions explain what to look at in the dense panels".

**7. Skeletons are used for state, not to save effort.** In Campsite s05 the bars hide only message bodies. The event ("Started a call", four faces, Join) is real, and the call is the story. In GitBook s02 the bar's colour is the story. Tuple s10 draws code as coloured bars on the one card about annotating code. The study calls it "abstract and weak compared with the others", next to a hero that shows real TypeScript. ReadMe's light bento is its best illustration, but the study still notes "little real data ... the Metrics and Guides visuals say little".

**8. The fiction fits the buyer.** Stripe sells to merchants, so its scenes are a coffee roaster's terminal (stripe-com s01: "Pay Roastery US$5.46", with the same order on the checkout), a salon marketplace (Connect) and a streaming service's VAT (Tax s12, "No tax because reverse charge applies"). The scenes tell a Stripe buyer "this is your business". Generic "Acme" works for tools where the viewer is the user (Loops, Polar, Render), but no page made Acme memorable.

---

## 4. Mistakes that make illustrations look flat, cheap, generic or AI-made

**Content that is generic**

- Lorem ipsum, "Item 1", "John Doe", "User", "Card Title". Studies on about 40 pages define quality as the absence of these.
- Round, all-positive numbers: $10,000, 50%, every delta green and up.
- Smooth sine-wave charts with no event and no units. Vercel Observability's study: "A generic card would use Lorem and smooth sine waves."
- A "Dashboard" with no company, no date and no person in it.
- Three or more cards with the same layout and the same kind of content. Framer's three agent cards repeat "art left, chat right" and start "to feel samey". Windsurf's tiles are all the same shape.
- Logos in a grid with no relation drawn: Stripe Tax's logo river "reads as a logo grid rather than a data flow", and Dub, Customer.io and Granola are flagged the same way.

**Content that is wrong or careless**

- Numbers that do not add up, percentages that do not match counts, typos in labels. Examples: Vercel Observability "21,0124", Weavy "PROPMT", Resend's Delivered = Sent next to 546 bounced.
- Stale dates (Lemon Squeezy 2021 and 2023) or dates that cannot be true (a "Today" row older than the next row).
- An abstract placeholder where a detail would sell the idea. Neon blurs the AI Gateway model name. Stripe's Visa card has "no details (no name or number) so it reads as a placeholder". Slash shows "$0 under every bank" in its sweep diagram.
- A crop that cuts the line carrying the meaning. Ramp's policy card "cuts text mid-word, which reads as a bug". Raycast's Translate rows and Mercury's invoice form are flagged too. Cropping is good when it implies more rows. It is bad when it removes the point.
- Overlays on top of the content: Hex's pills cover axis labels ("reads as accidental overlap"), Mercury's pause buttons sit on the permissions card, and Shopify's play button covers the insight panel.

**Content that is empty**

- An empty window in the hero. incident.io's terminal is "almost empty (dark box with a cursor), which wastes a large area".
- Blank or loading boxes at rest. Examples:
  - Clerk: an empty dashed "Organization UI Components" box, "which looks unfinished".
  - Weavy: a grey 3D card until its embed loads.
  - Cloudflare: blank cells until scroll triggers them.
  - Mixpanel: cards "often blank white at the moment they enter".
  - Linear: the hero "starts empty" for 2-3s.
- Metaphor tiles with no product tie. Mercury's discs and ripple ("Guidance with three dots is the weakest"), Customer.io's geometry ("does not say support"), Attio's arc and funnel ("atmosphere rather than explaining anything") and Resend's hero cube ("unrelated to the later UI") are all flagged.
- Skeleton bars that replace the thing the feature acts on (Tuple s10, Mixpanel s05).

**Content that cannot be read**

- A whole product shrunk to 8-12px with no focal line (Notion Calendar, Lemon Squeezy, Mixpanel, Stripe Billing 8-12px, Hex 11-13px cut mid-word, Dub 10-12px).
- Dark-on-dark: grey labels at low alpha on near-black. Raycast, Resend ("Engagement 41% and grey labels are hard to read"), Trigger, Linear and Raycast Pro are all flagged.
- No annotation in a dense scene, so the viewer has to find the idea in 12px UI (Cursor, Linear, Loops, Resend).

**Tells that a page was made by AI, on this theme**

These are inferred from what the best pages consistently do, not quoted from one study.

- Everything is perfect: no failed row, no pending state, no odd number.
- Names from one culture, or famous-sounding placeholder names.
- The same three people reused on every surface in the same order.
- Every number ends in 0 or 5, and every trend goes up and to the right.
- Invented features or tools the product does not have. Pages earn trust with real integrations shown by their real marks.
- The UI type matches the marketing headline font. Real products use their own UI face; Windsurf's app UI is in Inter, "a different face from the page's nbInternationalPro headings".
- Emoji used as icons in every row. Real pages use emoji only where the product does (Campsite channel names, ClickUp reaction counts "🚀 16").

---

## 5. Rules and recipes

### 5.1 Rules

**Before you draw**

1. Write the idea as one sentence of product truth, such as "Billing turns raw usage into an invoice and a margin". If you cannot, do not draw yet.
2. Pick the one moment that proves the sentence: mid-typing, mid-deploy, a tooltip held on the event, a toast that just landed, or a value resolving. Freeze the scene there.
3. Decide what the viewer reads first. Make exactly one line readable: 16-28px, at full contrast. Let everything else be 11-14px product text or 6-10px texture.
4. Fill in a story sheet (recipe 5.2.1) before writing any HTML. Every name, ID and number in the illustration comes from it.

**Names**

5. Invent the company. Use "Acme" when the viewer is the user of the tool. Invent a small, specific business when the product serves the viewer's customers: a coffee roaster, a salon, a streaming service.
6. Use real brands only as tools and integrations the product really connects to. Never show a real company as a customer with made-up figures.
7. Write people the way the surface writes them: full names in records, lowercase handles in chat, first names in threads. Mix cultures. Give agents brand marks or drawn avatars, never human faces.
8. Use real ID formats: INC-22189, ENG-926, commit `3f9a2c1`, UUIDs, ISO timestamps, `sk_test_...`, Visa 4242, `@example.com`, 555 phone numbers.

**Numbers and time**

9. Never use round numbers for money or counts. Use cents and odd digits. Abbreviate big numbers with 2-3 significant digits (9.22B, 48.2K).
10. Compute every derived number from its inputs: margins, percentages, totals, payouts after fees, "N active" against what the picture shows. Check them before shipping.
11. Put one piece of bad news in every data scene: a red row, a failed run, a negative delta, a "Poor" score. Show it in the product's own error style.
12. Date the scene in the current year. Use relative times for fresh events and the source's own precision for logs. Space logged events at believable intervals.
13. Give charts one event (a spike, a dip, a crossing), real units on the axes, a dashed segment for forecast or incomplete data, and a dot on the last point.

**Type inside the UI**

14. Use three voices: the product's sans for UI, mono for anything a machine wrote (IDs, logs, CLI, filter expressions, tool names), and, optionally, a serif or display face for the single hero number or word.
15. Keep product text at 11-14px with greys for secondary text. Set mono labels at 11-12px, uppercase with 0.02-0.12em tracking. The pages use ReadMe .18px at 9px, Tines .48px at 12px, Warp .88px at 11px and Orb about 0.12em.
16. Use `font-variant-numeric: tabular-nums` on stacked numbers. Pair a dim count with a bright result.
17. Truncate with a mask fade, not an ellipsis.

**Density and skeletons**

18. Make texture-density deliberate. Use tiny unreadable type only in backgrounds and heroes, and always with one readable line on top.
19. Use skeleton bars only when the bar is the information: its colour shows state, its length shows a quantity, or its position shows the wrong line. Keep every title, name, label and number real.
20. Never put a skeleton where the content is what the feature works on (code for a code tool, a message for a messaging AI). Never blur the one detail that would sell the idea.
21. Show progress as brightness: done in full colour, in progress in grey with a spinner or shimmer, pending dim.

**Across the page**

22. Keep the same company, people, IDs and numbers across every illustration on the page. Move the story forward each time: the same incident, the next step.
23. Vary the layout of consecutive illustrations. Repeat the world, not the composition.
24. Do not crop through the line that carries the meaning. Crop the rows that only prove there is more.
25. Nothing may sit on top of the key content (play buttons, pills, cookie-style overlays). The picture must be complete in a still frame: no empty windows, no loading boxes at rest.

### 5.2 Recipes

#### 5.2.1 Story sheet (fill this first)

```json
{
  "idea": "Usage billing turns raw token events into an invoice and a visible margin.",
  "moment": "Mid-cycle on Nov 13: usage is counted, the card charge is drafted, one customer is losing money.",
  "readableLine": "Gross margin 61%",
  "company": { "name": "Northwind Labs", "domain": "northwind.dev", "kind": "AI search API", "workspace": "Acme" },
  "people": [
    { "name": "Priya Shah", "handle": "priya", "role": "Finance lead", "avatar": "photo" },
    { "name": "Hiroshi Tanaka", "handle": "hiroshi", "role": "Engineer", "avatar": "photo" },
    { "name": "Billing Agent", "role": "agent", "avatar": "brand-mark" }
  ],
  "ids": { "invoice": "INV-20417", "customer": "cus_8Ks2QaPz", "commit": "3f9a2c1" },
  "numbers": {
    "revenue": 18437.09,
    "inferenceCost": 7106.83,
    "margin": "=(revenue - inferenceCost) / revenue -> 61.5% -> show 61%",
    "tokens": "9.22B"
  },
  "badNews": "Atlas (Flex) margin -27%, red",
  "states": { "done": ["Payment captured", "Screened for fraud"], "working": "VAT 19% calculated", "pending": ["Tax remitted", "Paid out"] },
  "integrations": ["Stripe", "Claude", "Slack"],
  "reusedLater": ["Northwind Labs", "INV-20417", "Atlas -27%"]
}
```

#### 5.2.2 Data helpers that keep numbers honest

```js
// Deterministic so the same page always shows the same data.
function rng(seed = 7) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const r = rng(42);

// Odd, believable money: never round.
const odd = (base, spread = 0.35) => +(base * (1 - spread / 2 + r() * spread)).toFixed(2);
const money = (n, cur = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(n);
const compact = n =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 }).format(n); // 9.22B, 48.2K

// Derive, never type, the dependent numbers.
const revenue = odd(18400), cost = odd(7100);
const margin = Math.round(((revenue - cost) / revenue) * 100) + '%';

// Line items that sum exactly to the total.
function split(total, parts) {
  const w = Array.from({ length: parts }, () => 0.4 + r());
  const s = w.reduce((a, b) => a + b, 0);
  const cents = w.map(x => Math.floor((x / s) * total * 100));
  cents[0] += Math.round(total * 100) - cents.reduce((a, b) => a + b, 0);
  return cents.map(c => c / 100);
}

// Log timestamps at believable, uneven intervals.
function stamps(start = new Date(), n = 5, minGapS = 40, maxGapS = 260) {
  const out = []; let t = start.getTime();
  for (let i = 0; i < n; i++) { out.push(new Date(t)); t -= (minGapS + r() * (maxGapS - minGapS)) * 1000; }
  return out; // newest first
}
const ago = d => { const m = Math.round((Date.now() - d) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`; };

// IDs in real formats.
const hex = n => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('');
const commit = () => hex(7);                         // 3f9a2c1
const ticket = (p = 'ENG') => `${p}-${900 + Math.floor(r() * 2200)}`; // ENG-2088
```

#### 5.2.3 Type voices inside the mock

```css
.mock {
  --ui: "Inter", system-ui, sans-serif;           /* the product's own face, not the headline font */
  --mono: "Geist Mono", "IBM Plex Mono", ui-monospace, monospace;
  --display: "Newsreader", Georgia, serif;         /* optional, one number or word only */
  --ink: #141413; --ink-2: rgba(20,20,19,.62); --ink-3: rgba(20,20,19,.42);
  font: 13px/18px var(--ui); color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.mock .label  { font: 500 11px/14px var(--ui); color: var(--ink-3); text-transform: uppercase; letter-spacing: .06em; }
.mock .value  { font: 500 14px/20px var(--ui); color: var(--ink); }
.mock .machine{ font: 12px/16px var(--mono); color: var(--ink-2); letter-spacing: .02em; }
.mock .eyebrow{ font: 500 11px/14px var(--mono); text-transform: uppercase; letter-spacing: .1em; color: var(--ink-3); }
.mock .hero-number { font: 300 48px/1 var(--ui); letter-spacing: -.02em; }      /* or font-family: var(--display) */
.mock .count  { color: var(--ink-3); }   /* dim count ...  */
.mock .rate   { color: var(--ink); font-weight: 500; } /* ... bright result: 124  3.2% */

/* Big balances: small, raised cents (Mercury) */
.amount .cents { font-size: .62em; vertical-align: .42em; margin-left: .05em; }

/* Truncate like a real app (Zed / Arc) */
.fade-end { white-space: nowrap; overflow: hidden;
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px));
          mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent calc(100% - 4px)); }
```

```html
<div class="mock">
  <span class="eyebrow">NORTHWIND / NOV CYCLE</span>
  <div class="label">Revenue</div>
  <div class="value amount">$18,437<span class="cents">.09</span></div>
  <div><span class="machine">tokens.in</span> <span class="count">195,120</span> <span class="rate">$0.10</span></div>
</div>
```

#### 5.2.4 Work in progress: caret, shimmer, word reveal

```css
/* Typing caret (block for terminals, thin for inputs) */
.caret::after { content: ""; display: inline-block; width: 1.5px; height: 1.1em; margin-left: 1px;
  background: currentColor; vertical-align: -.15em; animation: blink 1.06s steps(1) infinite; }
.caret.block::after { width: .6em; }
@keyframes blink { 50% { opacity: 0; } }

/* "Working..." shimmer (Cursor values) */
.shimmer { background: linear-gradient(90deg, rgba(0,0,0,.38) 30%, #26251e 55%, rgba(0,0,0,.38) 70%) 0 0 / 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent; animation: sh 2s linear infinite; }
.dark .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.2) 30%, #fff 55%, rgba(255,255,255,.2) 70%); }
@keyframes sh { to { background-position: -300% 0; } }

/* Words arriving (Plain) */
.w { display: inline-block; animation: win .4s both; }
@keyframes win { from { opacity: 0; filter: blur(4px); } }

@media (prefers-reduced-motion: reduce) { .caret::after, .shimmer, .w { animation: none; } .shimmer { color: inherit; background: none; } }
```

```html
<p class="prompt caret">How do I win my deal with GreenL</p>
<div class="row"><span class="shimmer">Searching Datadog logs…</span></div>
<p id="q"></p>
<script>
  const words = 'Why is our invoice $480 higher this month?'.split(' ');
  q.innerHTML = words.map((w, i) => `<span class="w" style="animation-delay:${i * 70}ms">${w}</span>`).join(' ');
</script>
```

#### 5.2.5 Step list with brightness as state (Polar)

```html
<ol class="steps">
  <li class="done">Payment captured</li>
  <li class="done">Screened for fraud</li>
  <li class="working">VAT 19% calculated</li>
  <li class="pending">Tax remitted in Germany</li>
  <li class="pending">Paid out to SEB •••• 9128</li>
</ol>
<style>
  .steps { list-style: none; padding: 0; font: 13px/20px Inter, system-ui; }
  .steps li { display: flex; gap: 8px; align-items: center; padding: 4px 0; }
  .steps li::before { content: ""; width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .done    { color: #fff; }                 .done::before    { background: #fff; }
  .working { color: rgba(255,255,255,.62); } .working::before { border: 1.5px solid rgba(255,255,255,.62); border-right-color: transparent; animation: spin .8s linear infinite; }
  .pending { color: rgba(255,255,255,.3); }  .pending::before { border: 1.5px dashed rgba(255,255,255,.3); }
  @keyframes spin { to { transform: rotate(1turn); } }
</style>
```

#### 5.2.6 Skeleton bars that still say something

```html
<!-- Campsite: only message bodies are bars; the event stays real -->
<div class="bubble"><i style="width:90%"></i><i style="width:75%"></i><i style="width:45%"></i></div>
<div class="bubble sent"><i style="width:80%"></i><i style="width:60%"></i></div>
<div class="call">Started a call <button>Join</button></div>

<!-- GitBook: the bar's colour is the information -->
<div class="doc"><i class="ok" style="width:92%"></i><i class="ok" style="width:88%"></i>
  <i class="bad" style="width:70%"></i><span class="warn">⚠</span><i class="ok" style="width:36%"></i></div>

<style>
  .bubble { background: rgb(240,240,240); border-radius: 18px; padding: 14px; width: 320px; display: grid; gap: 8px; }
  .bubble i { display: block; height: 8px; border-radius: 9999px; background: rgba(0,0,0,.1); }
  .bubble.sent { background: rgb(59,130,246); margin-left: 60px; }
  .bubble.sent i { background: rgba(219,234,254,.4); }
  .call { background: #0d0d0d; color: #fff; border-radius: 18px; padding: 14px 16px; font: 500 14px Inter; display: flex; justify-content: space-between; align-items: center; }
  .call button { background: #22c55e; color: #fff; border: 0; border-radius: 9999px; padding: 6px 14px; font: 600 13px Inter; }
  .doc { display: grid; gap: 10px; }
  .doc i { display: block; height: 20px; border-radius: 9999px; }
  .doc .ok  { background: #A3F2D0; }
  .doc .bad { background: #FF5A1F; }
</style>
```

#### 5.2.7 Placeholder that resolves to the answer (Stripe Tax)

```html
<div class="line">Sales tax (10.25%) <span class="amt" data-value="US$2.05"><i class="ghost"></i></span></div>
<style>
  .ghost { display: inline-block; width: 54px; height: 21px; border-radius: 4px; vertical-align: middle;
    background: linear-gradient(95deg, rgba(255,255,255,.3), rgba(255,255,255,0) 95%), linear-gradient(#fafafa, #ededed 90%); }
  .amt b { display: inline-block; animation: pop .35s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes pop { from { opacity: 0; transform: scale(.8); } }
</style>
<script>
  // 20.00 * 0.1025 = 2.05: derive it, don't type it.
  setTimeout(() => document.querySelectorAll('.amt').forEach(el => el.innerHTML = `<b>${el.dataset.value}</b>`), 1800);
</script>
```

#### 5.2.8 A chart series with one event, a forecast and an end dot

```html
<svg id="chart" viewBox="0 0 480 160" width="480" height="160" aria-label="Signups, Jan to Jun"></svg>
<script>
  const r = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(11);
  const n = 48, pts = [];
  for (let i = 0, v = 20; i < n; i++) {
    v += (r() - 0.45) * 1.6;                  // gentle drift with noise
    if (i === 30) v -= 7;                     // the event: a drop
    if (i > 30 && i < 38) v += 0.9;           // recovery
    pts.push(v);
  }
  const lo = Math.min(...pts) - 2, hi = Math.max(...pts) + 2;
  const x = i => 24 + (i / (n - 1)) * 440, y = v => 140 - ((v - lo) / (hi - lo)) * 120;
  const today = 40;                            // after this point the data is a forecast
  const path = (a, b) => pts.slice(a, b + 1).map((v, k) => `${k ? 'L' : 'M'}${x(a + k).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  chart.innerHTML = `
    <g stroke="rgba(0,0,0,.06)">${[0, 1, 2, 3].map(k => `<line x1="24" x2="464" y1="${20 + k * 40}" y2="${20 + k * 40}"/>`).join('')}</g>
    <g font-family="ui-monospace,monospace" font-size="10" fill="rgba(0,0,0,.42)">
      <text x="0" y="24">30K</text><text x="0" y="144">10K</text><text x="${x(0)}" y="158">Jan</text><text x="${x(n - 1) - 18}" y="158">Jun</text></g>
    <line x1="${x(today)}" x2="${x(today)}" y1="16" y2="140" stroke="rgba(0,0,0,.25)" stroke-dasharray="2 3"/>
    <path d="${path(0, today)}" fill="none" stroke="#7856ff" stroke-width="2"/>
    <path d="${path(today, n - 1)}" fill="none" stroke="#7856ff" stroke-width="2" stroke-dasharray="4 4" opacity=".6"/>
    <circle cx="${x(today)}" cy="${y(pts[today])}" r="4.5" fill="#7856ff" stroke="#fff" stroke-width="2"/>
    <g transform="translate(${x(30) - 8},${y(pts[30]) + 10})">
      <rect width="132" height="22" rx="6" fill="#141413"/><text x="8" y="15" font-size="11" fill="#fff" font-family="Inter,system-ui">Signups −20% · Mar 2</text></g>`;
</script>
```

#### 5.2.9 Ship check

Run this before publishing any illustration.

- [ ] I can say the idea in one sentence, and the frozen moment proves it.
- [ ] Exactly one line reads at a glance (16-28px, full contrast). Nothing covers it.
- [ ] No lorem, no "Item 1", no "John Doe", no round money, no all-green trend.
- [ ] Every derived number computes from its inputs, and every legend matches the picture.
- [ ] There is one piece of honest bad news, in the product's own error style.
- [ ] Dates are this year. Times use the source's precision. Logged events have uneven but believable gaps.
- [ ] Names, IDs and numbers come from the story sheet and reappear in later illustrations.
- [ ] Real logos for every brand: integrations, vendors, tools and the customer row. Real photos for every person. No initials, letter circles or names typed in a font as logos.
- [ ] Type uses the product sans plus mono for machine strings (plus at most one display number). It is not the headline font.
- [ ] Skeleton bars, if any, carry state by colour, length or position, and every label around them is real.
- [ ] Crops cut only rows that prove "more". Text truncates with a mask fade.
- [ ] A still frame is complete: no empty terminal, no blank card, no loading box at rest.
