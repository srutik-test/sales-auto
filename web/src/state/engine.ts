import { useEffect, useRef, type Dispatch } from 'react';
import { MAX_CONCURRENT_RUNS } from '../config/catalog';
import { generateInsight } from '../services/mockApi';
import { analyzeSite, fetchSiteOnly, validateLiveConfig } from '../services/llm/realAnalysis';
import type { Insight, PipelineStep, Run, Site } from '../types';
import { prettyNameFromUrl } from '../utils/url';
import type { Action, AppState } from './store';

const TICK_MS = 120; // progress update cadence — small = silky progress bars

export interface CompletionNotice {
  siteName: string;
  siteId: string;
  status: 'completed' | 'failed';
  score?: number;
  error?: string;
}

/**
 * The pipeline engine — a small job runner driving every analysis.
 *
 * It watches the store and:
 *   1. promotes Queued runs into In Progress when a slot is free
 *      (max MAX_CONCURRENT_RUNS, so queued work is genuinely visible);
 *   2. drives each run with one of two drivers:
 *      • demo  → pure timers (offline simulation)
 *      • live  → real website fetch + one real LLM call, with step
 *                progress animated but *gated* on the actual work finishing
 *   3. stamps timestamps everywhere and reports failures as status 'failed'.
 */
export function usePipelineEngine(
  state: AppState,
  dispatch: Dispatch<Action>,
  onComplete?: (notice: CompletionNotice) => void,
): void {
  // runId → stop function, for drivers currently running.
  const drivers = useRef(new Map<string, () => void>());
  const stateRef = useRef(state);
  stateRef.current = state;
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const active: Run[] = [];
    const queued: Run[] = [];
    for (const site of state.sites) {
      for (const run of state.runs[site.id] ?? []) {
        if (run.status === 'in-progress') active.push(run);
        else if (run.status === 'queued') queued.push(run);
      }
    }

    // 0 · Stop drivers whose run finished/failed or whose site was deleted.
    for (const [runId, stop] of drivers.current) {
      if (!active.some((r) => r.id === runId)) {
        stop();
        drivers.current.delete(runId);
      }
    }

    // 1 · Promote the oldest queued runs into free slots.
    const freeSlots = MAX_CONCURRENT_RUNS - active.length;
    if (freeSlots > 0) {
      const nowIso = new Date().toISOString();
      for (const run of [...queued].sort((a, b) => a.queuedAt.localeCompare(b.queuedAt)).slice(0, freeSlots)) {
        dispatch({
          type: 'run/patch',
          siteId: run.siteId,
          runId: run.id,
          patch: { status: 'in-progress', startedAt: run.startedAt ?? nowIso },
        });
        active.push({ ...run, status: 'in-progress', startedAt: run.startedAt ?? nowIso });
      }
    }

    // 2 · Make sure every in-progress run has a live driver.
    for (const run of active) {
      if (drivers.current.has(run.id)) continue;
      const site = state.sites.find((s) => s.id === run.siteId);
      if (!site) continue;
      const stop = run.mode === 'live'
        ? startLiveDriver(run, site, stateRef, dispatchRef, onCompleteRef)
        : startDemoDriver(run, stateRef, dispatchRef, onCompleteRef);
      drivers.current.set(run.id, stop);
    }
  }, [state]);

  // Full cleanup on unmount (also makes React StrictMode double-mount safe).
  useEffect(() => {
    const map = drivers.current;
    return () => {
      for (const stop of map.values()) stop();
      map.clear();
    };
  }, []);
}

// ── Shared plumbing ─────────────────────────────────────────────────────────

type Ref<T> = { current: T };
type Notify = Ref<((notice: CompletionNotice) => void) | undefined>;

interface StepClock {
  steps: PipelineStep[];
  stepIndex: number;
  stepStartedStamp: number;
}

function initClock(run: Run): StepClock {
  const steps = run.steps.map((s) => ({ ...s }));
  let stepIndex = steps.findIndex((s) => s.status !== 'completed');
  if (stepIndex === -1) stepIndex = steps.length; // defensive: all done already
  const firstDuration = run.stepDurationsMs[stepIndex] ?? 1500;
  return {
    steps,
    stepIndex,
    stepStartedStamp: Date.now() - ((steps[stepIndex]?.progress ?? 0) / 100) * firstDuration,
  };
}

