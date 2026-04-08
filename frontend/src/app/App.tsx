import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { ConfigProvider, Result } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { useMemo } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import { LoginPage } from '../features/auth/LoginPage';
import { useAuth } from '../features/auth/AuthContext';
import { LogsPage, PermissionsPage, RecycleBinPage, UsersPage } from '../features/admin/AdminPages';
import { AdminShell } from '../features/admin/AdminShell';
import { StorageManagementPage } from '../features/admin/StorageManagementPage';
import { FileCenterPage, UserShell } from '../features/files/FileCenterPage';
import { PreviewPage } from '../features/files/PreviewPage';
import { apiClient } from '../shared/api/client';

function parseManagedStorageMode(payload: unknown): boolean {
  if (Array.isArray(payload)) {
    return true;
  }

  if (payload && typeof payload === 'object') {
    const value = payload as { storage_backend_mode?: unknown; directories?: unknown };
    if (value.storage_backend_mode === 'managed_local') {
      return true;
    }
    if (Array.isArray(value.directories)) {
      return true;
    }
  }

  return false;
}

function getApiErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }

  return (error as { response?: { data?: { error?: { code?: string } } } }).response?.data?.error?.code;
}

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
  const storageModeQuery = useQuery({
    queryKey: ['admin-storage-mode'],
    enabled: auth.isAdmin,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const response = await apiClient.get('/api/v1/admin/storage-directories');
        return parseManagedStorageMode(response.data?.data);
      } catch (error) {
        if (getApiErrorCode(error) === 'STORAGE_MODE_DISABLED') {
          return false;
        }
        throw error;
      }
    },
  });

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
      showStorageManagement={storageModeQuery.data ?? false}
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
          <Route path="storage-directories" element={<StorageManagementPage />} />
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
