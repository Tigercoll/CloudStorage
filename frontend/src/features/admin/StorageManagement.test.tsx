import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import { App } from '../../app/App';
import { AuthProvider } from '../auth/AuthContext';

vi.mock('../../shared/api/client', async () => {
  const get = vi.fn(async () => ({ data: { data: [] } }));
  const post = vi.fn();
  return {
    apiClient: { get, post, interceptors: { request: { use: vi.fn() } } },
  };
});

function renderApp(path: string, seed?: { token: string; user: { username: string; display_name: string; roles: string[] } }) {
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
  it('shows warning when no current storage directory is configured', async () => {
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
    renderApp('/admin/storage-directories', {
      token: 'token',
      user: {
        username: 'admin',
        display_name: 'Administrator',
        roles: ['system_admin'],
      },
    });

    expect(screen.getByText('保存后将创建新的存储目录并切换为当前目录')).toBeInTheDocument();
  });
});
