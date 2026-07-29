import { useCallback, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { Header } from './components/Header';
import { SiteDetail } from './components/SiteDetail';
import { SiteModal } from './components/SiteModal';
import { ToastProvider, useToast } from './components/Toasts';
import { Tour } from './components/Tour';
import { usePipelineEngine } from './state/engine';
import { AppProvider, useApp } from './state/store';
import { buildExportJson, loadTourSeen, parseImportJson } from './services/storage';

/** Simple two-view router: dashboard ↔ site detail (no router library needed). */
type Route = { view: 'dashboard' } | { view: 'site'; siteId: string };

function Shell() {
  const app = useApp();
  const toast = useToast();
  const [route, setRoute] = useState<Route>({ view: 'dashboard' });
  const [addOpen, setAddOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => !loadTourSeen());

  // The simulated job runner; toasts announce completions app-wide.
  usePipelineEngine(app.state, app.dispatch, (notice) => {
    toast(`✅ Insights ready for ${notice.siteName}${notice.score !== undefined ? ` — score ${notice.score}` : ''}.`, 'success');
  });

  const handleExport = useCallback(() => {
    const json = buildExportJson(app.state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-insights-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported your sites and insights as JSON. 💾', 'success');
  }, [app.state, toast]);

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const parsed = parseImportJson(await file.text());
        const stats = app.importData(parsed);
        const parts = [
          stats.added > 0 ? `${stats.added} added` : '',
          stats.updated > 0 ? `${stats.updated} updated` : '',
          stats.skipped > 0 ? `${stats.skipped} skipped (limit reached)` : '',
        ].filter(Boolean);
        toast(`Import complete: ${parts.join(', ') || 'nothing new'}.`, stats.added + stats.updated > 0 ? 'success' : 'info');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not import that file.', 'error');
      }
    },
    [app, toast],
  );

  return (
    <div className="app-shell">
      <Header
        canExport={app.sites.length > 0}
        onExport={handleExport}
        onImportFile={handleImportFile}
        onRestartTour={() => setTourOpen(true)}
      />

      <main className="app-main">
        {route.view === 'dashboard' ? (
          <Dashboard onOpenSite={(siteId) => setRoute({ view: 'site', siteId })} onAddSite={() => setAddOpen(true)} />
        ) : (
          <SiteDetail siteId={route.siteId} onBack={() => setRoute({ view: 'dashboard' })} />
        )}
      </main>

      <footer className="app-footer">
        <p>
          Sales Insights Hub · Demo build — analyses are simulated locally in your browser; no data leaves your
          device.
        </p>
      </footer>

      <SiteModal open={addOpen} onClose={() => setAddOpen(false)} />
      <Tour open={tourOpen} onDone={() => setTourOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </ToastProvider>
  );
}
