import { useCallback, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => !loadTourSeen());

  // The job runner; toasts announce completions & failures app-wide.
  usePipelineEngine(app.state, app.dispatch, (notice) => {
    if (notice.status === 'completed') {
      toast(`✅ Insights ready for ${notice.siteName}${notice.score !== undefined ? ` — score ${notice.score}` : ''}.`, 'success');
    } else {
      toast(`⚠ Analysis failed for ${notice.siteName}${notice.error ? ` — ${notice.error}` : ''}`, 'error');
    }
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
    toast('Exported your sites and insights as JSON (API keys are never exported). 💾', 'success');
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

  const openSettings = useCallback(() => setSettingsOpen(true), []);

  return (
    <div className="app-shell">
      <Header
        canExport={app.sites.length > 0}
        onExport={handleExport}
        onImportFile={handleImportFile}
        onRestartTour={() => setTourOpen(true)}
        onOpenSettings={openSettings}
      />

      <main className="app-main">
        {route.view === 'dashboard' ? (
          <Dashboard
            onOpenSite={(siteId) => setRoute({ view: 'site', siteId })}
            onAddSite={() => setAddOpen(true)}
            onOpenSettings={openSettings}
          />
        ) : (
          <SiteDetail siteId={route.siteId} onBack={() => setRoute({ view: 'dashboard' })} onOpenSettings={openSettings} />
        )}
      </main>

      <footer className="app-footer">
        <p>
          Sales Insights Hub · Live mode reads public website text and sends it to YOUR chosen AI provider; demo
          mode is simulated. Nothing is uploaded anywhere else — keys and data stay in this browser.
        </p>
      </footer>

      <SiteModal open={addOpen} onClose={() => setAddOpen(false)} onOpenSettings={openSettings} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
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
