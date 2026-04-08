import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { ReactNode } from 'react';

import { LogsPage, RecycleBinPage, UsersPage } from './AdminPages';

const { deleteMock, getMock, patchMock, postMock } = vi.hoisted(() => ({
  deleteMock: vi.fn(),
  getMock: vi.fn(),
  patchMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock('../../shared/api/client', async () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    patch: patchMock,
    delete: deleteMock,
    interceptors: { request: { use: vi.fn() } },
  },
}));

function renderAdminPage(node: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      {node}
    </QueryClientProvider>,
  );
}

describe('AdminPages', () => {
  beforeEach(() => {
    deleteMock.mockReset();
    getMock.mockReset();
    patchMock.mockReset();
    postMock.mockReset();
  });

  it('opens a detail modal when viewing log details', async () => {
    getMock.mockResolvedValue({
      data: {
        data: [
          {
            id: 1,
            action: 'login',
            target_type: 'auth',
            result: 'success',
            created_at: '2026-04-09T08:00:00Z',
            ip_address: '127.0.0.1',
            actor_id: 'admin-id',
            extra: { username: 'admin', source: 'web' },
          },
        ],
      },
    });

    renderAdminPage(<LogsPage />);

    const detailButton = await screen.findByText('查看详情');
    await userEvent.click(detailButton);

    expect(await screen.findByText('日志详情')).toBeInTheDocument();
    expect(screen.getByText(/"username": "admin"/)).toBeInTheDocument();
  });

  it('renders user management with Chinese header and primary action', async () => {
    getMock.mockResolvedValue({
      data: {
        data: [
          {
            id: 'user-1',
            username: 'alice',
            display_name: 'Alice',
            status: 'active',
            roles: ['member'],
            last_login_at: '2026-04-09T08:00:00Z',
            created_at: '2026-04-01T08:00:00Z',
          },
        ],
      },
    });

    renderAdminPage(<UsersPage />);

    expect((await screen.findAllByText('用户管理')).length).toBeGreaterThan(0);
    expect(screen.getByText('账号列表')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /新建用户/ })).toBeInTheDocument();
  });

  it('renders recycle bin with Chinese danger guidance', async () => {
    getMock.mockResolvedValue({
      data: {
        data: [
          {
            id: 'file-1',
            name: '合同.pdf',
            target_type: 'file',
            deleted_at: '2026-04-09T08:00:00Z',
            original_path: '/合同/合同.pdf',
            deleted_by: 'admin',
          },
        ],
      },
    });

    renderAdminPage(<RecycleBinPage />);

    expect((await screen.findAllByText('回收站')).length).toBeGreaterThan(0);
    expect(screen.getByText('彻底删除为不可逆操作')).toBeInTheDocument();
    expect(screen.getByText('建议优先恢复误删内容；彻底删除为不可逆操作。')).toBeInTheDocument();
  });
});
