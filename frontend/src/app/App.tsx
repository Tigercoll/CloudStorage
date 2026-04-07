import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Result, Spin } from 'antd';
import { useMemo } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import { LoginPage } from '../features/auth/LoginPage';
import { useAuth } from '../features/auth/AuthContext';
import { LogsPage, PermissionsPage, RecycleBinPage, UsersPage } from '../features/admin/AdminPages';
import { AdminShell, FileCenterPage, UserShell } from '../features/files/FileCenterPage';
import { PreviewPage } from '../features/files/PreviewPage';

function AuthenticatedFileLayout() {
  const auth = useAuth();
  const navigate = useNavigate();
  return (
    <UserShell
      isAdmin={auth.isAdmin}
      onLogout={() => {
        auth.logout();
        navigate('/login');
      }}
    >
      <Outlet />
    </UserShell>
  );
}

function AdminLayout() {
  const auth = useAuth();
  const navigate = useNavigate();

  if (!auth.isAdmin) {
    return <Result status="403" title="403" subTitle="You do not have access to the admin console." />;
  }

  return (
    <AdminShell
      onBack={() => navigate('/app/files')}
      onLogout={() => {
        auth.logout();
        navigate('/login');
      }}
    >
      <Outlet />
    </AdminShell>
  );
}

function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

function AppRoutes() {
  const auth = useAuth();

  return (
    <Routes>
      <Route path="/login" element={auth.isAuthenticated ? <Navigate to="/app/files" replace /> : <LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AuthenticatedFileLayout />}>
          <Route path="files" element={<FileCenterPage />} />
          <Route path="files/:directoryId" element={<FileCenterPage />} />
          <Route path="files/:fileId/preview" element={<PreviewPage />} />
        </Route>
        <Route path="/admin" element={<AdminLayout />}>
          <Route path="users" element={<UsersPage />} />
          <Route path="permissions" element={<PermissionsPage />} />
          <Route path="logs" element={<LogsPage />} />
          <Route path="recycle-bin" element={<RecycleBinPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={auth.isAuthenticated ? '/app/files' : '/login'} replace />} />
    </Routes>
  );
}

export function App() {
  const queryClient = useMemo(() => new QueryClient(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <AppRoutes />
    </QueryClientProvider>
  );
}