function patchProgress(
  dispatchRef: Ref<Dispatch<Action>>,
  run: Run,
  clock: StepClock,
  progress: number,
): void {
  clock.steps[clock.stepIndex] = { ...clock.steps[clock.stepIndex], status: 'in-progress', progress };
  const total = clock.steps.length;
  const overall = Math.min(99, Math.round(((clock.stepIndex * 100 + progress) / (total * 100)) * 100));
  dispatchRef.current({
    type: 'run/patch',
    siteId: run.siteId,
    runId: run.id,
    patch: { steps: [...clock.steps], overallProgress: overall },
  });
}

function completeCurrentStep(clock: StepClock, iso: string): void {
  clock.steps[clock.stepIndex] = { ...clock.steps[clock.stepIndex], status: 'completed', progress: 100, completedAt: iso };
  clock.stepIndex++;
  if (clock.stepIndex < clock.steps.length) {
    clock.steps[clock.stepIndex] = { ...clock.steps[clock.stepIndex], status: 'in-progress', startedAt: iso };
    clock.stepStartedStamp = Date.now();
  }
}

function finishRun(
  dispatchRef: Ref<Dispatch<Action>>,
  notify: Notify,
  run: Run,
  site: Site | undefined,
  clock: StepClock,
  insight: Insight | null,
): void {
  const iso = new Date().toISOString();
  dispatchRef.current({
    type: 'run/patch',
    siteId: run.siteId,
    runId: run.id,
    patch: { steps: [...clock.steps], status: 'completed', overallProgress: 100, completedAt: iso, insight },
  });
  if (site && notify.current) {
    notify.current({ siteName: site.name, siteId: site.id, status: 'completed', score: insight?.score });
  }
}

function failRun(
  dispatchRef: Ref<Dispatch<Action>>,
  notify: Notify,
  run: Run,
  site: Site | undefined,
  clock: StepClock,
  error: string,
): void {
  const iso = new Date().toISOString();
  dispatchRef.current({
    type: 'run/patch',
    siteId: run.siteId,
    runId: run.id,
    patch: { steps: [...clock.steps], status: 'failed', completedAt: iso, error },
  });
  if (site && notify.current) {
    notify.current({ siteName: site.name, siteId: site.id, status: 'failed', error });
  }
}

// ── Demo driver: pure timers ────────────────────────────────────────────────

function startDemoDriver(run: Run, stateRef: Ref<AppState>, dispatchRef: Ref<Dispatch<Action>>, notify: Notify): () => void {
  const clock = initClock(run);
  if (clock.stepIndex >= clock.steps.length) return () => undefined;
  if (!clock.steps[clock.stepIndex].startedAt) clock.steps[clock.stepIndex].startedAt = new Date().toISOString();

  const interval = window.setInterval(() => {
    const nowIso = new Date().toISOString();
    const duration = Math.max(300, run.stepDurationsMs[clock.stepIndex] ?? 1500);
    const progress = Math.min(100, Math.round(((Date.now() - clock.stepStartedStamp) / duration) * 100));
    patchProgress(dispatchRef, run, clock, progress);
    if (progress < 100) return;

    completeCurrentStep(clock, nowIso);
    if (clock.stepIndex < clock.steps.length) return;

    window.clearInterval(interval);
    const site = stateRef.current.sites.find((s) => s.id === run.siteId);
    const insight = site ? generateInsight(site, { ...run, steps: clock.steps }) : null;
    finishRun(dispatchRef, notify, run, site, clock, insight);
  }, TICK_MS);

  return () => window.clearInterval(interval);
}

// ── Live driver: real fetch + real LLM, with progress gating ───────────────

/**
 * The scan step reflects the actual website fetch; each subsequent step
 * animates toward 97% but only completes once the real LLM answer has
 * arrived — so the UI is lively AND honest about what it's waiting for.
 */
