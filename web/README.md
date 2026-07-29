# Sales Insights Hub 🧭

A minimal, friendly web UI that **orchestrates multiple "sites" (web properties) for sales insights**.
Add a prospect's website (or paste a whole spreadsheet of them), give each site an **LLM Profile**
("which brain should think about this site"), press **Run Insights**, and watch a live pipeline turn
the real website text into a full sales report: lead score, decision makers, BANT/MEDDIC, outreach
plan and a ready-to-send first email.

Built as the web companion to the [AI Sales Team CLI](../README.md) in this repository, but fully
standalone — no server, no database. Two run modes:

| Mode | What it does | Needs |
| ---- | ------------ | ----- |
| **✨ Demo** | Simulated sample insights, clearly labelled as demo data | Nothing — works offline, free |
| **🌐 Live** | Fetches the **real website text** via the app's **built-in site reader** and analyzes it with **your** AI provider — strictly grounded in what the site actually says | An API key (OpenAI, Claude, Gemini, Groq, Mistral), local Ollama, or a custom endpoint |

### The built-in site reader (why live fetching just works)

`npm start` ships a tiny server-side relay at `/api/fetch-site` (part of the dev server — also
active in `npm run preview`). It reads the target website from Node, so there is **no CORS problem
and no dependency on flaky third-party proxies** (public proxies remain only as a last-resort
fallback for statically hosted builds).

It is locked down by default: http/https only, no credentials-in-URL, **SSRF protection** (the
hostname is DNS-resolved and private/loopback/link-local/reserved IPs — e.g. your router, localhost
or cloud metadata endpoints — are refused), 15 s timeout, ~2.5 MB response cap, plain GET, no
cookies, and it binds to localhost only. API keys are additionally **pre-flight checked** before
every run: a live analysis won't even start until the provider has a valid key/endpoint/model — you
get a precise "what to fix" message instead of a wasted failure.

### How deep the reader digs

Live mode never settles for just the homepage:

- **Crawls up to 9 pages**, prioritized for sales value — the same key-pages table used by this
  repo's `sales-research` skill: About / Team / Leadership / Contact → Services / Products /
  Solutions / Pricing → Customers / Clients / Case-studies / Industries → Careers → Blog / News →
  Legal / Privacy / FAQ (login/cart/junk links are skipped). If a JS-heavy homepage exposes too
  few links, the reader **falls back to `/sitemap.xml`** and mines the same ranked pages from
  there. The report lists exactly which pages were read ("📚 N pages analyzed").
- **Reads structured data, not just prose**: Schema.org **JSON-LD** (Organization name, legal
  name, founding date, employee count, address, social profiles), `og:site_name`,
  `application-name` meta tags, title-tag patterns and footer copyright lines.
- **Finds the company name itself** — and if your site still has its auto-derived name, it adopts
  the website's real name automatically (your manually chosen names are never overwritten).
- **Scrapes contact hints deterministically** — emails (`mailto:`), phones (`tel:`) and social
  profiles — shown in their own panel and fed to the model as trusted facts.

All of these deterministic facts are passed to the model under an *"EXTRACTED FACTS — prefer these
over inference"* banner, on top of the strict grounding rules below.

---

## Quick start (2 commands)

