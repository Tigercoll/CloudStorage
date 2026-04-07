import { Alert, Button, Card, Result, Space, Spin, Tag, Typography, message } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { apiClient } from '../../shared/api/client';
import { downloadProtectedFile, fetchProtectedBlobUrl } from '../../shared/api/fileTransfers';

type PreviewResponse = {
  preview_status: 'none' | 'pending' | 'processing' | 'ready' | 'failed';
  preview_stream_url: string | null;
  preview_error: string | null;
};

type FileResponse = {
  id: string;
  original_name: string;
  permissions?: {
    can_manage?: boolean;
  };
};

function extractErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const maybeResponse = (error as { response?: { data?: { error?: { message?: string } } } }).response;
    const msg = maybeResponse?.data?.error?.message;
    if (msg) {
      return msg;
    }
  }
  return fallback;
}

function mapPreviewStatus(status?: PreviewResponse['preview_status']) {
  if (status === 'ready') return { text: '可预览', color: 'success' as const };
  if (status === 'pending') return { text: '待转换', color: 'gold' as const };
  if (status === 'processing') return { text: '转换中', color: 'processing' as const };
  if (status === 'failed') return { text: '转换失败', color: 'error' as const };
  if (status === 'none') return { text: '不支持预览', color: 'default' as const };
  return { text: '状态未知', color: 'default' as const };
}

export function PreviewPage() {
  const { fileId } = useParams();
  const navigate = useNavigate();
  const [messageApi, messageContext] = message.useMessage();

  const fileQuery = useQuery({
    queryKey: ['file-detail', fileId],
    enabled: Boolean(fileId),
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/files/${fileId}`);
      return response.data.data as FileResponse;
    },
  });

  const previewQuery = useQuery({
    queryKey: ['preview', fileId],
    enabled: Boolean(fileId),
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/files/${fileId}/preview`);
      return response.data.data as PreviewResponse;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.preview_status;
      return status === 'pending' || status === 'processing' ? 2000 : false;
    },
  });

  const previewData = previewQuery.data;
  const statusDisplay = mapPreviewStatus(previewData?.preview_status);

  const previewContentQuery = useQuery({
    queryKey: ['preview-content', previewData?.preview_stream_url],
    enabled: previewData?.preview_status === 'ready' && Boolean(previewData.preview_stream_url),
    queryFn: async () => fetchProtectedBlobUrl(previewData?.preview_stream_url ?? ''),
    retry: false,
  });

  const retryMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/api/v1/files/${fileId}/preview/retry`);
    },
    onSuccess: async () => {
      messageApi.success('已提交重新预览任务。');
      await previewQuery.refetch();
    },
    onError: (error) => {
      messageApi.error(extractErrorMessage(error, '重试预览失败。'));
    },
  });

  const canRetry = Boolean(fileQuery.data?.permissions?.can_manage) && previewData?.preview_status === 'failed';

  useEffect(() => {
    const objectUrl = previewContentQuery.data;
    return () => {
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [previewContentQuery.data]);

  const handleDownload = async () => {
    if (!fileId) {
      return;
    }
    try {
      await downloadProtectedFile(`/api/v1/files/${fileId}/download`, fileQuery.data?.original_name ?? '文件下载');
    } catch (error) {
      messageApi.error(extractErrorMessage(error, '文件下载失败。'));
    }
  };

  return (
    <div style={{ padding: 24, background: '#f5f7fb', minHeight: '100vh' }}>
      {messageContext}
      <Card
        variant="borderless"
        style={{
          borderRadius: 20,
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.08)',
        }}
      >
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 20 }} wrap>
          <Space direction="vertical" size={4}>
            <Space wrap>
              <Button onClick={() => navigate(-1)}>返回文件中心</Button>
              <Tag color={statusDisplay.color}>{statusDisplay.text}</Tag>
            </Space>
            <Typography.Title level={3} style={{ margin: 0 }}>
              {fileQuery.data?.original_name ?? '文档预览'}
            </Typography.Title>
            <Typography.Text type="secondary">
              在线只读预览当前文档，支持 PDF 直览与 Office 文档转换后预览。
            </Typography.Text>
          </Space>
          <Space>
            {fileId ? <Button onClick={() => void handleDownload()}>下载文件</Button> : null}
            {canRetry ? (
              <Button type="primary" loading={retryMutation.isPending} onClick={() => retryMutation.mutate()}>
                重试预览
              </Button>
            ) : null}
          </Space>
        </Space>

        {previewQuery.isLoading ? (
          <Space style={{ marginBottom: 12 }}>
            <Spin size="small" />
            <Typography.Text type="secondary">正在加载预览状态...</Typography.Text>
          </Space>
        ) : null}
        {previewQuery.isError ? <Alert type="error" showIcon message="预览信息加载失败，请稍后重试。" style={{ marginBottom: 12 }} /> : null}

        {previewContentQuery.isLoading ? (
          <Space style={{ marginBottom: 12 }}>
            <Spin size="small" />
            <Typography.Text type="secondary">正在加载预览内容...</Typography.Text>
          </Space>
        ) : null}
        {previewContentQuery.isError ? <Alert type="error" showIcon message="预览内容加载失败，请刷新页面后重试。" style={{ marginBottom: 12 }} /> : null}

        {previewData?.preview_status === 'ready' && previewContentQuery.data ? (
          <iframe
            title="preview-document"
            src={previewContentQuery.data}
            style={{ width: '100%', height: '75vh', border: 0, borderRadius: 12, background: '#fff' }}
          />
        ) : null}

        {previewData?.preview_status === 'pending' || previewData?.preview_status === 'processing' ? (
          <Result
            status="info"
            title="文档正在生成预览"
            subTitle="系统会自动刷新当前页面，转换完成后将自动展示可预览内容。"
          />
        ) : null}

        {previewData?.preview_status === 'failed' ? (
          <Result
            status="error"
            title="预览生成失败"
            subTitle={previewData.preview_error ?? '转换服务返回未知错误，请稍后重试。'}
            extra={
              canRetry ? (
                <Button type="primary" loading={retryMutation.isPending} onClick={() => retryMutation.mutate()}>
                  重新发起预览
                </Button>
              ) : null
            }
          />
        ) : null}

        {previewData?.preview_status === 'none' ? (
          <Result
            status="warning"
            title="当前文件暂不支持在线预览"
            subTitle="你可以先下载文件，再使用本地软件打开查看。"
          />
        ) : null}
      </Card>
    </div>
  );
}