function startLiveDriver(
  run: Run,
  siteSnapshot: Site,
  stateRef: Ref<AppState>,
  dispatchRef: Ref<Dispatch<Action>>,
  notify: Notify,
): () => void {
  const clock = initClock(run);

  // Preflight: never spend network on a run we already know can't work.
  const configProblem = validateLiveConfig(siteSnapshot, stateRef.current.settings);
  if (configProblem) {
    const site = stateRef.current.sites.find((s) => s.id === run.siteId);
    failRun(dispatchRef, notify, run, site, clock, configProblem);
    return () => undefined;
  }

  if (clock.stepIndex >= clock.steps.length) return () => undefined;
  if (!clock.steps[clock.stepIndex].startedAt) clock.steps[clock.stepIndex].startedAt = new Date().toISOString();

  let cancelled = false;
  // Expected pacing per step: scan ~9s (fetch), each analysis step ~5s (LLM).
  const expectedMs = (index: number) => (index === 0 ? 9000 : 5000);
  const CAP = 97; // a step may not pass this until its real work is done

  let llmPromise: Promise<Insight> | null = null;
  let llmDone = false;
  let llmError: unknown = null;

  const patchStepProgress = (p: number) => {
    if (p > 0) patchProgress(dispatchRef, run, clock, p);
  };

  const wait = async (ms: number) => {
    const until = Date.now() + ms;
    while (!cancelled && Date.now() < until) {
      await new Promise((r) => setTimeout(r, Math.min(TICK_MS, until - Date.now() + 5)));
    }
  };

  const animateStep = async (index: number, capAt: number, isDone: () => boolean): Promise<void> => {
    // Progress animates toward `capAt`; then holds until isDone() is true.
    while (!cancelled) {
      const elapsed = Date.now() - clock.stepStartedStamp;
      if (isDone() && elapsed >= 600) return; // real work done + a beat of animation
      const raw = Math.round((elapsed / expectedMs(index)) * 100);
      const p = isDone() ? Math.min(100, raw) : Math.min(capAt, raw);
      patchStepProgress(p);
      if (p >= capAt && !isDone()) {
        await wait(250); // hold at the cap, waiting on the network
      } else {
        await wait(TICK_MS);
      }
    }
  };

  void (async () => {
    try {
      // ── Step 0 · Website Scan = the real fetch ─────────────────────────
      let fetchDone = false;
      const contentPromise = fetchSiteOnly(siteSnapshot).then(
        (c) => {
          fetchDone = true;
          return c;
        },
        (err) => {
          fetchDone = true;
          llmError = err;
          throw err;
        },
      );
      clock.steps[0] = { ...clock.steps[0], status: 'in-progress', startedAt: clock.steps[0].startedAt ?? new Date().toISOString() };
      await animateStep(0, CAP, () => fetchDone);
      const content = await contentPromise; // throws if the fetch failed
      completeCurrentStep(clock, new Date().toISOString());

      // Nice touch: if the site still has its auto-derived name and the
      // website itself told us the real company name (JSON-LD/meta/title),
      // adopt it. User-given names are never overwritten.
      if (content.companyName && siteSnapshot.name === prettyNameFromUrl(siteSnapshot.url)) {
        const current = stateRef.current.sites.find((s) => s.id === siteSnapshot.id);
        if (current && current.name === siteSnapshot.name && content.companyName !== current.name) {
          dispatchRef.current({ type: 'site/update', site: { ...current, name: content.companyName } });
        }
      }

      // ── Steps 1..n · one LLM call, animated as the requested functions ──
      let llmStarted = false;
      while (clock.stepIndex < clock.steps.length && !cancelled) {
        if (!llmStarted) {
          llmStarted = true;
          llmPromise = analyzeSite(siteSnapshot, content, stateRef.current.settings).then(
            (insight) => {
              llmDone = true;
              return insight;
            },
            (err) => {
              llmDone = true;
              llmError = err;
              throw err;
            },
          );
        }
        await animateStep(clock.stepIndex, CAP, () => llmDone);
        if (llmError) throw llmError;
        completeCurrentStep(clock, new Date().toISOString());
      }
      if (cancelled) return;

      const insight = llmPromise ? await llmPromise : null;
      const site = stateRef.current.sites.find((s) => s.id === run.siteId);
      finishRun(dispatchRef, notify, run, site, clock, insight);
    } catch (err) {
      if (cancelled) return;
      const site = stateRef.current.sites.find((s) => s.id === run.siteId);
      failRun(dispatchRef, notify, run, site, clock, err instanceof Error ? err.message : String(err));
    }
  })();

  return () => {
    cancelled = true;
  };
}