You need **Node.js 18 or newer** ([download](https://nodejs.org)).

```bash
cd web          # if you aren't already inside the web/ folder
npm install     # once — installs React, Vite and TypeScript
npm start       # starts the app and opens http://localhost:3000
```

The first time the app opens, a **guided tour** walks you through everything. Want to see it
instantly? Click **“✨ Explore with 3 sample sites”** (demo mode, no key needed).

| Command             | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `npm start`         | Dev server at http://localhost:3000 (auto-opens) |
| `npm run build`     | Type-check + production build into `web/dist/`   |
| `npm run preview`   | Serve the production build locally               |
| `npm run typecheck` | Type-check only (`tsc --noEmit`)                 |

---

## 1 · Connect your brain (Settings → AI Providers)

Click **⚙ AI Providers** in the header. Every row has a **Get a key ↗** link and a
**⚡ Test connection** button.

| Provider | What you need | Good for |
| -------- | ------------- | -------- |
| **Demo · Simulated** | Nothing — built in, default | Exploring the app, offline demos |
| **OpenAI** | Key from [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | Reliable default (`gpt-4o-mini` is cheap and great) |
| **Anthropic (Claude)** | Key from [console.anthropic.com](https://console.anthropic.com/settings/keys) | Careful, well-grounded factual extraction |
| **Google (Gemini)** | Key from [aistudio.google.com](https://aistudio.google.com/app/apikey) | Generous free tier, fast (`gemini-2.0-flash`) |
| **Groq** | Key from [console.groq.com](https://console.groq.com/keys) | Ultra-fast — ideal for bulk lists of sites |
| **Mistral AI** | Key from [console.mistral.ai](https://console.mistral.ai/api-keys) | Strong EU provider, affordable |
| **Ollama (local)** | The free [Ollama](https://ollama.com) app running on your machine, e.g. `ollama pull llama3.1:8b` | Private, free, no limits — fully local |
| **Custom endpoint** | Any OpenAI-compatible base URL (LM Studio, vLLM, LiteLLM, company proxy…) | Bring your own infrastructure |

**Ollama tips:** the default endpoint is `http://localhost:11434` (change anytime in Settings).
If the browser can't reach it, restart Ollama with `OLLAMA_ORIGINS="*"`.

**Privacy:** keys live **only in your browser's localStorage**, are sent **only** to that
provider's API when you run an analysis, and are **never** included in JSON exports. “Clear all
keys” wipes them instantly.

## 2 · Add sites (one or a thousand)

**One by one** — `＋ Add Site`: paste an address (`acme.com` is enough), pick sales functions, and
choose this site's **LLM Profile**: provider + model (with per-provider suggestions and ready-made
presets), your "what we sell" context, a focus prompt, and a creativity slider. Each site can use a
**different brain**.

**In bulk from a sheet** — `⇪ Import list`. Three ways in:
- **⤓ Sample Excel (.xlsx)** — a real Excel workbook (generated in-browser, no dependencies) with
  exactly the columns `company name · industry · website`; fill the `website` column and upload it
  back. **Only `website` is mandatory** — a CSV sample is also offered for Google Sheets users;
- **📄 Upload file** — `.xlsx` (parsed in-browser: shared strings, inline strings and
  deflate-compressed workbooks all supported), `.csv`, `.tsv` or `.txt`;
- or paste straight from Excel / Google Sheets.

Header rows are detected automatically, every row is found and validated in a preview (skipping
duplicates, already-tracked and invalid rows), and then you're asked **how you want to proceed**:
which sales functions (all ON by default) and which shared LLM Profile to apply, run now or later.
Analyses then **process in parallel** (3 at a time; the rest show as Queued).

**Run everything** — `▶ Run all` queues a fresh analysis for every idle site. Live-mode runs warn
you about API cost before starting.

**Filter the results** — the dashboard has a filter bar:
- 🔍 **Search** by company name or website,
- **Status filter** chips: All / ✅ Completed / ⏳ In Progress / 🕓 Queued / ⚠ Failed / Never analyzed,
- **Grade filter** chips: All grades / A / B / C / D / Unscored,
- **Sort by**: Recent activity · Score (high → low) · Follow-up urgency · Name (A → Z).

## 3 · Read the report

Open a site to see the **pipeline** (Queued → In Progress → Completed, per-step progress bars and
timestamps; live mode literally watches the real fetch and model call) and, when finished, the full
report — the same structure as the CLI's `/sales prospect`:

- **Executive Summary** and **Prospect Snapshot** table
- **Lead Score** with weighted **Score Breakdown** (the headline number always equals the weighted total)
- **Company Profile**
- **Decision Maker Map** (names, titles, buying roles, personalization anchors, approach)
- **BANT scorecard** and **MEDDIC** assessment
- **Buying Signals** and honest **Red Flags**
- **Competitive Landscape** (competitors + positioning angles) and **Recent Activity**
- **Follow-up** due date & recommendation, objection prep, and a **Ready-to-Send First Email**
  (one-click copy)
- **Prioritized Action Plan** (now / 1–2 weeks / 1–3 months)

`⧉ Copy report (Markdown)` exports the whole report in the classic Markdown format, ready to paste
into docs/CRM. JSON **Export/Import** in the header carries everything (except API keys) between
browsers/machines, merging by web address.

**Run history that tells the story** — every entry expands to show its **outcome** (score, grade,
confidence, section counts like "4 decision makers · 3 competitors", the one-line verdict, any
unverified-field warnings) and its **step log** (per-step timestamps and durations). **📄 View
report** loads any past run's full report in place, with a banner to hop back to the latest run.

## Accuracy & anti-hallucination (the honest version)

No AI can promise "100% accurate" — anyone who does is marketing. What this app *does* is make
guessing structurally hard and visibly flagged:

1. **Grounding** — live mode first fetches the site's real text (homepage + obvious About/Team/
   Contact subpages) and the model receives **only that text**; the system prompt forbids outside
   knowledge about the company.
2. **Nulls over inventions** — the prompt contract requires `null` for anything the site doesn't
   state, listed in an `unverified` array — rendered as “🔎 Not stated on the website — verify
   before outreach” instead of a made-up fact.
3. **Estimates labelled** — any estimated number must carry an “(estimate, unverified)” suffix.
4. **Evidence in-line** — findings must reference specific on-page evidence; every report header
   states exactly how many characters of which pages it was grounded in, and which provider/model
   produced it.
5. **Consistency** — the headline score is recomputed from the weighted breakdown, so parts and
   total can't disagree.
6. **Honest modes** — demo insights are watermark-labelled "⚠ Simulated demo data" everywhere
   (on screen *and* in exported Markdown) so sample numbers can never masquerade as real ones.
7. **Confidence** — each report carries a High/Medium/Low confidence chip; low means "little
   evidence found", not "trust this anyway".

Practical tips for the most factual output: keep **Creativity** low (Focused), prefer a stronger
model for important accounts, and treat anything in the unverified list as homework, not fact.

## Failed runs

If a fetch or model call fails (bad key, CORS block, offline, rate limit, malformed JSON), the run
ends as **Failed** with a plain-language reason, a “Common fixes” checklist, **Retry**, and a
shortcut into Settings. Nothing is lost — retry whenever you like.

## Where is my data?

Everything is stored in your browser's **localStorage** (`sih.sites.v1`, `sih.runs.v1`,
`sih.settings.v1`). Close the tab and come back — your sites, reports and provider connections are
still there. Mid-analysis runs are safely re-queued on return (demo finishes locally; live runs
start their network work again).

---

## Project structure

```
web/
├── index.html                   # entry page
├── package.json                 # scripts & deps (React + Vite + TS only)
├── vite.config.ts / tsconfig.json
├── public/favicon.svg
└── src/
    ├── main.tsx / App.tsx       # bootstrap, providers, view router, export/import wiring
    ├── styles.css               # whole design system (plain CSS, no UI libs)
    ├── types.ts                 # Site, LLMProfile, ProviderSettings, Run, Insight, Status…
    │
    ├── config/
    │   └── catalog.ts           # ← TWEAK ME: limits, sales functions, PROVIDERS, presets
    │
    ├── utils/                   # id.ts · url.ts · format.ts (pure helpers)
    │
    ├── hooks/
    │   └── useDialogA11y.ts     # shared modal behavior (Esc, focus restore, scroll lock)
    │
    ├── services/
    │   ├── random.ts            # seeded RNG for believable demo data
    │   ├── mockApi.ts           # ← DEMO MODE: simulated pipeline plan + rich sample report
    │   ├── realAnalysis.ts      # live pipeline: sanitize LLM JSON → Insight (defensive)
    │   ├── llm/
    │   │   ├── providers.ts     # adapters: OpenAI/Claude/Gemini/Groq/Mistral/Ollama/custom
    │   │   ├── fetchSite.ts     # deep crawl (ranked subpages + sitemap fallback) & extraction
    │   │   └── analysisPrompt.ts# the anti-hallucination JSON contract
    │   ├── spreadsheet.ts       # dependency-free .xlsx writer (sample) & reader (uploads)
    │   ├── storage.ts           # localStorage + export/import validation + v1→v2 migration
    │   ├── merge.ts             # import-merge (dedupe by URL, cap sites)
    │   ├── bulkImport.ts        # paste-a-spreadsheet parser (CSV/TSV/prose lines)
    │   ├── reportMarkdown.ts    # Insight → classic Markdown report
    │   └── samples.ts           # the 3 demo sample sites
    │
    ├── state/
    │   ├── store.tsx            # Context + useReducer (sites, runs, provider settings)
    │   └── engine.ts            # job runner: demo timers + live fetch/LLM drivers
    │
    └── components/
        ├── Header.tsx           # brand + ⚙ Providers/Export/Import/Help (tour anchors)
        ├── Dashboard.tsx        # cards grid, search, Add/Import-list/Run-all
        ├── EmptyState.tsx       # first-run welcome (+ bulk import entry)
        ├── SiteCard.tsx         # one site: status, score, follow-up, actions
        ├── SiteModal.tsx        # add/edit site
        ├── LlmProfileFields.tsx # provider+model+context+prompt+creativity editor
        ├── SettingsModal.tsx    # provider connections + ⚡ Test connection
        ├── BulkImportModal.tsx  # 2-step sheet import (paste → choose skills & brain)
        ├── SiteDetail.tsx       # pipeline timeline, failures, report, history
        ├── ReportView.tsx       # the full rich report renderer
        ├── ScoreRing.tsx / ProgressBar.tsx / StatusBadge.tsx / InfoTip.tsx / Toasts.tsx / Tour.tsx
```

## Customizing for your team

| Want to change…                | Where                                                        |
| ------------------------------ | ------------------------------------------------------------ |
| Site limit (default 50)        | `MAX_SITES` in `src/config/catalog.ts`                        |
| Concurrent runs (default 3)    | `MAX_CONCURRENT_RUNS` in `src/config/catalog.ts`              |
| Sales functions list           | `SALES_FUNCTIONS` in `src/config/catalog.ts`                  |
| Providers / models / defaults  | `PROVIDERS` in `src/config/catalog.ts`                        |
| LLM profile presets            | `LLM_PRESETS` / `DEFAULT_PROFILE` in `src/config/catalog.ts`  |
| The JSON report schema         | `buildUserPrompt` in `src/services/llm/analysisPrompt.ts` + `sanitizeInsight` in `realAnalysis.ts` |
| CORS proxies for live fetching | `RAW_PROXIES` in `src/services/llm/fetchSite.ts`              |
| Demo data flavor               | word pools at the top of `src/services/mockApi.ts`            |
| Colors / radii / shadows       | CSS custom properties at the top of `src/styles.css`          |

## Accessibility & UX notes

- Guided **onboarding tour** (replay via `✦ Help`), keyboard support, graceful small-screen fallback.
- **InfoTip** tooltips explain every field in plain language (hover + keyboard focus).
- Live status announcements (`aria-live`), `role="progressbar"` values, labelled dialogs with Esc
  and focus restore, visible focus rings, `prefers-reduced-motion` support.
- Consistent plain vocabulary everywhere: **Site, LLM Profile, Insight, Status**.

## Privacy (worth knowing in live mode)

- **API keys:** localStorage only; sent only to the chosen provider; never exported; pre-flight
  validated before runs; one click to wipe all of them.
- **Website content:** fetched by the **built-in local relay** (no third party involved) and the
  extracted text is sent to your chosen LLM provider. (Only if you host the built app statically —
  e.g. GitHub Pages — does it fall back to public CORS relays; for sensitive targets prefer local
  `npm start` and/or Ollama.)
- **Relay security:** see "The built-in site reader" above — SSRF-guarded and localhost-only.
  `SIH_RELAY_ALLOW_LOCAL=1` exists solely for the repo's own automated tests; never enable it
  anywhere shared.

---

## Roadmap / optional enhancements (future work)

1. ~~Tiny local relay to fetch sites without third-party proxies.~~ ✅ **Shipped** — see "The built-in site reader".
2. **Server mode**: scheduling (nightly re-runs), email/Slack follow-up reminders, webhooks.
3. **Auth & multi-user** workspaces (with keys stored server-side, encrypted).
4. **Contact enrichment** via real APIs (Hunter, Apollo) linked from decision-maker rows.
5. **Tests**: Vitest unit coverage for services/reducers + Playwright smoke tests.
6. **CSV export**, i18n, dark mode.

MIT-licensed, same as the parent repository.
