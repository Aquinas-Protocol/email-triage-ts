import { useState } from 'react';
import { LedgerProvider } from './api/ledger';
import { LedgerDrawer } from './components/LedgerDrawer';
import { ToastProvider } from './components/Toast';
import { useHashRoute } from './lib/router';
import { Sidebar } from './Sidebar';
import { CriteriaView } from './views/CriteriaView';
import { ScanDetailView } from './views/ScanDetailView';
import { ScansView } from './views/ScansView';
import { IntegrationModal, ScheduleModal } from './views/SetupModals';

export function App() {
  const route = useHashRoute();
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [modal, setModal] = useState<null | 'integration' | 'schedule'>(null);

  return (
    <ToastProvider>
      <LedgerProvider>
        <div
          style={{
            display: 'flex',
            height: '100vh',
            width: '100%',
            overflow: 'hidden',
            background: 'var(--canvas)',
            color: 'var(--ink)',
          }}
        >
          <Sidebar
            route={route}
            ledgerOpen={ledgerOpen}
            onToggleLedger={() => setLedgerOpen((o) => !o)}
            onOpenIntegration={() => setModal('integration')}
            onOpenSchedule={() => setModal('schedule')}
          />

          <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', position: 'relative' }}>
            {route.name === 'scanDetail' ? (
              <ScanDetailView key={route.id} id={route.id} />
            ) : route.name === 'criteria' ? (
              <CriteriaView />
            ) : (
              <ScansView />
            )}
          </main>

          <LedgerDrawer open={ledgerOpen} onClose={() => setLedgerOpen(false)} />

          {modal === 'integration' ? <IntegrationModal onClose={() => setModal(null)} /> : null}
          {modal === 'schedule' ? <ScheduleModal onClose={() => setModal(null)} /> : null}
        </div>
      </LedgerProvider>
    </ToastProvider>
  );
}
