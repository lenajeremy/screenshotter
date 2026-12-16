# Gallery: the 59 pages studied

Every page in the study, best first, with what its illustrations share and its strongest one. Scores are the page studies' own (1 to 10); two pages were not scored.

For any page, read with `board_design_guide` (it fetches each from Glassine the first time):

- the full study (every illustration, its real CSS, a rebuild recipe): `<slug>/illustrations.md`
- every screen at 2x: `<slug> sNN` (or `<slug>/screens/sNN.jpg`), with its computed CSS in `<slug>/screens/sNN.json`
- a contact sheet of all screens: the slug alone, `<slug>`; the full page: `<slug>/page.jpg`
- close crops from the web scout and Mobbin sections, where they exist: under `mockups/web/` and `mockups/mobbin/`

## Look at these first

| For | Look at |
|---|---|
| A callout that escapes the card | stripe-com-tax s00, stripe-com-connect s00 |
| Connectors that draw the explanation | stripe-com-radar s00, ramp-com s06 |
| Dark glass product window | www-raycast-com s02, www-raycast-com-pro s01 |
| Focus by dimming on dark | linear-app s04, linear-app-customer-requests s05 |
| A layered desktop scene | incident-io s01, cursor-com s00, www-granola-ai s00 |
| Frosted double frame on a lit stage | stripe-com s01, stripe-com-billing s00, mixpanel-com |
| The product's own canvas as the diagram | railway-com s03, loops-so s02, render-com s00 |
| Engineering figures and captions | www-warp-dev s00, neon-com s09, trigger-dev s05 |
| Isometric line art | linear-app s02, www-raycast-com s15 |
| One story across the page | hex-tech s02, incident-io, linear-app |

## Stripe · 9
`stripe-com` · https://stripe.com/ · 12 illustrations, 8 built in code

