import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import { App } from './App';
import { AuthProvider } from '../features/auth/AuthContext';

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock('../shared/api/client', async () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    interceptors: { request: { use: vi.fn() } },
  },
}));

function renderApp(
  path: string,
  seed?: {
    token: string;
    user: { username: string; display_name: string; roles: string[] };
  },
) {
  if (seed) {
    window.localStorage.setItem('cloudstorage.auth', JSON.stringify(seed));
  } else {
    window.localStorage.removeItem('cloudstorage.auth');
  }

  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('App routing', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    getMock.mockResolvedValue({ data: { data: [] } });
  });

  it('redirects unauthenticated users to the login page', () => {
    renderApp('/app/files');
    expect(screen.getByRole('heading', { name: /欢迎进入 cloudstorage/i })).toBeInTheDocument();
  });

  it('shows admin navigation for system admins', async () => {
    renderApp('/admin/users', {
      token: 'token',
      user: {
        username: 'admin',
        display_name: 'Administrator',
        roles: ['system_admin'],
      },
    });

    expect((await screen.findAllByText('用户管理')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('目录授权').length).toBeGreaterThan(0);
  });

  it('shows localized 403 message for non-admin users visiting admin routes', async () => {
    renderApp('/admin/users', {
      token: 'token',
      user: {
        username: 'member-user',
        display_name: 'Member User',
        roles: ['member'],
      },
    });

    expect(await screen.findByText('403')).toBeInTheDocument();
    expect(screen.getByText('你无权访问管理后台。')).toBeInTheDocument();
  });

  it('shows 存储管理 menu for system admin in managed local mode', async () => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/admin/storage-directories') {
        return {
          data: {
            data: {
              storage_backend_mode: 'managed_local',
              has_current_directory: true,
              directories: [
                {
                  id: 'storage-1',
                  name: '本地盘 A',
                  absolute_path: 'D:/cloudstorage',
                  status: 'active',
                  is_current: true,
                },
              ],
            },
          },
        };
      }
      return { data: { data: [] } };
    });

    renderApp('/admin/storage-directories', {
      token: 'token',
      user: {
        username: 'admin',
        display_name: 'Administrator',
        roles: ['system_admin'],
      },
    });

    expect(await screen.findByText('存储管理')).toBeInTheDocument();
  });

  it('shows upload disabled message when managed local mode has no storage directory', async () => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/admin/storage-directories') {
        return {
          data: {
            data: {
              storage_backend_mode: 'managed_local',
              has_current_directory: false,
              directories: [],
            },
          },
        };
      }
      return { data: { data: [] } };
    });

    renderApp('/app/files', {
      token: 'token',
      user: {
        username: 'admin',
        display_name: 'Administrator',
        roles: ['system_admin'],
      },
    });

    expect(await screen.findByText('请先在管理后台配置本地存储目录')).toBeInTheDocument();
  });
});
