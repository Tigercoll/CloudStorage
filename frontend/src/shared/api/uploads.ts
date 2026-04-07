import { apiClient } from './client';

type UploadFileInChunksOptions = {
  directoryId: string;
  file: File;
  chunkSizeBytes?: number;
  onProgress?: (percent: number) => void;
};

export async function uploadFileInChunks({
  directoryId,
  file,
  chunkSizeBytes = 10 * 1024 * 1024,
  onProgress,
}: UploadFileInChunksOptions): Promise<unknown> {
  const effectiveChunkSize = Math.max(1, chunkSizeBytes);
  const totalParts = Math.max(1, Math.ceil(file.size / effectiveChunkSize));
  const partSizeBytes = totalParts === 1 ? Math.max(file.size, 1) : effectiveChunkSize;

  const sessionResponse = await apiClient.post('/api/v1/upload-sessions', {
    directory_id: directoryId,
    original_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    total_size_bytes: file.size,
    part_size_bytes: partSizeBytes,
    total_parts: totalParts,
    sha256: null,
  });

  const sessionId = sessionResponse.data.data.upload_session_id as string;

  for (let partIndex = 0; partIndex < totalParts; partIndex += 1) {
    const start = partIndex * effectiveChunkSize;
    const end = Math.min(start + effectiveChunkSize, file.size);
    const chunk = file.slice(start, end);
    const completedBytes = start;

    await apiClient.put(`/api/v1/upload-sessions/${sessionId}/parts/${partIndex + 1}`, chunk, {
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      onUploadProgress: (event) => {
        if (!onProgress) {
          return;
        }

        const chunkTotal = event.total ?? chunk.size;
        const chunkLoaded = Math.min(event.loaded, chunkTotal);
        const percent = Math.round(((completedBytes + chunkLoaded) / Math.max(file.size, 1)) * 100);
        onProgress(Math.min(percent, 100));
      },
    });
  }

  onProgress?.(100);

  const completeResponse = await apiClient.post(`/api/v1/upload-sessions/${sessionId}/complete`, {
    sha256: null,
  });

  return completeResponse.data.data;
}
