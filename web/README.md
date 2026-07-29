# Sales Insights Hub 🧭

A minimal, friendly web UI that **orchestrates multiple "sites" (web properties) for sales insights**.
Add a prospect's website, give it an **LLM Profile**, press **Run Insights**, and watch a live
pipeline produce a lead score, follow-up dates and key company details — all in your browser.

Built as the web companion to the [AI Sales Team CLI](../README.md) in this repository, but fully
standalone: everything (state, pipeline, "AI") is **simulated locally** so anyone can run it with
two commands — no accounts, no servers, no API keys.

---

## Quick start (2 commands)

You need **Node.js 18 or newer** installed ([download here](https://nodejs.org) if you don't have it).

```bash
cd web          # if you aren't already inside the web/ folder
npm install     # once — installs React, Vite and TypeScript
npm start       # starts the app and opens http://localhost:3000
```

That's it. The first time the app opens, a **30-second guided tour** walks you through everything.
To try it instantly, click **“✨ Explore with 3 sample sites”** on the welcome screen.

| Command           | What it does                                       |
| ----------------- | -------------------------------------------------- |
| `npm start`       | Dev server at http://localhost:3000 (auto-opens)   |
| `npm run dev`     | Same as `npm start`                                |
| `npm run build`   | Type-check + production build into `web/dist/`     |
| `npm run preview` | Serve the production build locally                 |
| `npm run typecheck` | Type-check only (`tsc --noEmit`)                 |

---

## How to use it

### The four words you need

| Term           | Meaning                                                                                 |
| -------------- | --------------------------------------------------------------------------------------- |
| **Site**       | A web property you track — usually a prospect's homepage (e.g. `acme.com`).             |
| **LLM Profile** | Per-site "brain settings": model speed, your business context, a focus prompt, creativity. |
| **Insight**    | What an analysis produces: lead **Score**, **Follow-up** status & due date, key details. |
| **Status**     | Every operation is one of **Queued → In Progress → Completed**, always with timestamps.  |

### Day-to-day flow

1. **Add a Site** — click `＋ Add Site`, paste a web address (`acme.com` is enough, `https://` is
   added for you), pick a display name (or accept the auto-derived one), and tick the
   **sales functions** you want:
   - **Lead Scoring** — 0–100 fit score + grade (A–D) + one-line verdict
   - **Follow-up Planner** — next contact date (overdue / due today / scheduled) + message angle
   - **Competitor Check** — who's also circling the account
   - **Contact Discovery** — likely decision-makers
   - **Recent Activity** — fresh buying signals (funding, hiring, launches)
2. **Give it an LLM Profile** — start from a preset (*Quick Scanner*, *Balanced Analyst*,
   *Deep Researcher*) or customize: model tier (Quick / Balanced / Thorough), a one-line “what you
   sell” context, a focus prompt, and a creativity slider. Profiles are **per site** — a strategic
   account can use Deep Researcher while a long-list site uses Quick Scanner.
3. **Run Insights** — the pipeline starts with **Queued** (max 2 analyses run concurrently, so
   queuing is real), moves to **In Progress** with live per-step progress bars and timestamps, and
   ends **Completed** with the full Insight. A toast announces when results are ready.
4. **Open the Details** — the detail view shows the whole pipeline step list (start/end/duration
   per step), the LLM profile that produced it, every insight panel, and the run history.
5. **Export / Import** — `⤓ Export` in the header downloads one JSON file with all sites, profiles
   and completed insights. `⤒ Import` loads it back (merging by web address, so no duplicates).

You can track **up to 10 sites** (per the product spec; change `MAX_SITES` in
`src/config/catalog.ts` to raise it).

### Where is my data?

Everything is stored in your browser's **localStorage** (`sih.sites.v1`, `sih.runs.v1`). Close the
tab and come back — your sites are still there. If you close mid-analysis, interrupted runs simply
re-queue and finish when you return.

---

## Project structure

```
web/
├── index.html                  # entry page
├── package.json                # scripts & deps (React + Vite + TS only)
├── vite.config.ts              # dev server (port 3000, auto-open)
├── tsconfig.json               # strict TypeScript
├── public/
│   └── favicon.svg
└── src/
    ├── main.tsx                # React bootstrap
    ├── App.tsx                 # providers, view router, export/import wiring
    ├── styles.css              # whole design system (plain CSS, no UI libs)
    ├── types.ts                # Site, LLMProfile, Run, Insight, Status …
    │
    ├── config/
    │   └── catalog.ts          # ← TWEAK ME: MAX_SITES, sales functions, models, presets
    │
    ├── utils/                  # pure helpers
    │   ├── id.ts               # unique ids
    │   ├── url.ts              # forgiving URL parsing ("acme.com" → https://acme.com)
    │   └── format.ts           # human dates ("In 3 days", "5 min ago")
    │
    ├── services/               # the "backend", all in-browser
    │   ├── random.ts           # seeded RNG (mulberry32) → believable, stable fake data
    │   ├── mockApi.ts          # ← SIMULATED AI: pipeline planning + insight generation
    │   ├── storage.ts          # localStorage load/save + export/import validation
    │   ├── merge.ts            # import-merge logic (dedupe by URL, cap sites)
    │   └── samples.ts          # the 3 "sample sites" for first-time users
    │
    ├── state/
    │   ├── store.tsx           # Context + useReducer, persistence, action creators
    │   └── engine.ts           # simulated job runner: promotes Queued runs, ticks progress
    │
    └── components/             # reusable, prop-typed UI pieces
        ├── Header.tsx          # brand + Export/Import/Help (tour anchors)
        ├── Dashboard.tsx       # view 1: site cards grid, add-site, limit notice
        ├── EmptyState.tsx      # first-run welcome + sample sites
        ├── SiteCard.tsx        # one site: status, score ring, follow-up chip, actions
        ├── SiteModal.tsx       # add/edit form (URL, functions, run-now toggle)
        ├── LlmProfileFields.tsx# the LLM Profile editor (presets + 4 knobs)
        ├── SiteDetail.tsx      # view 2: pipeline timeline + insight panels + history
        ├── ScoreRing.tsx       # SVG 0–100 gauge
        ├── ProgressBar.tsx     # accessible progress bar
        ├── StatusBadge.tsx     # Queued / In Progress / Completed / idle
        ├── InfoTip.tsx         # keyboard-accessible "?" tooltips
        ├── Toasts.tsx          # toast notifications (context + viewport)
        └── Tour.tsx            # self-built onboarding tour (no library)
```

## How it works (the simulation)

- The **engine** (`state/engine.ts`) is a tiny job runner: it scans the store, promotes Queued
  runs into up-to-2 concurrent In Progress slots, and drives each run with a 120 ms timer —
  writing per-step progress, timestamps, and finally an Insight.
- **Insight generation** (`services/mockApi.ts`) is deterministic-looking fake data seeded from the
  site URL + run id: same run ⇒ same numbers; re-run ⇒ fresh-but-plausible numbers. The chosen
  **model tier changes real behavior** — Thorough takes ~3× longer per step (visible in the
  progress bars) and surfaces extra detail (more competitors, contacts, signals).
- **No network calls are ever made.** To go live, replace `generateInsight(site, run)` with a
  `fetch()` to your backend and keep the same `Insight` shape — the UI won't change.

## Customizing for your team

| Want to change…                | Where                                                        |
| ------------------------------ | ------------------------------------------------------------ |
| Site limit (default 10)        | `MAX_SITES` in `src/config/catalog.ts`                        |
| Concurrent runs (default 2)    | `MAX_CONCURRENT_RUNS` in `src/config/catalog.ts`              |
| Sales functions list           | `SALES_FUNCTIONS` in `src/config/catalog.ts`                  |
| Model tiers & speed per tier   | `MODELS` in `src/config/catalog.ts`                           |
| LLM profile presets            | `LLM_PRESETS` / `DEFAULT_PROFILE` in `src/config/catalog.ts` |
| Fake data flavor (names, industries, activities…) | word pools at the top of `src/services/mockApi.ts` |
| Colors, radius, shadows        | CSS custom properties at the top of `src/styles.css`          |

## Accessibility & UX notes

- Guided **onboarding tour** on first visit (replay via `✦ Help`), with keyboard support
  (`←`/`→` navigate, `Esc` closes) and graceful fallback on small screens.
- **InfoTip** tooltips (ⓘ / ?) explain every field in plain language; they open on hover *and*
  keyboard focus.
- Live regions announce status changes (`aria-live`), progress bars expose
  `role="progressbar"` values, the modal is a labelled `role="dialog"` that closes on `Esc` and
  restores focus afterward.
- Visible focus rings, color-blind-safe status vocabulary (icon + text, never color alone), and
  `prefers-reduced-motion` support.
- Responsive down to phones; terminology kept consistent everywhere: **Site, LLM Profile,
  Insight, Status**.

## Important: this is a demo

All insights are **simulated** — no website is actually visited and no real AI runs. Lead scores,
competitors, contacts and activities are plausible test data. Do not make sales decisions from them.
The footer inside the app says the same.

---

## Roadmap / optional enhancements (future work)

Deliberately **out of scope** for this MVP, in rough priority order:

1. **Real backend** — replace `services/mockApi.ts` with REST calls. Suggested minimal API:
   ```
   POST   /api/sites               create a site        GET /api/sites            list sites
   PATCH  /api/sites/:id           edit settings        DELETE /api/sites/:id    remove
   POST   /api/sites/:id/runs      start a pipeline     GET  /api/runs/:id        poll status/steps + insight
   ```
2. **Authentication & multi-user** (accounts, team workspaces, roles).
3. **Real crawling + LLM extraction** (server-side fetch of the site, structured output from an LLM using the stored profile).
4. **Scheduling** — nightly re-runs, follow-up reminders by email/Slack, webhook alerts.
5. **A database** (Postgres/SQLite) instead of localStorage; server-side export/import.
6. **Tests** — unit tests for `mockApi`/`merge`/reducers (Vitest) + a Playwright smoke test.
7. **Dark mode**, i18n, and CSV export alongside JSON.

MIT-licensed, same as the parent repository.
