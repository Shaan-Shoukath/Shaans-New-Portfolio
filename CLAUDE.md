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
- Optional `GUESTBOOK_SALT`: salt for hashing guestbook IPs.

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
The whole public site is Shaan's workbench seen from above: a green cutting mat (`.bench` wrapper in `(main)/layout.tsx`), things on paper taped down, stats on label-maker strips, notes in marker. One accent, safety orange. Tone: a Kochi engineer who hops domains on purpose to learn what's fun; meme-y in the small stuff (stickers, notes, empty states, game over, 404), never in place of facts.
- Styles live in `src/app/(main)/bench/`: `base.css` (tokens + primitives: `.paper` with `--tilt`, `.taped`, `.dymo`/`.dymo--orange`, `.tag`, `.hand`, `.stencil`, `.bench-head`, `.btn--primary/--ghost`, `.ml`), then `sections.css`, `hero.css`, `projects.css`, `guestbook.css`. `globals.css` keeps the admin's dark tokens and `.glass`; the admin keeps its old look.
- Themes: dark (green mat) and light (pale mat). System setting by default; the header rocker switch writes `html[data-theme]` + localStorage `bench-theme`, applied before paint by `THEME_SCRIPT` in the root layout. Paper, label tape and the whiteboard are the same in both. Use only mat tokens (`--mat`, `--mat-ink`, `--mat-ink-2`, `--mat-line*`, `--mat-mark`) for anything on the mat; orange is never text on the light mat.
- Fonts (root layout, next/font): Big Shoulders Stencil (`--font-display`), Atkinson Hyperlegible Next (`--font-sans`), Martian Mono with the width axis (`--font-mono-ui`, label strips), Gochi Hand (`--font-hand`, never body copy). Malayalam: Baloo Chettan 2 (`--font-ml`) and Chilanka (`--font-ml-hand`), Malayalam subset only, so they load only where Malayalam letters appear; they sit in every font stack as fallbacks.
- Malayalam: always `lang="ml"` plus an English gloss (`Ml` helper in `SectionHead.tsx`); buttons and labels stay English. Use only checked words/phrases (adipoli, poli, kidu, machaane, enthaa mone, set aanu, shariyaakkaam, pani kitti, oru chaaya kudichaalo?, chaaya, oppu, nandi, padikkaan rasamaanu, ithokke enthu); have a native speaker check anything new.
- Mini Shaan (`public/mini-shaan/sheet-v1.webp`, 8×9 cells of 144×156, CSS `steps()` in `sections.css`) is the owner's personal mark: loader, 404 meme, hero handheld, game and guestbook. Ask before adding him elsewhere.

### Home page sections (`src/components/sections/`)
Order: `Hero` → `Statement` → `DomainsStory` → `WorkCases` → `CommunityLog` → `Projects` → `Repos` → `Writing` (only when a post is published) → `Guestbook` → `Contact`.
- `Hero`: h1 `.hero__name` (name on two tape strips, `data-split="hero"`), `.hero__desc` = `profile.brief`, the one-line intro (LCP element, never opacity 0), a marker note about hopping domains, and `Handheld` (CSS/SVG console with a static attract screen and the Play button).
- `Statement`: intro on a ruled index card, "Currently" roles on label strips.
- `DomainsStory`: server component, no pin: "I hop domains on purpose", one labelled drawer per domain (`DomainCabinet`, also used by `/skills` via `Domains`).
- `WorkCases` / `CommunityLog` → `RoleRows` (`RoleBlocks.tsx`) inside `Ledger` (label column on the mat beside a taped sheet; `sheet="notebook"` or `"parts"`). One native `<details>` row per role; current jobs start open. `id="role-<id>"`; a `/#role-…` link unfolds it. `MotionRuntime` refreshes ScrollTrigger after any toggle.
- `Projects` (async server component): each project is a taped print + luggage tag + a proof strip (`ProofLine`). ≥1024px: pinned horizontal gallery (`[data-gallery]` / `.gallery__track`, pinned in `MotionRuntime`); below that a native swipe row (scroll-snap). The first two screenshots load eagerly. Decorative stickers go by card position.
- Proof strips: live GitHub stars/forks from `getRepoCounts` (`src/lib/github.ts`, one aliased GraphQL query, 24h cache, needs `GITHUB_TOKEN`) plus usage numbers from `stats` in `projectMeta` / `productStats` in `site.ts` (`{label, value, asOf, source?}`). **Only real, owner-confirmed numbers**; they are empty until he supplies them. Zero counts are omitted.
- `Repos` + `RepoIndex`: parts list with label-strip filter chips. GitHub rules (unchanged): only public non-fork repos he committed to, owned by `github.user` or `github.orgs`; featured need ≥10 commits, rank by stars ≥5 then commits, max two per account.
- `Writing`: notebook rows; home shows 3, `/blog` shows all.
- `Guestbook`: see below. `Contact`: a parcel label (email, LinkedIn, socials) with the chai sticker.