- **Language:** Real small-scale DOM product UI (6px radii, #E5EDF5 hairlines, believable data) on a single warm gradient world (orange, pink, violet, indigo) in light sections, and navy with indigo chips, dot grids and fine glowing lines in dark sections. Canvas particles and line bundles for mood, raster for the card, ribbon and photos.
- **Best:** The Payments bento (terminal and Roastery checkout). It uses a frosted double frame (rgba(248,250,253,.45) with blur(12px) around a white page), a stage of radial gradient discs, real line-item data, and cropping off the card edge.
- **Studied:** Payments bento (terminal and checkout) (screen s01); Billing plan card on blurred blobs (screen s01); Iridescent Visa card (screen s02); Particle ring and dotted globe (screen s02, s06)

## ClickUp · 8
`clickup-com` · https://clickup.com/ · 9 illustrations, 7 built in code

- **Language:** Two worlds. The light world (hero, closing CTA) shows the real product at full fidelity with named people and a small story. The dark world (Brain section) is near-black hairline-grid cells with mono uppercase captions and mini-UI fragments cropped off the card edge and faded by masks. One blurred conic gradient (blue, magenta, orange) is reused as the only colour source.
- **Best:** The Brain six-cell bento (s08/s09): each cell is a tiny believable scene (Memory Updated card, model carousel, role radio stack, MCP hub with routed lines) lit by a single blurred conic-gradient halo under it, so colour only spills where meaning is.
- **Studied:** Hero workspace window (screen s00, s01); Brain triptych, dark cards (screen s07); Brain feature bento, six cells (screens s08, s09); Feature wall with lit tiles (screen s03)

## Hex · 8
`hex-tech` · https://hex.tech/ · 7 illustrations, 6 built in code

- **Language:** Real product windows (white, 1px violet-ink ring, 6px radius, 26px and 103px tinted shadows) on warm noisy paper, labelled by dashed mono tabs, cropped off the edges and paired with 1px-stroke technical line art on a dotted grid; colour comes only from the product data and brand marks.
- **Best:** The agent window trio (chat, Claude MCP, Slack, CLI): dense, believable NexaCorp data with a tooltip mid-hover, a shadow stack that fades on the back windows, glass frames, and windows cropped mid-word at the viewport edge.
- **Studied:** Agent window trio (screen s02); Hero node graph with glass logo bubbles (screen s01); Dashboard cards with floating prompt pills (screen s05); Evals window cropped off the page edge (screen s06)

## Linear · 8
`linear-app` · https://linear.app/ · 6 illustrations, 6 built in code

- **Language:** Real product UI fragments from one invented project on near-black (#08090A) panels, defined by inset hairlines and mask fades, cropped at the edges and dimmed except for one foreground card. Abstract claims use 0.5px isometric line art filled with the page colour.
- **Best:** The Slack-thread-over-faded-kanban composition (s04): a bright chat card over a board that dissolves through stacked mask-image gradients, so a human request visibly becomes issues with no drop shadow.
- **Studied:** Hero app window on a lit floor (screen s00, s01); Isometric line figures FIG 0.1 to 0.3 (screen s02, s03); Slack thread over faded kanban (screen s04, s03); Roadmap timeline and beeswarm chart (screen s05, s06)

## Loops · 8
`loops-so` · https://loops.so/ · 8 illustrations, 8 built in code

- **Language:** Calm cream product cards in one shared shell (1px #E9E8E6 border, 14px radius, soft long shadow with an inset top highlight, a Human/Agent toggle header), filled with real data in Inter, mono and a serif display face, with one orange accent (#FC5200).
- **Best:** The lifecycle workflow graph (s02): a dot-grid canvas holding real two-line nodes with a selected Branch node and tidy elbow connectors, on a card with a precise shadow stack.
- **Studied:** Hero product window and agent demo (screen s00, s01); Lifecycle workflow graph (screen s02); Theme token editor (screen s03, s04); Segments metrics card (screen s04, s05)

## Railway · 8
`railway-com` · https://railway.com/ · 9 illustrations, 8 built in code

- **Language:** One fake Railway project canvas in a near-black window (#13111c, 16px radius, hairline inner ring) holding small status cards joined by dashed lines on a dot grid, set on a per-chapter tinted field or a painted dusk sky, with a train motif on a rail linking the chapters.
- **Best:** The deploying window over the painted sky (s01): real build logs and a toast, with a floating pill tab bar lit by a five-layer blue glow, overlapping the window edge.
- **Studied:** Hero deploy window over painted sky (screen s00); Deploying window, log and tab bar over the sky (screen s01); Architecture canvas (screen s03); Private networking between two cards (screen s05)

## Ramp · 8
`ramp-com` · https://ramp.com/ · 7 illustrations, 5 built in code

- **Language:** Real finance artefacts with true numbers and names, set as white objects on a warm-grey tray (about #F4F2F0, 1px rgba(33,33,33,.1) border, 12px radius), with almost no shadow, fades and masks for depth, and one lime accent.
- **Best:** The "Systems that never spoke" to "Now sing together" Lottie scene: accurate receipt, spreadsheet, PDF, chat and card-form artefacts joined by dotted arrows, which resolves into order on scroll.
- **Studied:** Systems that never spoke -> Now sing together (screens s06, s07, s08); Hero agent scene (screen s00); Bento row 1 - Ramp card with chat and Draft Invoice (screen s03); Bento row 2 - three tiles (screens s03, s04)

## Raycast · 8
`www-raycast-com` · https://www.raycast.com/ · 9 illustrations, 8 built in code

- **Language:** Dark glass UI replicas built as real DOM with real data, on near-black with one red accent, lit by hairline inner highlights and stacked shadows, plus blue isometric line art on a blueprint grid for developer topics.
- **Best:** The Clipboard History window: a real-DOM launcher replica inside a two-layer glass frame with a 5-shadow stack, masked bottom fade and floating plus-lighter glass pills, rising from a fake Mac menu bar on scroll.
- **Studied:** Clipboard History window in glass frame (screen s02); Hero ribbon field (screen s00); Extension reel cards (screen s05); Isometric developer figures on blueprint grid (screens s14 to s17)

## Stripe Connect · 8
`stripe-com-connect` · https://stripe.com/connect · 7 illustrations, 6 built in code

- **Language:** Real-looking fictional product UI (The Brush, Showflix, Shopify, euro amounts) in white cards with one two-layer navy-blue shadow recipe, hairline dashed connectors with pill labels, and code panels placed next to the UI they produce.
- **Best:** The hero phone with payment-flow callouts: a Shopify dashboard in a pale soft-rimmed phone, with dashed-ring role pills and euro price pills on hairline connectors that pop in one after another and then change scene to DoorDash and Lyft. The callout numbers carry the whole money-splitting idea.
- **Studied:** Hero phone with payment-flow callouts (screen s00); Flow diagram beside code (screen s10); Code plus live onboarding UI cards (screens s05 to s07); Payment methods settings card (scout crop)

## Stripe Radar · 8
`stripe-com-radar` · https://stripe.com/radar · 5 illustrations, 5 built in code

- **Language:** Real Stripe-style product UI (Cartsy form, risk scores, dashboard) in hairline-bordered 6px white cards on #F8FAFD, one indigo brand colour with pink reserved for risk, blue-tinted shadow stacks, and dotted or dashed connectors that join an input to its result.
- **Best:** The dark grid hero: one white sign-up card on a near-invisible 1px navy grid with a 200px-blurred indigo/magenta glow, wired by drawing dashed pink connectors to a live fraud checklist and risk readout, so the animation itself explains how Radar works.
- **Studied:** Dark grid hero, fraud pipeline (screen s00); Lifecycle diagram with travelling gradient border (screens s01, s02); Transaction and account fraud bento (screen s03); Dispute management bento (screen s04)

## Stripe Tax · 8
`stripe-com-tax` · https://stripe.com/tax · 9 illustrations, 8 built in code

- **Language:** Real Stripe product surfaces as white 8px cards with no borders on pale #f6f9fc or white skewed sections, lifted by one bluish two-layer shadow, with purple used only on the element being explained.
- **Best:** The hero checkout card, where a dotted connector with a pill leads from a blurred tax line out of the card to a "Postcode" node that fills purple, because it turns a static checkout into an animated explanation of the product.
- **Studied:** Hero checkout with tax callout (screen s00); No-code dashboard card beside code editor (screen s08); Thresholds table card (screen s10); Receipt on teal wedge (screen s11)

## Tines · 8
`www-tines-com` · https://www.tines.com/ · 6 illustrations, 6 built in code

- **Language:** Flat sticker-style botanical line art in one saturated purple with orange, green and pink accents, with uniform heavy outlines and no gradients, set against one glass-frosted SVG product window with real data and a video-scrubber timeline.
- **Best:** The 3B product window: a frosted-glass app drawn as SVG with real names and times, a flower bed showing through the blur, and a video-style scrubber with chapter pills, so a static screen reads as a guided tour.
- **Studied:** 3B product window with timeline scrubber (screen s00, s01); Chandelier of monitors (screen s02); Three line-art column cards (screen s02, s03); Flower bed in the environment panel (screen s03, s04)

## incident.io · 8
`incident-io` · https://incident.io/ · 5 illustrations, 5 built in code

- **Language:** Warm paper neutrals (#F8F5F0 card, #F1EBE2 stage) plus one orange (#F25533); live HTML product UI at real scale showing the same checkout incident (INC-22189); soft ink-tinted shadows; tilted floating label chips as captions.
- **Best:** The hero desktop scene (s01-s02): a gradient and blurred-glow wallpaper with a phone, a Slack-style AI thread and a terminal each crossing the Mac window edge, all real HTML with a scroll-driven parallax.
- **Studied:** Hero desktop scene (screen s01, s02); "Problem" workflow graph (screen s04); Platform arc (screen s06); Tabbed product panels with floating chips (screens s08, s09, s10, s11)

## Attio · 7
`attio-com` · https://attio.com/ · 12 illustrations, 12 built in code

- **Language:** Quiet light product UI at true scale with believable data, hairline-ring plus layered soft shadows, edge-cropped with mask fades and one overlapping floating card per visual; the dark half switches to conic rim-light arcs, wireframe canvas and tile rows.
- **Best:** The hero app window: a 16px-radius translucent (80%) window with backdrop blur and a five-layer shadow over a pale blue wash with vertical line texture, containing a typing prompt box that carries the whole agent-first idea.
- **Studied:** Hero app window (screen s00); Companies table with floating agent card (screen s03); Workflow node graph (screen s05); Kanban deal board with a dragged card (screen s06)

## Cal.com · 7
`cal-com` · https://cal.com/ · 9 illustrations, 7 built in code

- **Language:** Flat, calm, light-grey product UI: white cards with hairline cool-blue rings instead of shadows, nested rounded frames, tiny real data, one dark accent, halftoned photos as accents.
- **Best:** The hero macOS desktop with a Safari window, frosted menu bar and stepped booking/confirmation/AI-chat states, because the whole OS context makes the UI feel real.
- **Studied:** Hero desktop with Safari window (screen s00, s01); Integration hub (screen s08); Bento feature cards (screens s05, s06, s07); Assistant app window (screen s04, s05)

## Campsite · 7
`www-campsite-com` · https://www.campsite.com/ · 8 illustrations, 4 built in code

- **Language:** White cards on a white page, tilted 2 to 5 degrees and overlapping like loose paper, real titles with grey skeleton bars for body copy, one five-layer micro shadow everywhere, hand-lettered arrows, and one rationed colour per scene.
- **Best:** The tilted chat-plus-video-call composition (s05): a white skeleton chat card under a dark call window rotated the opposite way, joined by a black "Started a call" pill with a green Join button.
- **Studied:** Hero app window (screen s00, s01); Connect the dots, backlinks and mention popover (screen s03); Chat bubbles + video call (screen s05); Summarize / Resolve / Follow up thumbnails (screen s02)

## Clerk · 7
`clerk-com` · https://clerk.com/ · 6 illustrations, 5 built in code

- **Language:** Real Clerk UI shown in a pale, paper-like world and small single-grey hardware objects wired together in a dark world. Both rely on 1px rings with stacked soft shadows, mask fades and one violet/cyan accent.
- **Best:** The dark object bento (s02-s04): nine cards where each feature is a small wired grey object (laptop, rack, keypad, cloud hub). Depth comes from tonal tiles, hairline inset highlights and radial fades into the card colour.
- **Studied:** Hero auth component stage (screen s00, s01); Dark object bento "Auth that keeps evolving" (screen s02, s03, s04); Light organisation bento (screen s05); Agent chip and glass UI details (screen s00, s08)

## Cursor · 7
`cursor-com` · https://cursor.com/ · 6 illustrations, 6 built in code

- **Language:** One shared warm-paper macOS window (10px radius, ring plus 70px soft shadow) filled with real agent workflows, floating, overlapping and cropped on muted public-domain landscape paintings.
- **Best:** The hero Cursor Desktop plus Cursor CLI windows (s00): a dense, believable, self-playing product scene with an element-inspector tag and overlap depth on a painting stage.
- **Studied:** Hero desktop + CLI windows (screen s00); Slack + terminal stacked windows (screen s04); Plan mode with PRD document (screens s01-s02); Cloud agents browser window (screen s03)

## Dub · 7
`dub-co` · https://dub.co/ · 8 illustrations, 8 built in code

- **Language:** Tiny, believable light-mode product UI on hairline-bordered white cards over #fafafa cells, masked to dissolve at the edges, with a restrained purple/green/orange identity palette.
- **Best:** The click-to-sale funnel (s05): real linked numbers (7.2K, 165, $506, 36%, 1.3%) over a glowing blue/purple/teal narrowing band, with a blurred conic overlay glow and mask fade.
- **Studied:** Hero partner dashboard (screen s00); Click-to-sale funnel (screen s05); Link domain stack (screen s03); Webhook event graph (screen s10)

## Framer · 7
`www-framer-com` · https://www.framer.com/ · 8 illustrations, 7 built in code

- **Language:** Real product UI in a strict dark grey ladder (#000/#111/#171717/#1F1F1F) with one blue accent, nested 25/15px radii, and gradient-masked crops that bleed off cell edges into black.
- **Best:** The Code-with-an-agent card (s06): 3D-tilted image cards with matrix3d and soft shadows inside a purple component outline, next to a real diff in chat, shows the product result and its code together.
- **Studied:** Editor window with agent (screen s02); Design agent canvas bento (screen s04); Code agent with 3D image wheel (screen s06); Platform feature bento with faded UI fragments (screens s08, s09, s10)

## GitBook · 7
`www-gitbook-com` · https://www.gitbook.com/ · 6 illustrations, 3 built in code

- **Language:** Warm off-white stage, one hot orange accent, glass-rimmed UI windows, dotted orange connector wiring with solid junction dots, and cropped glossy 3D ribbons.
- **Best:** The error-check card (s02): green skeleton bars with one orange bar and warning icon, a blurred glass toast breaking out of an offset dotted outline, and an out-of-focus ribbon at the card edge tell the product story with no text.
- **Studied:** Hero product window with AI assistant (screen s00, s01); Error-check card (screen s02); Agent and user hub diagram (screen s02, s03); Stadium system loop with isometric cube (screen s03, s04)

## Granola · 7
`www-granola-ai` · https://www.granola.ai/ · 7 illustrations, 3 built in code

- **Language:** Real, specific product UI in paper-white 24 to 28px windows and cards, layered on full-bleed photography, riso halftone wallpaper or flat lime fields, cropped off the edges, with a serif title and one AI-writing gradient text wipe.
- **Best:** The hero collage: a live-typing Q3 GTM note window over a lime plate and halftone print, with a call card and a Transcribing to Generate notes pill, because it tells the whole product loop in a few seconds with layered depth.
- **Studied:** Hero collage with live-typing note (screen s00); Before / In / After the meeting stack (screens s04 to s07); Granola Chat prompt card (screen s07); Humans in the room, not bots bento (screens s10, s11)

## Linear Customer Requests · 7
`linear-app-customer-requests` · https://linear.app/customer-requests · 8 illustrations, 8 built in code

- **Language:** Real Linear product UI in near-black hairline cards with believable data, no glows, depth from dimming, page-colour shadows and gradient masks that fade everything into the page.
- **Best:** The notification toast stack (s05): five toasts stepping 453 to 366px wide, 18px lower and opacity 1/.7/.4/.1/0, with page-coloured shadows, so it reads as a receding deck and animates by opacity.
- **Studied:** Hero overlapping project and customer panels (screen s00); Integration tree (screen s01); Filter table with hanging context menu (screens s03, s04); Logo handoff and masked issue card (screen s04)

## Mercury · 7
`mercury-com` · https://mercury.com/ · 9 illustrations, 0 built in code

- **Language:** Soft, tactile rendered objects (glass discs, light bars, embossed fingerprint, frosted cards) on flat tinted tiles, with sparse real UI fragments (same account names across tiles), baked in as video or webp. Light is the main material. Edges feather or crop off the tile.
- **Best:** The security trio on navy (s12): a bloom-lit white bar for the 20x claim, an embossed fingerprint, and debossed versus raised toggles. One lit object per tile gives clear depth and instant meaning.
- **Studied:** Scroll-scrubbed hero film, desk to laptop to dashboard (screens s00, s01, s02); Accounts panel with hand cursor on navy (screens s02, s03); "Watch bills pay themselves" tile with AI chips (screen s06); Virtual card tile (screen s06)

## Mixpanel · 7
`mixpanel-com` · https://mixpanel.com/ · 6 illustrations, 4 built in code

- **Language:** Small white product cards in a thick frosted-glass frame, floating on large saturated mesh-gradient stages (a different colour per feature), filled with real-sounding UI data and built in by staggered entry animations.
- **Best:** The Analytics/Metric Trees cards in the double-layer glass frame on a loud gradient, because the 4px frosted ring with an inner white highlight and an overlapping blurred tooltip gives depth that a flat card with a screenshot lacks.
- **Studied:** Hero product window (screen s00, s01); Feature card on gradient stage, Analytics line chart (screen s04); Metric Trees KPI cards (screen s07); Session Replay heatmap (screen s05)

## Neon · 7
`neon-com` · https://neon.com/ · 8 illustrations, 3 built in code

- **Language:** Black or pale-mint stages with monochrome product art, one green accent (plus red for failure), monospace labels, 1px hairline square frames, halftone/dither/noise texture, small orange node markers, no glow or big shadows.
- **Best:** The Lakebase architecture diagram (s09): nested dashed and solid boxes in three mint tones with a ghosted child branch, orange "+" nodes and one black "SCALES WITH LOAD" callout with a leader line, which carries the storage/compute split. It is a canvas, though, so no CSS exists for it.
- **Studied:** Lakebase architecture diagram (screen s09); Autoscaling before/after chart (screen s10); Five product tiles (screens s01, s02); Cascading browser windows (screens s05, s06)

## Notion AI · 7
`www-notion-com-product-ai` · https://www.notion.com/product/ai · 7 illustrations, 1 built in code

- **Language:** A flat grainy colour field (teal, yellow, salmon, peach) frames a white page-card that bleeds off the bottom, shows real fading data with one lifted element, and is captioned by a hand-inked mascot face.
- **Best:** The teal "Launch status updates" card: real weekly rows fading to nothing, one lifted white row with a folder icon, on a grainy teal field. One idea, one focal point, no chrome.
- **Studied:** Teal database card, "Launch status updates" (screen s04); Yellow agent-prompt card (screen s05); Peach "Environment Ask Info" slide with chat bubble (screens s00, s01); Salmon AI meeting notes / research answer (screen s07)

## Orb · 7
`www-withorb-com` · https://www.withorb.com/ · 4 illustrations, 2 built in code

- **Language:** Pastel blurred mint field behind calm diagrams of glassy mono-uppercase chips around one black node, plus dark dithered pixel tiles and small cropped real-data UI cards on a warm cream page.
- **Best:** The scroll-driven pricing orbit diagram, which turns an empty "Static pricing" outline into a full "Active pricing" map so the picture carries the argument.
- **Studied:** Pricing orbit diagram (screen s03); Dither-pixel art cards (screen s01); Event-stream chips (screen s07); Invoices chart card (screen s07)

## Plain · 7
`www-plain-com` · https://www.plain.com/ · 6 illustrations, 6 built in code

- **Language:** Quiet, flat and real: warm-grey (#f5f4f2) stages, white cards ringed with 1.6px #e8e6e1 borders, one green, specific content (T-2088, Priya Shah, $480 invoice), and scenes that play word by word as you scroll.
- **Best:** The Sidekick transcript card (s04/s05): a real-feeling agent thread on a warm-grey stage, with masked top fade, blur-in rows and tab progress bars that show the agent working.
- **Studied:** Hero radial burst (screen s00); Terminal and inbox windows (screens s01, s02); Sidekick agent transcript (screens s04, s05); Customer Agent thread (screen s06)

## Polar · 7
`polar-sh` · https://polar.sh/ · 10 illustrations, 9 built in code

- **Language:** Small near-black product windows (16px radius, hairline #181818 border, two inset #111 panels) with real fintech data, all set on one grey sand-dune photo, plus sparse white line art on canvas.
- **Best:** The hero Acme Inc dashboard: a live, believable token-billing window with a hatched revenue-vs-cost chart on a gritty dune photo, strong luminance contrast and ticking numbers.
- **Studied:** Hero usage dashboard (screen s00); Unit economics and margin by customer (screen s06); MCP connect terminal (screen s09); Order and merchant-of-record checklist (screen s08)

## Raycast Pro · 7
`www-raycast-com-pro` · https://www.raycast.com/pro · 7 illustrations, 6 built in code

- **Language:** Near-black field with graphite 137deg cards, 1px white-6% borders and 1px top highlights; real app UI faded out by CSS masks instead of frames; one accent hue per story; mono-type glyph diagrams.
- **Best:** The AI Chat window (s01): a 26px-radius glass window with a four-layer shadow stack and 0.5px black ring, plus plus-lighter glass pills and masks that dissolve its bottom into the page, filled with real Linear/Things chat content.
- **Studied:** AI Chat window (screen s01); Quick AI and AI Extensions cards (screen s02); Translator panel with blue glow (screen s05); Cloud Sync / Clipboard History / Window Management cards (screen s06)

## ReadMe · 7
`readme-com` · https://readme.com/ · 6 illustrations, 6 built in code

- **Language:** Blueprint-grid cells holding skeleton-UI cards in one accent hue per section, with connector-line sprites, mono spec captions and near-invisible stacked shadows.
- **Best:** The light feature bento (s04): six purple-on-white mini UIs with ghost back cards, one saturated focal element each, bottom fade into "FEA. [0n]" captions.
- **Studied:** Hero docs window with chat panel (screen s00, s01); Light feature bento with skeleton UIs (screen s04); Wired headline and editor mock on navy (screen s08); Linter score and commit cards (screen s10)

## Render · 7
`render-com` · https://render.com/ · 8 illustrations, 7 built in code

- **Language:** White product UI with 4px corners and hairline borders, one purple accent, mono type for machine output, real names and commands, soft violet gradients, everything cropped and faded by its cell edge.
- **Best:** The hero service graph with a live deploy terminal: nine real-named service cards, one purple focus-ringed card "deploying", and a dark terminal that prints build lines in sequence over a violet gradient mat.
- **Studied:** Service graph and deploy terminal (screen s00); Autoscaling chart bleeding off its cell (screen s04); Logs table with overlapping Memory chart (screens s04, s05); Three-step product fragments (screens s01-s02)

## Resend · 7
`resend-com` · https://resend.com/ · 7 illustrations, 5 built in code

- **Language:** Pure black stage; near-black cards with one hairline border (rgba(214,235,253,.19)) and 16 to 24px radii; real dense product UI cropped by black fade masks; one meaningful coloured glow per mock; a single glossy 3D object (the cube) plus rendered icon tiles as the physical counterpoint.
- **Best:** The Deliverability card (s07): a blurred green radial glow behind "98%" works as a status light, with real numbers and a neighbouring Engagement card clipped by the card edge. The card dissolves into its caption with a black gradient overlay.
- **Studied:** Hero black cube (screen s00); Test mode send bar and event timeline (screens s04, s05); Audience and Deliverability cards (screens s07, s08); Delightful editor window (screens s05, s06)

## Retool · 7
`retool-com` · https://retool.com/ · 5 illustrations, 1 built in code

- **Language:** Real, dense product UIs (named companies, plausible numbers) baked into soft pastel gradient tiles on a near-black page, cropped off the edge and overlaid with thin-line mono engineering-figure arcs, brackets and badges. Almost all raster JPGs or video; only the hero prompt box and logo chips are live DOM.
- **Best:** The sticky app-builder card stack (s02-s05): 760px rounded tiles, each with its own colour world and a cropped, believable UI (AstroTreasury $42,837,219, an MCP agent transcript), synced to a left list with 0.2-to-1 opacity fades.
- **Studied:** Sticky app-builder card stack (screen s02, s03, s04, s05); Integrations fan diagram (screen s05, s06); Governance arcs (screen s07); Hero prompt over tilted dashboards (screen s00)

## Shopify Editions · 7
`www-shopify-com-editions` · https://www.shopify.com/editions/ · 5 illustrations, 1 built in code

- **Language:** Real product UI placed on a tactile or spatial stage (shelf of sleeves, 3D props around a Flow card, photo backdrop, tilted blueprint plane), with one neutral stage and one saturated accent per chapter.
- **Best:** The Workflow flow card orbited by 3D skate wheel, board and beanie with quantity steppers, because the props act out the "inventory below 5" UI text.
- **Studied:** Record shelf of past Editions (screen s00); Workflow flow card with 3D props (Mobbin workflow-flow); Frosted insight panel over a photo (Mobbin sidekick-glass); Developer blueprint plane (Mobbin developer-3d)

## Slash · 7
`www-slash-com` · https://www.slash.com/ · 9 illustrations, 2 built in code

- **Language:** Near-black bento tiles (201deg #121317 to #0b0c0e, radius 10, masked overlay hairline) holding mostly baked 3D renders and design-tool UI exports with real figures and one accent colour each; cropped and faded at the edges, with a bold-lead caption beneath.
- **Best:** The FDIC sweep diagram and the API chip card: the diagram is a real, legible mechanism with a bright hub on dark nodes, and the API card has a lit bevelled chip with amber and white traces that carries the idea in one glance.
- **Studied:** Hero card on a phone (screen s00); Bento card shell with gradient hairline (all cards); Checking shield and Working Capital (screen s03); Corporate card fan (screen s03)

## Stripe Billing · 7
`stripe-com-billing` · https://stripe.com/billing · 6 illustrations, 5 built in code

- **Language:** Real Stripe dashboard and checkout UI shrunk to one idea per card, using white 6px-radius cards with hairline borders on pale grey-blue cells or painted orange-violet waves. One floating chip or toast overlaps each card, UI is cropped by the cell edge, and colour comes from a single accent gradient.
- **Best:** The hero Queried pricing-page morph: a frosted-glass browser window (rgba(248,250,253,.45) with blur(12px)) over a painted wave, with plans, invoice and pay UI animating between states.
- **Studied:** Hero pricing page morph (screen s00); Rate card plus plan picker on wave (screen s04); Subscriptions card with gradient-border toast (screen s02); Usage chart with floating Pro Plan chip (screens s02, s03)

## Tuple · 7
`tuple-app` · https://tuple.app/ · 6 illustrations, 5 built in code

- **Language:** Real-looking software UI (real code, names, macOS chrome) in zinc-grey cards at 12px radius with hairline borders, one accent per mode (purple light, green dark), edges dissolved with gradient masks and radial vignettes, explained through playable interactions.
- **Best:** The App Veil before/after compare slider: a draggable divider over two screenshots with glass "You see / Your teammate sees" pills, which makes the privacy feature understood by playing with it.
- **Studied:** Hero share window with live cursors (screen s00); App Veil before/after compare (screen s04, continued s05); Triggers workflow diagram (screens s07, s08); Bento of mini interactions (screens s02, s03)

## Vercel Observability · 7
`vercel-com-products-observability` · https://vercel.com/products/observability · 8 illustrations, 8 built in code

- **Language:** Restrained light-grey product UI fragments in hairline cells, with realistic data, a single semantic colour per diagram, and bottom fades into the page colour.
- **Best:** The three-panel logs strip (s04-s05): real mono log rows with a red error row, a latency list and an export popover over a ghosted table, with fades to focus.
- **Studied:** Anomaly alert card (screen s01); Function Invocations chart (screen s02); Query builder (screen s03); Logs in three panels (screens s04, s05)

## Warp · 7
`www-warp-dev` · https://www.warp.dev/ · 8 illustrations, 7 built in code

- **Language:** An engineering-paper figure system: every visual sits in a captioned frame ("[ fig. N · title ]" in 11px Azeret Semi Mono) with a hairline lavender outer border and a white inner well, square corners, no shadows, one electric blue (#2a1eff) on near-white, all data in mono.
- **Best:** The hero "fig. 1 the factory" grid. It is a 224-button text-glyph grid where about 17 cells flip to blue every quarter second, so it shows parallel agents working with almost no markup.
- **Studied:** Hero factory grid (screen s00); Open at every layer (screen s07); Quality loop charts (screen s04); Control plane (screen s08)

## Weavy · 7
`www-weavy-ai` · https://www.weavy.ai/ · 6 illustrations, 2 built in code

- **Language:** Real product shown as soft pastel AI photos in rounded, shadowless cards joined by hairline wires, flat pill chips and acid-yellow (#F7FF9E) headers, on a faint blueprint grid.
- **Best:** The "From Workflow to Tool" toggle, where one yellow pill with a black knob reflows scattered graph thumbnails into a Prompt / Run / Output app, because the interaction itself carries the product idea.
- **Studied:** Hero node canvas (screen s01); Control the Outcome editor panel (screen s11); From Workflow to Tool (screen s16); Floating tool chips (screen s09)

## Zed · 7
`zed-dev` · https://zed.dev/ · 4 illustrations, 2 built in code

- **Language:** A real, live-coded product window drawn at true size in the app's own light theme, on warm noisy paper with hairline cells, with 1px rings, small inset shadows, masked text fades and bevelled keys instead of glows.
- **Best:** The Delta agent window: a full live-HTML three-pane app (threads, agent chat, red/green diff) with real Rust code and a real conversation, framed by a 1px ring plus a soft 20px drop shadow on grain paper.
- **Studied:** Delta agent window (screen s00); Delta and Zed product cards (screen s00); Cookie card with offset shadow (screen s00); Feature tiles with dark editor shots (video only)

## Better Stack · 6
`betterstack-com` · https://betterstack.com/ · 4 illustrations, 1 built in code

- **Language:** Dark navy world with one indigo accent. Every product shot is a faded, cropped or tilted dark UI picture inside an identical 16px hairline carousel card. Most pictures are baked JPGs, not code.
- **Best:** The pricing comparison panel (s01), the one live HTML/CSS illustration. A full-width grey bar against a 13px indigo dot ($56,774 vs $687) shows the claim by shape, and a small footnote makes it believable.
- **Studied:** Pricing comparison panel (screen s01); Hero product carousel (screen s00); Feature carousel card shell (screens s02 to s12); Isometric service map and 3D logo tile (screens s03, s09)

## Cloudflare · 6
`www-cloudflare-com` · https://www.cloudflare.com/ · 7 illustrations, 6 built in code

- **Language:** One orange (#FF5E1F) used as solid slab, 10%/30% tint and hairline outline on near-white, in a blueprint frame of dashed borders, corner square handles and dot grids, with real strings (IDs, token counts, timestamps) inside.
- **Best:** The agents terminal (s07): two white 10px-radius cards with orange-tinted halo shadows, mono agent pills and token counts, a blinking caret and Enter key, cropped off the right edge so it feels like a bigger real interface.
- **Studied:** Hero sunrise field (screen s00); Dot-matrix globe "Region: Earth" (screen s01); Infra chaos vs shipping split (screen s04); Pricing panel with traffic diagram (screen s05)

## Customer.io · 6
`customer-io` · https://customer.io/ · 8 illustrations, 4 built in code

- **Language:** Real dense product UI on a photo, plus flat single-weight teal/mint line art and blue/cream geometry, hairline-divided cells, grain and dither texture, no shadows or glass.
- **Best:** The older workflow builder (coloured-edge node cards, True/False branch pills, user counters, dotted canvas) drawn fully in code. On the live page, the hero product window on a room photo is strongest, but it is a raster image.
- **Studied:** Hero product window (screen s01); AI Agent chat on grain (screens s04, s05); Integrations logo grid (screen s07); Security and support geometry (screens s07, s08)

## Lemon Squeezy · 6
`www-lemonsqueezy-com` · https://www.lemonsqueezy.com/ · 7 illustrations, 0 built in code

- **Language:** Flat saturated colour blocks in 50/50 splits, one crisp white (or near-black) product UI per block, cropped hard off the edge, with real device renders and soft baked shadows. All raster JPG/PNG.
- **Best:** The hero tilted iPad dashboard on flat violet: a real bezel render with perspective, a baked ground shadow and believable numbers, cropped by the viewport edge.
- **Studied:** Hero tilted iPad dashboard (screen s00); Payments flow cards on pink (screen s02-s03); Checkout and storefront collage on hot-pink (screen s04-s05); Webhooks panel and live delivery chart (screen s15)

## Notion Calendar · 6
`www-notion-com-product-calendar` · https://www.notion.com/product/calendar · 9 illustrations, 1 built in code

- **Language:** Flat warm-grey (#F6F5F4) cards holding real-looking raster app screenshots with a barely-visible four-layer shadow, cropped off the card edge, plus small tinted line-art tokens and black ink portraits for personality.
- **Best:** The context-menu day view (s07): a dense, believable calendar window with square bottom corners bleeding off the grey card and one dark menu as the single high-contrast focus.
- **Studied:** Hero laptop and phone with floating tokens (screen s00); Menu-bar dropdown scene (screen s02); Context-menu day view (screen s07); Language portraits with bubbles (screen s04, s03)

## Plaid · 6
`plaid-com` · https://plaid.com/ · 6 illustrations, 2 built in code

- **Language:** Pastel lavender-cyan gradient tiles with fine wave-line mesh texture, small believable white UI cards and phone sheets cropped off the bottom edge, soft long grey shadow stacks, mostly raster PNG layers with a few code-built parts.
- **Best:** The LendScore dial: a pearl disc with a gradient arc, a segmented translucent bezel and a large high-contrast serif 1863 gives a single clear focal point.
- **Studied:** Solutions bento with UI fragments (screen s02); LendScore dial (screen s02); Notification and photo stack on line waves (screen s05); Phone UIs cropped off colour tiles (scout crops; screen s03)

## Stripe Payments · 6
`stripe-com-payments` · https://stripe.com/payments · 6 illustrations, 5 built in code

- **Language:** Flat white 8px cards with real SaaS UI (named brand, prices, logos) in the page's own type, floated over a pale blue-grey field with one sheared violet-blue-cyan swoosh as the only colour moment.
- **Best:** The hero Quantum checkout window: a real, looping plan-and-price demo overlapping the sheared gradient swoosh, lifted only by a two-layer blue-tinted shadow.
- **Studied:** Hero checkout window "Quantum" (screen s00); Gradient swoosh bands (screens s01, s19); Product feature cards with embedded UI (screen s03); Payments Intelligence charts and flows (screens s11, s12, s13)

## Superhuman · 6
`superhuman-com` · https://superhuman.com/ · 6 illustrations, 1 built in code

- **Language:** A UI cropped at the edge of a flat brand-colour tile (plum, teal, purple, stone) with real copy; only the hero is live glass over a portrait video, and the bento visuals are exported PNGs.
- **Best:** The hero glass cards: live HTML with blur(12px) and a 210deg white sheen over a violet veil, flanking the woman's face and fading in one after another.
- **Studied:** Hero glass cards over a portrait (screen s00); Go bento "Context-aware chat" and "Go app" (screen s03); Inline suggestion on a document (screen s02); Mail bento (Auto Drafts and Split Inbox) (screens s05, s06)

## Trigger.dev · 6
`trigger-dev` · https://trigger.dev/ · 13 illustrations, 9 built in code

- **Language:** Flat near-black #121317 with hairline grid cells; mono-type diagrams and charts, one accent colour per idea, diagonal hatching for time and work, faded partial borders.
- **Best:** The priced timeline bar with the "Run waiting 01:41:21" tooltip: a hatched blue $0.06 bar next to a free $0.00 line makes the pricing idea readable at a glance.
- **Studied:** Agent pattern diagrams (screen s04); Priced timeline and wait tooltip (screen s05); Executing-runs hatched step chart (screen s06); Realtime progress window (screen s07)

## Vercel · 6
`vercel-com` · https://vercel.com/ · 7 illustrations, 4 built in code

- **Language:** Flat #fafafa field, hairline-ringed white cards, one blue accent, real customer UI shown at full fidelity and dissolved into the page with a bottom fade.
- **Best:** The Agents chat bubble card (s05): real sentences with numbers, staircase offsets, and a ring + soft drop + page-colour outer ring shadow stack on every bubble.
- **Studied:** Notion AI chat window (screen s01); Mintlify docs window with ghost isometric art (screen s04); Zapier site window (screen s02 and s03); Agents chat bubble card (screen s05)

## Windsurf · 6
`windsurf-com` · https://windsurf.com/ · 6 illustrations, 6 built in code

- **Language:** Real HTML app windows (white, 10-12px radius, 8% black border, traffic lights) floating on soft blurred photo tiles, cropped off the bottom or right, with dense believable content and tiny shadow stacks.
- **Best:** The team-of-agents window with its floating PR popover (s02/s03): real task names, coloured states and diff counts, and one overlapping card with a soft negative-spread shadow carry the whole multi-agent idea.
- **Studied:** Hero sessions board (screen s00); Agent picker composer (screen s02); Team of agents with popover (screens s02, s03); Cloud dev environment (screen s03)

## xAI · 6
`x-ai` · https://x.ai/ · 8 illustrations, 8 built in code

- **Language:** Quiet warm-grey bento of believable mini-product vignettes: white objects with feather shadows on off-white cards, grey ramp plus one green accent, monospace for technical labels, realistic microcopy. Note: x.ai capture was a Cloudflare block page; analysis is from the Mobbin image only.
- **Best:** The Knowledge base drop zone: a tilted, shadowed PDF chip breaking out of a dashed frame over a 72% progress bar freezes a moment of motion in a flat card.
- **Studied:** Listen back waveform player (screen: Mobbin image, row 2 right); Connect your tools node graph (screen: Mobbin image, row 3 left); Custom voices cards (screen: Mobbin image, row 2 left); Write the playbook editor window (screen: Mobbin image, row 1 left)

## Arc · 5
`arc-net` · https://arc.net/ · 3 illustrations, 1 built in code

- **Language:** Real macOS browser UI drawn small on a flat white page: 0.5px hairlines, soft inset shadows, one big drop shadow, system font, real favicons and titles, pastel-tinted tab folders, edges dissolved with masks.
- **Best:** The Dia window with its live sidebar (s05): an HTML/CSS browser with glass background, recessed favourite tiles, a raised active tab, lilac and amber folders, a "Profiles" pill with a connector line, and a mask that fades it into the download bar.
- **Studied:** Dia window with live sidebar (screen s05); Signature wall (screen s03); Hero logo lockup (screen s00)

## Things · 5
`culturedcode-com-things` · https://culturedcode.com/things/ · 5 illustrations, 2 built in code

- **Language:** Raster and video product shots of real Apple-style UI on a pale cool-grey and white page, with soft low-opacity shadows, 18px grey cards and no gradients or glow.
- **Best:** The four-device collage (Mac, iPhone, iPad, Watch with dense, believable Things UI) because the real data and authentic Apple bezels make it instantly convincing, though it is a single PNG.
- **Studied:** Four-device collage (screen s02, s03); Tilted perspective panorama (screen s00, s01); Apple Design Award graphic (screen s06); Review grid (screen s05)

## Amie · not scored
`amie-so` · https://amie.so/ · ? illustrations, ? built in code

- **Studied:** Hero app window (screen s00); Meeting note on a sky wallpaper (screen s04); Integration graph (screen s12); AI chat on a macOS wallpaper (screen s10)

## Linear Agents · not scored
`linear-app-agents` · https://linear.app/agents · ? illustrations, ? built in code

- **Studied:** Three agent cards (screen s04); @mention popover and Properties cascade (screen s02); Hero chat-window carousel (screen s00); Agent activity panels (screen s03)
