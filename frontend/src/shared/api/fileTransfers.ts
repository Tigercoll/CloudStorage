import { apiClient } from './client';

export function extractFilenameFromDisposition(contentDisposition?: string | null): string | null {
  if (!contentDisposition) {
    return null;
  }

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] ?? null;
}

export async function fetchProtectedBlobUrl(url: string): Promise<string> {
  const response = await apiClient.get(url, {
    responseType: 'blob',
  });
  return URL.createObjectURL(response.data as Blob);
}

export async function downloadProtectedFile(url: string, fallbackFilename = 'download'): Promise<void> {
  const response = await apiClient.get(url, {
    responseType: 'blob',
  });
  const filename =
    extractFilenameFromDisposition(
      (response.headers as Record<string, string | undefined> | undefined)?.['content-disposition'],
    ) ?? fallbackFilename;

  const objectUrl = URL.createObjectURL(response.data as Blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 0);
}
