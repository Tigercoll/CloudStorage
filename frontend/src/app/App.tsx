import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, Result } from 'antd';
import zhCN from 'antd/locale/zh_CN';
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
      userName={auth.user?.display_name ?? auth.user?.username ?? '当前用户'}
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
    return <Result status="403" title="403" subTitle="你无权访问管理后台。" />;
  }

  return (
    <AdminShell
      userName={auth.user?.display_name ?? auth.user?.username ?? '管理员'}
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
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#155eef',
          colorInfo: '#155eef',
          colorSuccess: '#0f9f6e',
          colorWarning: '#d97706',
          colorError: '#dc2626',
          colorBgLayout: '#f3f6fb',
          colorBorderSecondary: '#e6ecf5',
          borderRadius: 14,
          boxShadowSecondary: '0 12px 32px rgba(15, 23, 42, 0.08)',
          fontSize: 14,
        },
        components: {
          Layout: {
            bodyBg: '#f3f6fb',
            headerBg: '#ffffff',
            siderBg: '#081a36',
          },
          Card: {
            headerBg: 'transparent',
          },
          Table: {
            headerBg: '#f8fafc',
          },
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <AppRoutes />
      </QueryClientProvider>
    </ConfigProvider>
  );
}