### Game: "Drone run over Kochi" (`src/components/game/`)
- `Handheld` (server) draws the console; `GameLauncher` (client, the only game code in the first bundle) owns the Play button and a modal `<dialog>`; `DroneRun` + `engine.ts` load through `next/dynamic` on click (prefetched on pointerenter/focus).
- Opening dispatches `game:open` (Lenis stops, `html.game-open` restores the system cursor), closing dispatches `game:close`.
- `engine.ts`: fixed 1/120 s step, DPR capped at 2, pauses when hidden. Hold Space/↑/W or press the canvas to climb. Best score in localStorage `kochi-drone-best`; "New best" only when an earlier best is beaten.

### Guestbook (`src/components/guestbook/`, `src/app/api/guestbook/route.ts`, migration 011)
- Visitors draw (320×200 board, 4 marker colours, 3 widths) and/or write a note, plus a name. `POST /api/guestbook`: zod, honeypot `website`, 3 per IP per 10 min (in-memory, resets on cold start), IP stored only as a salted hash (`GUESTBOOK_SALT`).
- Table `guestbook`: RLS + column grants; anon can insert only pending rows and read only approved rows (never `ip_hash`); trigger `guestbook_before_insert` forces pending and caps the queue at 300. Doodles are stroke JSON, drawn as inline SVG.
- The wall is server-rendered (`getGuestbookWall` in `src/lib/guestbook.ts`, cookie-less, ISR). The visitor's own pending marks live in localStorage `bench-guestbook-mine`.
- `/admin/guestbook`: approve / hide / delete; changes call `refreshSite()`.

### SEO / GEO
- `src/lib/seo.ts`: `siteConfig` (www canonical), `createPageMetadata`, `breadcrumbJsonLd`, `personJsonLd` (worksFor Lascade + LNO, memberOf TinkerHub + Maker Faire Kochi, alumniOf CUSAT), `websiteJsonLd`, and `homeJsonLd` (ProfilePage + roles + ItemList of projects and shipped products).
- `/llms.txt` and `/llms-full.txt` are generated from the same content.
- `metadataBase` is set and the share images are file-based. Icons are file-based (`icon.png`, `apple-icon.png`, `favicon.ico` from the New DP portrait).

### Analytics
`src/components/analytics/Analytics.tsx`: Microsoft Clarity (`next/script` lazyOnload) and Firebase Analytics, dynamically imported after load and idle. Firebase logs `outbound_click` (it uses `data-track` labels). Both are no-ops without their env vars.

### Motion and layout
- `MotionRuntime` (`src/components/motion/`): Lenis on `gsap.ticker` synced to ScrollTrigger; SplitText for `[data-split]`, batched `[data-reveal]` entrances, the hero timeline (held until the loader's `INTRO_DONE`), the projects pin, scramble on section labels. Stops Lenis on `game:open` and the palette. Everything in `gsap.context`; reduced motion skips it all. Content is visible by default; only the hero title is pre-hidden (`html.js-motion`) with a CSS failsafe.
- `Cursor`: one orange dot with a dark rim (reads on mat and paper), a ring over interactive elements and a label strip over `[data-cursor-label]`. Fine pointers only; hidden while the game or palette is open.
- `SiteHeader`: stencil wordmark (S/S under 380px), section links, theme switch, "Let's talk". Hides on scroll down. Background on `.site-header::before` (backdrop-filter on the header itself breaks the fixed phone menu). Phone menu (≤900px): closed nav is `inert`; open makes siblings `inert`, wraps Tab, Escape closes.
- `IntroLoader`: first visit per session; Mini Shaan runs along a tape measure. `INTRO_SKIP_SCRIPT` marks repeat visits before paint.
- `CommandPalette`: ⌘K / Ctrl+K / `/` or the header button (`palette:open`). Native modal `<dialog>` with ARIA combobox; items from `getSearchIndex()` built on the server.

### Styling, performance, mobile
- Caching: immutable headers for `/mini-shaan/*` (bump the filename when the art changes). `next/image` only optimizes Supabase Storage URLs; add any other host to `remotePatterns` first.
- The hero name and intro slide in but never start at opacity 0 (the intro is the LCP element). The game loads on Play only, so the first load stays small; nothing on the home page fetches content on the client.
- Mobile layer is at the end of `bench/sections.css` (and per file): `main { overflow-x: clip }`, `viewportFit: cover` with safe-area padding, 44px targets and no tap flash on `(pointer: coarse)`. `ScrollTrigger.config({ ignoreMobileResize: true })`.
- Project screenshots and credits resolve through `projectExtras(p)` (`site.ts`): id first, then title (CMS rows have UUIDs).
- Check widths 320, 360, 375, 390, 430, landscape 844×390, and 768/1000/1280, in both themes, before shipping layout changes.

### Conventions
- Path alias `@/*` → `src/*`. shadcn/Base UI primitives live in `src/components/ui/`.
- Admin array fields (`tools`, `tags`) are edited as comma-separated strings.
- `<html>` and `<body>` carry `suppressHydrationWarning` (browser extensions inject attributes).
