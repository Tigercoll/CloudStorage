import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { ReactNode } from 'react';

import { StorageManagementPage } from './StorageManagementPage';

const { getMock, patchMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  patchMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock('../../shared/api/client', async () => ({
  apiClient: {
    get: getMock,
    patch: patchMock,
    post: postMock,
    interceptors: { request: { use: vi.fn() } },
  },
  getApiErrorCode: vi.fn(),
  getApiErrorMessage: vi.fn(),
}));

function renderStoragePage(node: ReactNode = <StorageManagementPage />) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      {node}
    </QueryClientProvider>,
  );
}

describe('Storage management page', () => {
  beforeEach(() => {
    getMock.mockReset();
    patchMock.mockReset();
    postMock.mockReset();
  });

  it('shows warning when no current storage directory is configured', async () => {
    getMock.mockResolvedValue({
      data: {
        data: {
          storage_backend_mode: 'managed_local',
          has_current_directory: false,
          directories: [],
        },
      },
    });

    renderStoragePage();

    expect(await screen.findByText('尚未配置当前生效目录')).toBeInTheDocument();
    expect(screen.getByText('请先新增目录并设为当前目录，否则上传功能将不可用。')).toBeInTheDocument();
  });

  it('shows safe switch message when editing a used directory', async () => {
    getMock.mockResolvedValue({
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
              used_file_count: 8,
            },
          ],
        },
      },
    });

    renderStoragePage();

    await screen.findByText('本地盘 A');
    const editButton = await screen.findByRole('button', { name: /编辑/ });
    await userEvent.click(editButton);

    expect(await screen.findByText('保存后将创建新的存储目录并切换为当前目录')).toBeInTheDocument();
  });
});
