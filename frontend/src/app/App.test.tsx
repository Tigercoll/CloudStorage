import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import { App } from './App';
import { AuthProvider } from '../features/auth/AuthContext';
import { apiClient } from '../shared/api/client';

vi.mock('../shared/api/client', async () => {
  const get = vi.fn(async (url: string) => {
    if (url === '/api/v1/admin/users') {
      return { data: { data: [] } };
    }
    if (url === '/api/v1/directories/tree') {
      return { data: { data: [] } };
    }
    if (url === '/api/v1/admin/logs') {
      return { data: { data: [] } };
    }
    if (url === '/api/v1/admin/recycle-bin') {
      return { data: { data: [] } };
    }
    return { data: { data: [] } };
  });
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
    expect(screen.getByRole('heading', { name: /cloudstorage login/i })).toBeInTheDocument();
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

    expect((await screen.findAllByText(/user management/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/permission management/i).length).toBeGreaterThan(0);
  });
});
