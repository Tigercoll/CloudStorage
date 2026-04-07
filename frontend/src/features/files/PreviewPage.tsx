import { Alert, Card, Spin, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';

import { apiClient } from '../../shared/api/client';

export function PreviewPage() {
  const { fileId } = useParams();
  const previewQuery = useQuery({
    queryKey: ['preview', fileId],
    enabled: Boolean(fileId),
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/files/${fileId}/preview`);
      return response.data.data as { preview_status: string; preview_stream_url: string | null; preview_error: string | null };
    },
  });

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Typography.Title level={3}>Document Preview</Typography.Title>
        {previewQuery.isLoading ? <Spin /> : null}
        {previewQuery.isError ? <Alert type="error" message="Failed to load preview." /> : null}
        {previewQuery.data?.preview_status === 'ready' && previewQuery.data.preview_stream_url ? (
          <iframe title="preview-document" src={previewQuery.data.preview_stream_url} style={{ width: '100%', height: '75vh', border: 0 }} />
        ) : null}
        {previewQuery.data?.preview_status !== 'ready' ? (
          <Alert
            type={previewQuery.data?.preview_status === 'failed' ? 'error' : 'info'}
            message={`Preview status: ${previewQuery.data?.preview_status ?? 'unknown'}`}
            description={previewQuery.data?.preview_error ?? 'The document is still being processed or cannot be previewed.'}
          />
        ) : null}
      </Card>
    </div>
  );
}
