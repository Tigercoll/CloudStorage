import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import { App } from '../../app/App';
import { AuthProvider } from '../auth/AuthContext';

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock('../../shared/api/client', async () => ({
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

describe('Storage management page', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    getMock.mockResolvedValue({ data: { data: [] } });
  });

  it('shows warning when no current storage directory is configured', async () => {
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

    renderApp('/admin/storage-directories', {
      token: 'token',
      user: {
        username: 'admin',
        display_name: 'Administrator',
        roles: ['system_admin'],
      },
    });

    expect(await screen.findByText('尚未配置当前生效目录')).toBeInTheDocument();
  });

  it('shows safe switch message when editing a used directory', async () => {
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
                  name: '本地盘A',
                  absolute_path: 'D:/cloudstorage',
                  status: 'active',
                  is_current: true,
                  used_file_count: 8,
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

    const editButton = await screen.findByRole('button', { name: '编辑' });
    await userEvent.click(editButton);

    expect(
      await screen.findByText('保存后将创建新的存储目录并切换为当前目录'),
    ).toBeInTheDocument();
  });
});
