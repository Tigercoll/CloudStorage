import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

import { PreviewPage } from './PreviewPage';
import * as fileTransfers from '../../shared/api/fileTransfers';

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock('../../shared/api/fileTransfers', () => ({
  fetchProtectedBlobUrl: vi.fn(async () => 'blob:preview'),
  downloadProtectedFile: vi.fn(async () => undefined),
}));

vi.mock('../../shared/api/client', () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
  },
}));

function renderPreview(path = '/app/files/file-1/preview') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app/files/:fileId/preview" element={<PreviewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PreviewPage', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    Object.defineProperty(URL, 'revokeObjectURL', {
      writable: true,
      value: vi.fn(),
    });
  });

  it('shows retry action for failed preview when user can manage', async () => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/files/file-1') {
        return {
          data: { data: { id: 'file-1', original_name: 'demo.docx', permissions: { can_manage: true } } },
        };
      }
      if (url === '/api/v1/files/file-1/preview') {
        return {
          data: { data: { preview_status: 'failed', preview_stream_url: null, preview_error: 'convert failed' } },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    postMock.mockResolvedValue({ data: {} });

    renderPreview();

    const retryButton = await screen.findByRole('button', { name: '重试预览' });
    await userEvent.click(retryButton);
    expect(postMock).toHaveBeenCalledWith('/api/v1/files/file-1/preview/retry');
  });

  it('shows processing state for pending preview', async () => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/files/file-1') {
        return {
          data: { data: { id: 'file-1', original_name: 'demo.docx', permissions: { can_manage: false } } },
        };
      }
      if (url === '/api/v1/files/file-1/preview') {
        return {
          data: { data: { preview_status: 'processing', preview_stream_url: null, preview_error: null } },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderPreview();
    expect(await screen.findByText('文档正在生成预览')).toBeInTheDocument();
  });

  it('renders protected preview content for ready files', async () => {
    getMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/files/file-1') {
        return {
          data: { data: { id: 'file-1', original_name: 'demo.pdf', permissions: { can_manage: false } } },
        };
      }
      if (url === '/api/v1/files/file-1/preview') {
        return {
          data: { data: { preview_status: 'ready', preview_stream_url: '/api/v1/files/file-1/preview/content', preview_error: null } },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderPreview();

    const iframe = await screen.findByTitle('preview-document');
    expect(fileTransfers.fetchProtectedBlobUrl).toHaveBeenCalledWith('/api/v1/files/file-1/preview/content');
    expect(iframe).toHaveAttribute('src', 'blob:preview');
  });
});
