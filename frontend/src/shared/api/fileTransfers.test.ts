import { beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadProtectedFile, extractFilenameFromDisposition, fetchProtectedBlobUrl } from './fileTransfers';
import { apiClient } from './client';

vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

describe('fileTransfers', () => {
  const createObjectURL = vi.fn(() => 'blob:preview');
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      writable: true,
      value: revokeObjectURL,
    });
  });

  it('extracts filename from content-disposition header', () => {
    expect(extractFilenameFromDisposition('attachment; filename="demo.pdf"')).toBe('demo.pdf');
    expect(extractFilenameFromDisposition(undefined)).toBeNull();
  });

  it('fetches an authenticated blob url for preview content', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: new Blob(['pdf-content'], { type: 'application/pdf' }),
    });

    const objectUrl = await fetchProtectedBlobUrl('/api/v1/files/file-1/preview/content');

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/files/file-1/preview/content', {
      responseType: 'blob',
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(objectUrl).toBe('blob:preview');
  });

  it('downloads an authenticated file blob with filename from response headers', async () => {
    vi.useFakeTimers();
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: new Blob(['file-content'], { type: 'application/pdf' }),
      headers: {
        'content-disposition': 'attachment; filename="report.pdf"',
      },
    });

    const anchor = document.createElement('a');
    const click = vi.spyOn(anchor, 'click').mockImplementation(() => undefined);
    const remove = vi.spyOn(anchor, 'remove').mockImplementation(() => undefined);
    const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor);

    await downloadProtectedFile('/api/v1/files/file-1/download');
    vi.runAllTimers();

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/files/file-1/download', {
      responseType: 'blob',
    });
    expect(anchor.download).toBe('report.pdf');
    expect(click).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');

    click.mockRestore();
    remove.mockRestore();
    createElementSpy.mockRestore();
    vi.useRealTimers();
  });
});
