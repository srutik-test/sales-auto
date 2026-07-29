import { useEffect, useRef, type Dispatch } from 'react';
import { MAX_CONCURRENT_RUNS } from '../config/catalog';
import { generateInsight } from '../services/mockApi';
import type { PipelineStep, Run, Site } from '../types';
import type { Action, AppState } from './store';

const TICK_MS = 120; // progress update cadence — small = silky progress bars

export interface CompletionNotice {
  siteName: string;
  siteId: string;
  score?: number;
}

/**
 * The pipeline engine — a tiny simulated "job runner".
 *
 * It watches the store and:
 *   1. promotes Queued runs into In Progress when a slot is free
 *      (max MAX_CONCURRENT_RUNS at once, so Queued is genuinely observable);
 *   2. drives each In Progress run with a timer, ticking step progress,
 *      writing timestamps, and finally attaching a generated Insight.
 *
 * All simulated — replace `generateInsight` with a real API call for a live
 * backend and this hook becomes the client-side poller.
 */
export function usePipelineEngine(
  state: AppState,
  dispatch: Dispatch<Action>,
  onComplete?: (notice: CompletionNotice) => void,
): void {
  // runId → stop function, for timers currently driving a run.
  const drivers = useRef(new Map<string, () => void>());
  // Always-fresh references for use inside timer callbacks.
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

    // 0 · Stop timers whose run finished or whose site was deleted.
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

    // 2 · Make sure every in-progress run has a live timer driving it.
    for (const run of active) {
      if (!drivers.current.has(run.id)) {
        drivers.current.set(run.id, startDriver(run, stateRef, dispatchRef, onCompleteRef));
      }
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

function startDriver(
  initialRun: Run,
  stateRef: { current: AppState },
  dispatchRef: { current: Dispatch<Action> },
  onCompleteRef: { current: ((notice: CompletionNotice) => void) | undefined },
): () => void {
  // The driver keeps its own local clock model; the store is only ever
  // *written* to, so closure staleness is not an issue.
  const total = initialRun.steps.length;
  const steps: PipelineStep[] = initialRun.steps.map((s) => ({ ...s }));

  let stepIndex = steps.findIndex((s) => s.status !== 'completed');
  if (stepIndex === -1) return () => undefined; // already finished

  // Resume mid-step if needed (e.g. after a re-render driven restart).
  let stepStartedStamp =
    Date.now() - (steps[stepIndex].progress / 100) * (initialRun.stepDurationsMs[stepIndex] ?? 1500);
  if (!steps[stepIndex].startedAt) steps[stepIndex].startedAt = new Date().toISOString();

  const interval = window.setInterval(() => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const duration = Math.max(300, initialRun.stepDurationsMs[stepIndex] ?? 1500);
    const progress = Math.min(100, Math.round(((now - stepStartedStamp) / duration) * 100));

    steps[stepIndex] = { ...steps[stepIndex], status: 'in-progress', progress };

    // Patch steps + overall progress into the store.
    const overall = Math.min(99, Math.round(((stepIndex * 100 + progress) / (total * 100)) * 100));
    dispatchRef.current({
      type: 'run/patch',
      siteId: initialRun.siteId,
      runId: initialRun.id,
      patch: { steps: [...steps], overallProgress: overall },
    });

    if (progress < 100) return;

    // Step finished → stamp it and advance.
    steps[stepIndex] = { ...steps[stepIndex], status: 'completed', progress: 100, completedAt: nowIso };
    stepIndex++;

    if (stepIndex < total) {
      steps[stepIndex] = { ...steps[stepIndex], status: 'in-progress', startedAt: nowIso };
      stepStartedStamp = now;
      return;
    }

    // ── Run complete: generate the insight and close out ────────────────
    // (The engine hook notices the status flip on the next state change and
    // disposes this driver from its map — no self-removal needed.)
    window.clearInterval(interval);
    const site: Site | undefined = stateRef.current.sites.find((s) => s.id === initialRun.siteId);
    const insight = site ? generateInsight(site, { ...initialRun, steps }) : null;
    dispatchRef.current({
      type: 'run/patch',
      siteId: initialRun.siteId,
      runId: initialRun.id,
      patch: {
        steps: [...steps],
        status: 'completed',
        overallProgress: 100,
        completedAt: nowIso,
        insight,
      },
    });
    if (site && onCompleteRef.current) {
      onCompleteRef.current({ siteName: site.name, siteId: site.id, score: insight?.score });
    }
  }, TICK_MS);

  return () => window.clearInterval(interval);
}
