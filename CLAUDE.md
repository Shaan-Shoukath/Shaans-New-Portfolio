# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. The site runs at https://www.shaans.works (the www host is canonical, and the apex redirects to it).

## Commands

```bash
npm run dev          # Start development server
npm run dev:clean    # Clean .next cache then start dev server
npm run build        # Production build
npm run start        # Run production server
npm run lint         # ESLint validation (only automated quality check — no test suite; ignores .next-prod)
npm run clean        # Remove .next build directory
```

`NEXT_DIST_DIR=.next-prod npm run build` writes to a separate folder, so a production build can run beside `next dev`. The `/admin` prerender needs the Supabase env vars, even placeholder values.

## Environment Setup

Copy `.env.example` to `.env.local`:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase project. Without them the public site falls back to `src/content/site.ts`.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — admin account.
- Optional analytics: `NEXT_PUBLIC_CLARITY_ID`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID`, `_MEASUREMENT_ID`.
- Optional search console: `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`.
- Optional `GITHUB_TOKEN`: a fine-grained token with public read-only access, used for the "On GitHub" block and the stars/forks on project cards. Without it both are hidden.
- Optional `GUESTBOOK_SALT`: salt for hashing guestbook and game-score IPs.
- Leaderboard (server-only): `GAME_TOKEN_SECRET` (any long random string) and `SUPABASE_SERVICE_ROLE_KEY`. Without them the games play offline.

## Architecture

### Routes
- `src/app/(main)/`: public pages. `page.tsx` (home), `about` (long-form + FAQ JSON-LD), `projects`, `skills`, `contact`, `blog`, `blog/[slug]`, `resume`, `simple`. The layout adds `SiteHeader`, `IntroLoader`, `Cursor`, `MotionRuntime`, `Analytics`, wraps everything in `.bench` and loads the `bench/*.css` files (public-only styles).
- `src/app/admin/`: Supabase CMS for exactly what the site reads: Domains, Experience, Projects, Blogs and the Guestbook queue. It is protected by `src/middleware.ts`, `useAdminGuard` and RLS.
  - Every save, publish toggle and delete calls `refreshSite()` (`admin/actions.ts`, a server action that checks the Supabase session). It revalidates every page plus the feed, sitemap and llms routes, so edits go live at once instead of after the hourly ISR.
  - The old About and Hero Images screens were removed: nothing on the revamped site read them. The intro lives in `site.ts`.
  - Blog editor: Markdown with Write/Preview. The preview uses the same `PostBody` as the live page. There's a cover upload, and images can be inserted with the button, pasted or dropped; they go to Storage `portfolio/blog/`. `![alt](url "Caption")` adds a caption. A post's date is set when it is first published.
- `/simple`: hidden "career story" (linked from no nav, only the sitemap and both llms files). It's a one-column, fuadsan.in-style page: CSS banner ("The story so far"), intro, then chapters `#story-now`, `-before`, `-built`, `-community`, `-domains`, `-contact`. Everything comes from `getPortfolioContent` and `site.ts`. JSON-LD is a breadcrumb plus a ProfilePage pointing at `#person`. `/about` stays the fact sheet + FAQ.
- `src/app/llms.txt`, `src/app/llms-full.txt`: route handlers built by `src/lib/llms.ts`. They include the GitHub line, the most active repos and the post list.
- `src/app/feed.xml`: RSS 2.0 of published posts. Every page links it through `alternates.types` in `createPageMetadata`.
- Blog: `/blog` and `/blog/[slug]` are server-rendered from `getPublishedBlogs` / `getBlog` in `content.ts` (cookie-less, ISR 1h). `/blog` has `Blog` JSON-LD and each post has `BlogPosting`. Post Markdown renders through `src/components/blog/PostBody.tsx`: react-markdown + GFM with no raw HTML, sugar-high code highlighting (tokens themed in `post-body.css`), and lazy images with captions.
- `/projects/[slug]`: one case page per project and per product shipped at the current jobs (Lascade, LNO), built from `src/lib/projects.ts`. `buildProjectEntries` merges CMS/site projects with `workProducts`; the slug is `slugify(title)` (CMS rows have UUIDs). Each page opens with a one-sentence direct answer ("X is …"), then the full summary. The answer and a descriptive `<title>` headline come from `projectCopy` in `site.ts` (keyed by slug; keep the headline ≤48 chars and the answer ≤160, facts only from the description); a project added in the admin falls back to its first sentence. Each page also has every real link labelled by destination (`linkFor`: Google Play, GitHub source, Releases download, live host), key facts, an FAQ built only from those facts (`projectFaq`), and `projectJsonLd` (WebPage + SoftwareSourceCode / WebApplication / MobileApplication + FAQPage + BreadcrumbList, author = `#person`). `dynamicParams` lets a new admin project get its page on first visit. Gallery cards, repo rows, the ⌘K palette, the sitemap, both llms files and the home ItemList all link these pages.
- `robots.ts` (allows AI crawlers, blocks `/admin`), `sitemap.ts`, `opengraph-image.tsx` / `twitter-image.tsx` (generated share card), `not-found.tsx` (noindex, own title, Mini Shaan meme).
- Every public page has exactly one `<h1>`. `SectionHead` takes `level` (h1 on `/projects` and `/contact`, h2 on home).

### Content and data
- **`src/content/site.ts` is canonical content.** It holds `profile` (intro, brief, current roles), `fallbackExperiences`, `fallbackProjects` (featured = the repos pinned on GitHub), `fallbackDomains`, `socialLinks`, and `workProducts` (products per company, keyed by experience company name and shown on roles and in "Shipped at work").
- **`src/lib/content.ts`** (`getPortfolioContent`) reads Supabase on the server with a cookie-less client, so pages stay static. Each table falls back to `site.ts` independently when Supabase is unreachable or empty. It splits experiences into `work` (professional/freelance) and `community` (social/education). Current roles are sorted by `order_index`, past ones by date.
- Pages using it export `revalidate = 3600` (ISR). Every word is in the HTML, with no client-side fetching on public pages.
- Experience `type: "social"` is labelled "Community" in the admin. `location` is a free-text column (migration 008).
- `supabase/migrations/008_portfolio_revamp.sql` is generated from `site.ts`. It is non-destructive: old rows are unpublished, never deleted, and it is safe to re-run. Regenerate it whenever `site.ts` changes and should be pushed to the DB.
- Migrations are tracked by the Supabase CLI. The project is linked as `qmvqdmannocfkohbhtku` ("Portfolio"). 001–008 were marked applied with `migration repair` on 2026-11-26, because they ran before tracking existed. For DB changes, add a new numbered migration (e.g. `009_oxpel_end_date.sql`), then run `supabase db push --remote --dry-run` and `supabase db push --remote`. Don't edit an already-applied file and expect it to re-run. Keep 008 in sync with `site.ts` anyway, as the full re-seed reference.

### Design: "the bench" (revamped 2026-12-18)
The whole public site is Shaan's workbench seen from above: a graphite cutting mat (`.bench` wrapper in `(main)/layout.tsx`), things on paper taped down, stats on label-maker strips, notes in marker. One accent, safety orange. Tone: a Kochi engineer who hops domains on purpose to learn what's fun; meme-y in the small stuff (stickers, notes, empty states, game over, 404), never in place of facts.
- Styles live in `src/app/(main)/bench/`: `base.css` (tokens + primitives: `.paper` with `--tilt`, `.taped`, `.dymo`/`.dymo--orange`, `.tag`, `.hand`, `.stencil`, `.bench-head`, `.btn--primary/--ghost`, `.ml`), then `sections.css`, `hero.css`, `projects.css`, `guestbook.css`. `globals.css` keeps the admin's dark tokens and `.glass`; the admin keeps its old look.
- Themes: dark (graphite mat) and light (coir-grey mat). System setting by default; the header rocker switch writes `html[data-theme]` + localStorage `bench-theme`, applied before paint by `THEME_SCRIPT` in the root layout. Palette "Graphite & Coir" (2026-12-19, after green, cinnamon wood and softer green were rejected): dark mat `#2b2a27` with lamplit paper `#e8e1d2`, light mat `#dcd7ca` with paper `#fcfaf5`, grid lines at 7%/14%, coir tape, navy label-maker tape (`--dymo` `#2a3b5c` dark / `#1f2c44` light, also the handheld body), orange `#f2783a`. The handheld screen and the game are a fixed navy dusk (`#101827`, `#1a2740`, `#243656`, `#31425f`) with the orange sun. Body text on the mat stays 7-10:1, secondary >=4.5:1. Use only mat tokens (`--mat`, `--mat-ink`, `--mat-ink-2`, `--mat-line*`, `--mat-mark`) for anything on the mat; orange is never text on the light mat.
- Fonts (root layout, next/font): Big Shoulders Stencil (`--font-display`, big headings only: it breaks up at small sizes), Bricolage Grotesque with opsz + width axes (`--font-sans`, body and the header name; chosen 2026-12-19 over Archivo and Schibsted Grotesk), Martian Mono with the width axis (`--font-mono-ui`, label strips and nav), Gochi Hand (`--font-hand`, upright felt-tip marker, one weight: never bold it, never body copy). Malayalam: Baloo Chettan 2 (`--font-ml`) and Chilanka (`--font-ml-hand`), Malayalam subset only, so they load only where Malayalam letters appear; they sit in every font stack as fallbacks.
- Malayalam: always `lang="ml"` plus an English gloss (`Ml` helper in `SectionHead.tsx`); buttons and labels stay English. Use only checked words/phrases (adipoli, poli, kidu, machaane, enthaa mone, set aanu, shariyaakkaam, pani kitti, oru chaaya kudichaalo?, chaaya, oppu, nandi, padikkaan rasamaanu, ithokke enthu, current vannu/poyi); added 2026-12-19 at the owner's request and still to be confirmed by him: polichu, kili poyi, scene illa, ithu pore aliya?, oru rakshayumilla. Have a native speaker check anything new. Fun lines elsewhere may reference that he distro-hops Linux (owner said so).
- Mini Shaan (`public/mini-shaan/sheet-v1.webp`, 8×9 cells of 144×156, CSS `steps()` in `sections.css`) is the owner's personal mark: loader, 404 meme, hero handheld, game and guestbook. Ask before adding him elsewhere.

### Home page sections (`src/components/sections/`)
Order: `Hero` → `Statement` → `DomainsStory` → `WorkCases` → `CommunityLog` → `Projects` → `Repos` → `Press` → `Writing` (only when a post is published) → `Guestbook` → `Contact`.
- `Hero`: h1 `.hero__name` (name on two tape strips, `data-split="hero"`), `.hero__desc` = `profile.brief`, the one-line intro (LCP element, never opacity 0), a marker note about hopping domains, and `Handheld` (CSS/SVG console with a static attract screen, a live 3D flyby once the page is idle, and the Play button).
- `Statement`: intro on a ruled index card, "Currently" roles on label strips.
- `DomainsStory`: server component, no pin: "I hop domains on purpose", one labelled drawer per domain (`DomainCabinet`, also used by `/skills` via `Domains`). Each drawer carries a Malayalam sticker from `domainMemes` in `site.ts` (keyed by lowercase domain title, so CMS domains with the same title match). Drawers don't list projects; the project cards carry the domain tags instead.
- `WorkCases` / `CommunityLog` → `RoleRows` (`RoleBlocks.tsx`) inside `Ledger` (label column on the mat beside a taped sheet; `sheet="notebook"` or `"parts"`). One native `<details>` row per role; current jobs start open. `id="role-<id>"`; a `/#role-…` link unfolds it. `MotionRuntime` refreshes ScrollTrigger after any toggle.
- `Projects` (async server component): each project is a taped print + luggage tag + a proof strip (`ProofLine`). ≥1024px: pinned horizontal gallery (`[data-gallery]` / `.gallery__track`, pinned in `MotionRuntime`); below that a native swipe row (scroll-snap). The first two screenshots load eagerly. Decorative stickers go by card position.
- Domain tags on each card (label strips above the text) come from `projectDomains` in `site.ts`, keyed by project slug; a project added in the admin has none until it's added there.
- Proof strips: live GitHub stars/forks from `getRepoCounts` (`src/lib/github.ts`, one aliased GraphQL query, 24h cache, needs `GITHUB_TOKEN`) plus usage numbers from `stats` in `projectMeta` / `productStats` in `site.ts` (`{label, value, asOf, source?}`). **Only real, owner-confirmed numbers**; they are empty until he supplies them. Zero counts are omitted.
- `Repos` + `RepoIndex`: parts list with label-strip filter chips. GitHub rules (unchanged): only public non-fork repos he committed to, owned by `github.user` or `github.orgs`; featured need ≥10 commits, rank by stars ≥5 then commits, max two per account.
- `Press` (`press.css`): TinkerHub's two Meet the Maker videos as taped prints (lite YouTube embed, `components/press/VideoEmbed`, nothing loads until Play) and the Maker of the Month cutting. Data in `src/content/press.ts` (verified facts only, blurbs paraphrased, never quoted). `/press` renders it as the page (h1). Its VideoObject/Article nodes live in the home graph, so keep the section on the home page.
- `Writing`: notebook rows; home shows 3, `/blog` shows all.
- `Guestbook`: see below. `Contact`: a parcel label (email, LinkedIn, socials) with the chai sticker.

### Game: "Explore Kochi" (3D, `src/components/game3d/`) with the 2D "Drone run" as fallback (`src/components/game/`)
- `Handheld` (server) draws the console with a static SVG attract screen. `LiveScreen` (client) swaps in a live 3D flyby (`game3d/attract.ts`: the drone follows a closed CatmullRom loop past the nets, the lighthouse and Marine Drive, chase camera) only after `load` + `requestIdleCallback`, only when `canRun3DOnce()` (`support.ts`: WebGL2, no Save-Data, deviceMemory >= 4) and never with reduced motion. It crossfades in after its first frame, renders at DPR 1.25 and ~30 fps, and stops drawing off-screen (IntersectionObserver) or when the tab is hidden.
- `GameLauncher` (client) owns Play and the modal `<dialog>`: 3D `DroneSim` when `canRun3DOnce()`, else the 2D `DroneRun`; both via `next/dynamic` (prefetched on pointerenter/focus). The 3D menu has "Play the 2D arcade instead". Opening dispatches `game:open` (Lenis stops, `html.game-open` restores the system cursor), closing `game:close`. Escape, focus and the phone full-screen layout come from the native dialog + `hero.css`.
- One WebGL context at a time: on `game:open` `LiveScreen` saves its camera pose (`game3d/handoff.ts`, three-free) and disposes its renderer; the sim reads the pose once and swoops from it into its own camera (1.8 s, skipped with reduced motion; the menu card fades in after it, `.sim[data-swoop]`). On `game:close` the flyby is recreated after idle.
- three.js (^0.187) is only in the lazy chunks (attract, DroneSim); `bench/game3d.css` is imported by `DroneSim`, so it ships with that chunk. Check with a production build that `/` lists no three chunk.
- 3D sim: `world.ts` (the map as numbers, no three; `SPOTS`), `physics.ts` (fixed 1/120 s step, battery, RTH, geofence, 120 m ceiling), `scene.ts` (low-poly golden-hour Kochi; orange `0xf47a3c`, paper `0xe8e1d2`), `sim.ts` (renderer, DPR cap 2 / 1.5 on touch, pauses when hidden, disposes everything + `forceContextLoss` on close), `input.ts` (keys, gamepad, touch sticks), `DroneSim.tsx` (cards + HUD in bench tokens). Sounds: `game/sfx.ts` (Web Audio, no files), switch in `game/store.ts` (localStorage `kochi-drone-sound`).
- Modes: **Explore Kochi** (headline, open world, no timer, no score): 8 spots from `SPOTS` (nets, Vypin lighthouse, ferry, harbour island, Marine Drive walkway arch, towers, metro train, station roof; notes only from what the map says). Flying within range pops a "Found: … · n/8" strip; progress in localStorage `kochi-sim-spots`; the HUD arrow points at the nearest unfound spot (the nearest pad when the battery is low). Any landed pad charges (the island's is fast), so you can roam forever. **Endless run** (`game3d/endless.ts`, three-free): rings forever on a seeded chain (40-75 m apart, turns and climbs grow with the ring count, always 9 m over whatever is below, bent back inside 240 m of the centre); the seed comes from the run token (a local random seed offline). Ring = 10 x multiplier, multiplier = 1 + streak/5 (max x5); each ring has a time window (pace asked rises 8 -> 16 m/s); missing it resets the streak. Extra battery drain 0.3 -> 0.8 %/s, every 5th ring is teal and gives +25 %, pads don't charge, no auto-RTH, one airframe: a crash or a flat battery ends it. Best in `kochi-sim-endless-best`. **Parcel mission**: four deliveries through rings, three airframes, score; best in `kochi-sim-best`.
- 2D `engine.ts`: fixed 1/120 s step, DPR capped at 2, pauses when hidden. Hold Space/↑/W or press the canvas to climb. Best score in localStorage `kochi-drone-best`; "New best" only when an earlier best is beaten.

### Leaderboard (`src/lib/scores.ts`, `src/app/api/game/*`, migration 012)
- Three boards in one table `game_scores`: `endless` (main), `mission`, `arcade`. Explore Kochi has none. Without `GAME_TOKEN_SECRET` + `SUPABASE_SERVICE_ROLE_KEY` (+ the Supabase URL/anon key for reads) everything works offline: local bests, "Leaderboard offline" on the board, no name step.
- `POST /api/game/run {mode}` returns a stateless HMAC token `runId.seed.iat.mode.hmac` (GAME_TOKEN_SECRET) and the run's seed. `POST /api/game/score` is the only writer (service role key, server-only): name rules + blocklist, token signature, one score per run (unique `run_id`), token age >= duration (2 s slack, 1 h max), per-mode plausibility caps (`plausibleRun`; endless: rings <= 0.75 t + 1 since rings are >= 40 m apart at <= 30 m/s, score <= 50 x (rings + 1), about 37.5 points/s), 10 per 10 min per IP hash in memory, 50 a day per IP hash in the DB trigger. `GET /api/game/scores?mode=` gives the top 10 today (IST) and all-time, cached under tag `scores`, 503 when offline.
- Names (`leaderboard-client.ts`): trimmed, whitespace collapsed, 2-16 of letters/digits/space/`.`/`_`/`-` (also a DB CHECK); `BLOCKED_WORDS` substring-matched on the lowercased name with non-alphanumerics stripped, checked in the route (not in the DB). Last name in localStorage `kochi-drone-name` ("As <name>" one tap), own run refs (first 8 chars of the run id, public column `run_ref`) in `kochi-drone-runs` to mark "you". Skip always allowed.
- UI: `NameEntry` after any finished run with a token and a score; `Leaderboard` (Endless/Mission/Arcade x All time/Today, top 10) on the 3D game-over card, behind "Show the leaderboard" on the 3D menu, and on the 2D game over. Styles in `bench/scores.css`, imported by `Leaderboard.tsx` (game chunks only).
- Anon reads only live rows and only `name, score, day, run_ref, mode, status, created_at` (RLS + column grants). `/admin/scores` lists every row per board; hide/show/delete call `refreshScores()` (revalidates `scores`) and `refreshSite()`.
- Migration `012_game_scores.sql` is idempotent and independent of 011. Not pushed yet: show the owner, then `supabase db push --remote`.

### Guestbook (`src/components/guestbook/`, `src/app/api/guestbook/route.ts`, migration 011)
- Visitors draw (320×200 board, 4 marker colours, 3 widths) and/or write a note, plus a name. `POST /api/guestbook`: zod, honeypot `website`, 3 per IP per 10 min (in-memory, resets on cold start), IP stored only as a salted hash (`GUESTBOOK_SALT`).
- Table `guestbook`: RLS + column grants; anon can insert only pending rows and read only approved rows (never `ip_hash`); trigger `guestbook_before_insert` forces pending and caps the queue at 300. Doodles are stroke JSON, drawn as inline SVG.
- The wall is server-rendered (`getGuestbookWall` in `src/lib/guestbook.ts`, cookie-less, ISR). The visitor's own pending marks live in localStorage `bench-guestbook-mine`.
- `/admin/guestbook`: approve / hide / delete; changes call `refreshSite()`.

### SEO / GEO
- `src/lib/seo.ts`: `siteConfig` (www canonical), `createPageMetadata`, `breadcrumbJsonLd`, `personJsonLd` (worksFor Lascade + LNO, memberOf TinkerHub + Maker Faire Kochi, alumniOf CUSAT), `websiteJsonLd`, and `homeJsonLd` (ProfilePage + roles + ItemList of projects and shipped products).
- `/llms.txt` and `/llms-full.txt` are generated from the same content, including press, the "Fake Shaan" nickname (OG Shan is a different person) and both Instagram accounts.
- FAQ: `src/content/faq.ts` is shared; `/about` shows its own questions plus the shared ones and carries the only FAQPage (the home graph passes `[]`, since the home page shows no FAQ). `robots.ts` blocks `/admin`, `/api/`, `/_directions`, `/direction`.
- `metadataBase` is set and the share images are file-based. Icons are file-based (`icon.png`, `apple-icon.png`, `favicon.ico` from the New DP portrait).

### Analytics
`src/components/analytics/Analytics.tsx`: Microsoft Clarity (`next/script` lazyOnload) and Firebase Analytics, dynamically imported after load and idle. Firebase logs `outbound_click` (it uses `data-track` labels). Both are no-ops without their env vars.

### Motion and layout
- `MotionRuntime` (`src/components/motion/`): Lenis on `gsap.ticker` synced to ScrollTrigger; SplitText for `[data-split]`, batched `[data-reveal]` entrances, the hero timeline (held until the loader's `INTRO_DONE`), the projects pin, scramble on section labels. Stops Lenis on `game:open` and the palette. Everything in `gsap.context`; reduced motion skips it all. Content is visible by default; only the hero title is pre-hidden (`html.js-motion`) with a CSS failsafe.
- `Cursor`: one orange dot with a dark rim (reads on mat and paper), a ring over interactive elements and a label strip over `[data-cursor-label]`. Fine pointers only; hidden while the game or palette is open.
- `SiteHeader`: DP sticker (`public/brand/dp.png`, a copy of `src/app/icon.png`) + "**Shaan** Shoukath" in Bricolage Grotesque (surname hidden under 380px) with a live Kochi clock under it (`KochiTime`, client-only, Asia/Kolkata); the rail is always solid so the grid never runs behind the name. Numbered section links (Domains → Press, About) sit in a recessed tray; an orange marker slides under the section on screen (`--ink-x`/`--ink-w` set from the active link). Then search, theme switch, "Let's talk". Between 901 and 1100px the numbers drop and the links tighten so it fits. Reading progress is the CSS-only `.scroll-progress` strip at the top edge. Hides on scroll down. Background on `.site-header::before` (backdrop-filter on the header itself breaks the fixed phone menu). Phone menu (≤900px): big stencil links with their numbers, staggering in, plus Blog/Resume/Contact and GitHub/LinkedIn/Instagram strips; closed nav is `inert`; open makes siblings `inert`, wraps Tab, Escape closes.
- `IntroLoader`: first visit per session; Mini Shaan runs along a tape measure. `INTRO_SKIP_SCRIPT` marks repeat visits before paint.
- `CommandPalette`: ⌘K / Ctrl+K / `/` or the header button (`palette:open`). Native modal `<dialog>` with ARIA combobox; items from `getSearchIndex()` built on the server.

### Styling, performance, mobile
- Caching: immutable headers for `/mini-shaan/*` (bump the filename when the art changes). `next/image` only optimizes Supabase Storage URLs; add any other host to `remotePatterns` first.
- The hero name and intro slide in but never start at opacity 0 (the intro is the LCP element). The games load on Play only (the hero's 3D flyby after load + idle), so the first load stays small; nothing on the home page fetches content on the client.
- Mobile layer is at the end of `bench/sections.css` (and per file): `main { overflow-x: clip }`, `viewportFit: cover` with safe-area padding, 44px targets and no tap flash on `(pointer: coarse)`. `ScrollTrigger.config({ ignoreMobileResize: true })`.
- Project screenshots and credits resolve through `projectExtras(p)` (`site.ts`): id first, then title (CMS rows have UUIDs).
- Check widths 320, 360, 375, 390, 430, landscape 844×390, and 768/1000/1280, in both themes, before shipping layout changes.

### Conventions
- Path alias `@/*` → `src/*`. shadcn/Base UI primitives live in `src/components/ui/`.
- Admin array fields (`tools`, `tags`) are edited as comma-separated strings.
- `<html>` and `<body>` carry `suppressHydrationWarning` (browser extensions inject attributes).
