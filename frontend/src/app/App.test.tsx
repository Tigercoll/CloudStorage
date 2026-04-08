import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import { App } from './App';
import { AuthProvider } from '../features/auth/AuthContext';

vi.mock('../shared/api/client', async () => {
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

describe('App routing', () => {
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

  it('shows 存储管理 menu for system admin in managed local mode', async () => {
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
});
