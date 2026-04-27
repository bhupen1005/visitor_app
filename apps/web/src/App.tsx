import { Navigate, Route, BrowserRouter, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './lib/auth-context';
import { ErrorBoundary } from './components/error-boundary';
import { ProtectedRoute } from './components/protected-route';
import { AppShell } from './components/app-shell';
import { LoginPage } from './routes/login';
import { AcceptInvitePage } from './routes/accept-invite';
import { KioskPage } from './routes/kiosk/kiosk';
import { StaffCheckInPage } from './routes/staff/check-in';
import { VisitsTable } from './routes/visits/visits-table';
import { UsersAdminPage } from './routes/admin/users-admin';
import { AuditLogPage } from './routes/admin/audit-log';
import { makeQueryClient } from './lib/query';

const queryClient = makeQueryClient();

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />
              <Route path="/kiosk" element={<KioskPage />} />

              {/* Authed */}
              <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
                <Route path="/" element={<RedirectByRole />} />
                <Route
                  path="/staff/checkin"
                  element={
                    <ProtectedRoute roles={['RECEPTION', 'ADMIN']}>
                      <StaffCheckInPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/staff/visits"
                  element={
                    <ProtectedRoute roles={['RECEPTION', 'ADMIN']}>
                      <VisitsTable title="Today's visits" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/employee"
                  element={
                    <ProtectedRoute roles={['EMPLOYEE', 'ADMIN']}>
                      <VisitsTable title="My visitors" defaultStatus="all" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute roles={['ADMIN']}>
                      <UsersAdminPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/visits"
                  element={
                    <ProtectedRoute roles={['ADMIN']}>
                      <VisitsTable title="All visits" defaultStatus="all" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/audit"
                  element={
                    <ProtectedRoute roles={['ADMIN']}>
                      <AuditLogPage />
                    </ProtectedRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <Toaster position="top-right" richColors />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

function RedirectByRole() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'ADMIN') return <Navigate to="/admin/visits" replace />;
  if (user.role === 'RECEPTION') return <Navigate to="/staff/checkin" replace />;
  return <Navigate to="/employee" replace />;
}
