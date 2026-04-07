import { beforeEach, describe, expect, it, vi } from 'vitest';

import { uploadFileInChunks } from './uploads';
import { apiClient } from './client';

vi.mock('./client', () => ({
  apiClient: {
    post: vi.fn(),
    put: vi.fn(),
  },
}));

describe('uploadFileInChunks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uploads a small file as a single part and reports progress', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: {
          data: {
            upload_session_id: 'session-1',
          },
        },
      })
      .mockResolvedValueOnce({ data: { data: { id: 'file-1' } } });

    vi.mocked(apiClient.put).mockImplementationOnce(async (_url, body, config) => {
      expect(body).toBeInstanceOf(Blob);
      config?.onUploadProgress?.({ loaded: 5, total: 5 });
      return { data: {} } as never;
    });

    const progress: number[] = [];
    const result = await uploadFileInChunks({
      directoryId: 'dir-1',
      file: new File(['hello'], 'hello.txt', { type: 'text/plain' }),
      chunkSizeBytes: 10,
      onProgress: (value) => progress.push(value),
    });

    expect(apiClient.post).toHaveBeenNthCalledWith(
      1,
      '/api/v1/upload-sessions',
      expect.objectContaining({
        directory_id: 'dir-1',
        original_name: 'hello.txt',
        total_parts: 1,
        part_size_bytes: 5,
      }),
    );
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(progress.at(-1)).toBe(100);
    expect(result).toEqual({ id: 'file-1' });
  });

  it('splits large files across multiple parts', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: {
          data: {
            upload_session_id: 'session-2',
          },
        },
      })
      .mockResolvedValueOnce({ data: { data: { id: 'file-2' } } });

    vi.mocked(apiClient.put).mockImplementation(async (_url, _body, config) => {
      config?.onUploadProgress?.({ loaded: 4, total: 4 });
      return { data: {} } as never;
    });

    const result = await uploadFileInChunks({
      directoryId: 'dir-2',
      file: new File(['abcdefghijkl'], 'large.txt', { type: 'text/plain' }),
      chunkSizeBytes: 4,
    });

    expect(apiClient.post).toHaveBeenNthCalledWith(
      1,
      '/api/v1/upload-sessions',
      expect.objectContaining({
        total_parts: 3,
        part_size_bytes: 4,
      }),
    );
    expect(apiClient.put).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ id: 'file-2' });
  });
});
