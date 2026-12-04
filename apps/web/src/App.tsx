import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ErrorState, LoadingState } from './components/ui/StateViews';
import { AuthProvider, useAuth } from './context/AuthContext';
import { createAppQueryClient } from './lib/query-client';
import { CashPaymentsPage } from './pages/CashPaymentsPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { EveningDeliveryPage } from './pages/EveningDeliveryPage';
import { LoginPage } from './pages/LoginPage';
import { MorningDeliveryPage } from './pages/MorningDeliveryPage';

const MonthlyBillingPage = lazy(() =>
  import('./pages/MonthlyBillingPage').then((m) => ({ default: m.MonthlyBillingPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const MorePage = lazy(() =>
  import('./pages/MorePage').then((m) => ({ default: m.MorePage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

export function AppRoutes() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingState title="Loading page..." message="Preparing view." />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/delivery/morning" element={<MorningDeliveryPage />} />
          <Route path="/delivery/evening" element={<EveningDeliveryPage />} />
          <Route path="/billing" element={<MonthlyBillingPage />} />
          <Route path="/payments" element={<CashPaymentsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/more" element={<MorePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export function AuthenticatedGate() {
  const { user, isLoading, authError, refreshSession } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md">
          <LoadingState
            title="Starting My Dairy..."
            message="Checking your session and server status."
          />
        </div>
      </div>
    );
  }

  if (authError && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to connect to My Dairy"
            message={authError}
            onRetry={() => void refreshSession()}
          />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return <AppRoutes />;
}

import { LanguageProvider } from './context/LanguageContext';

export function App() {
  const [queryClient] = useState(() => createAppQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthenticatedGate />
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
