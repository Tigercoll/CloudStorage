import { CheckCircleOutlined, DatabaseOutlined, PlusOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Form, Input, Modal, Popconfirm, Space, Table, Tag, Typography, message } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import { apiClient } from '../../shared/api/client';
import { EnterpriseMetricGrid, EnterprisePageHeader, EnterpriseSection } from '../../shared/components/EnterprisePage';

type StorageDirectoryRow = {
  id: string;
  name: string;
  absolute_path: string;
  status: string;
  is_current: boolean;
  is_writable?: boolean | null;
  last_check_at?: string | null;
  last_error?: string | null;
  used_file_count?: number;
};

type StorageDirectoriesState = {
  storageBackendMode: string;
  hasCurrentDirectory: boolean;
  directories: StorageDirectoryRow[];
};

type StorageDirectoryFormValues = {
  name: string;
  absolute_path: string;
};

function getApiErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }

  return (error as { response?: { data?: { error?: { code?: string } } } }).response?.data?.error?.code;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return fallback;
  }

  return (error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? fallback;
}

function normalizeStorageDirectory(item: unknown): StorageDirectoryRow | null {
  if (!item || typeof item !== 'object') {
    return null;
  }

  const value = item as Record<string, unknown>;
  if (typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.absolute_path !== 'string') {
    return null;
  }

  return {
    id: value.id,
    name: value.name,
    absolute_path: value.absolute_path,
    status: typeof value.status === 'string' ? value.status : 'active',
    is_current: Boolean(value.is_current),
    is_writable: typeof value.is_writable === 'boolean' ? value.is_writable : null,
    last_check_at: typeof value.last_check_at === 'string' ? value.last_check_at : null,
    last_error: typeof value.last_error === 'string' ? value.last_error : null,
    used_file_count: typeof value.used_file_count === 'number' ? value.used_file_count : 0,
  };
}

function parseStorageDirectories(payload: unknown): StorageDirectoriesState {
  if (Array.isArray(payload)) {
    const directories = payload
      .map((item) => normalizeStorageDirectory(item))
      .filter((item): item is StorageDirectoryRow => Boolean(item));
    return {
      storageBackendMode: 'managed_local',
      hasCurrentDirectory: directories.some((item) => item.is_current),
      directories,
    };
  }

  if (payload && typeof payload === 'object') {
    const value = payload as {
      storage_backend_mode?: unknown;
      has_current_directory?: unknown;
      directories?: unknown;
    };
    const directories = Array.isArray(value.directories)
      ? value.directories
          .map((item) => normalizeStorageDirectory(item))
          .filter((item): item is StorageDirectoryRow => Boolean(item))
      : [];
    const storageBackendMode = typeof value.storage_backend_mode === 'string' ? value.storage_backend_mode : 'managed_local';
    const hasCurrentDirectory = typeof value.has_current_directory === 'boolean'
      ? value.has_current_directory
      : directories.some((item) => item.is_current);

    return { storageBackendMode, hasCurrentDirectory, directories };
  }

  return { storageBackendMode: 'managed_local', hasCurrentDirectory: false, directories: [] };
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return '—';
  }
  return dayjs(value).format('YYYY-MM-DD HH:mm');
}

export function StorageManagementPage() {
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<StorageDirectoryRow | null>(null);
  const [createForm] = Form.useForm<StorageDirectoryFormValues>();
  const [editForm] = Form.useForm<StorageDirectoryFormValues>();

  const storageQuery = useQuery({
    queryKey: ['admin-storage-directories'],
    queryFn: async () => {
      try {
        const response = await apiClient.get('/api/v1/admin/storage-directories');
        return parseStorageDirectories(response.data?.data);
      } catch (error) {
        if (getApiErrorCode(error) === 'STORAGE_MODE_DISABLED') {
          return { storageBackendMode: 'fixed_local', hasCurrentDirectory: false, directories: [] } as StorageDirectoriesState;
        }
        throw error;
      }
    },
  });

  const refreshDirectories = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-storage-directories'] });
  };

  const createMutation = useMutation({
    mutationFn: async (values: StorageDirectoryFormValues) => apiClient.post('/api/v1/admin/storage-directories', values),
    onSuccess: async () => {
      await refreshDirectories();
      setCreateOpen(false);
      createForm.resetFields();
      messageApi.success('存储目录创建成功');
    },
    onError: (error) => {
      messageApi.error(getApiErrorMessage(error, '创建存储目录失败'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (values: StorageDirectoryFormValues) => {
      if (!editingRow) {
        return null;
      }
      return apiClient.patch(`/api/v1/admin/storage-directories/${editingRow.id}`, values);
    },
    onSuccess: async () => {
      await refreshDirectories();
      setEditOpen(false);
      setEditingRow(null);
      messageApi.success('存储目录已更新');
    },
    onError: (error) => {
      messageApi.error(getApiErrorMessage(error, '更新存储目录失败'));
    },
  });

  const activateMutation = useMutation({
    mutationFn: async (directoryId: string) => apiClient.post(`/api/v1/admin/storage-directories/${directoryId}/activate`),
    onSuccess: async () => {
      await refreshDirectories();
      messageApi.success('已切换为当前目录');
    },
    onError: (error) => {
      messageApi.error(getApiErrorMessage(error, '切换当前目录失败'));
    },
  });

  const checkMutation = useMutation({
    mutationFn: async (directoryId: string) => apiClient.post(`/api/v1/admin/storage-directories/${directoryId}/check`),
    onSuccess: async () => {
      await refreshDirectories();
      messageApi.success('目录检测完成');
    },
    onError: (error) => {
      messageApi.error(getApiErrorMessage(error, '目录检测失败'));
    },
  });

  const disableMutation = useMutation({
    mutationFn: async (directoryId: string) => apiClient.post(`/api/v1/admin/storage-directories/${directoryId}/disable`),
    onSuccess: async () => {
      await refreshDirectories();
      messageApi.success('目录已禁用');
    },
    onError: (error) => {
      messageApi.error(getApiErrorMessage(error, '禁用目录失败'));
    },
  });

  const storageState = storageQuery.data ?? { storageBackendMode: 'managed_local', hasCurrentDirectory: false, directories: [] };
  const isManagedMode = storageState.storageBackendMode === 'managed_local';
  const metrics = useMemo(() => {
    const total = storageState.directories.length;
    const active = storageState.directories.filter((item) => item.status === 'active').length;
    const disabled = storageState.directories.filter((item) => item.status === 'disabled').length;
    const writable = storageState.directories.filter((item) => item.is_writable).length;
    return { total, active, disabled, writable };
  }, [storageState.directories]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {messageContext}
      <EnterprisePageHeader
        eyebrow="存储目录"
        title="本地存储目录"
        subtitle="管理本地存储目录，支持新增、编辑、切换当前目录与可写性检测。"
        tags={<><Tag color="blue">managed_local</Tag><Tag color="cyan">本地目录</Tag></>}
        extra={
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => void refreshDirectories()}>刷新</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)} disabled={!isManagedMode}>新增目录</Button>
          </Space>
        }
      />
      <EnterpriseMetricGrid items={[
        { label: '目录总数', value: String(metrics.total), hint: '已登记的存储目录', accent: 'rgba(21,94,239,0.10)' },
        { label: '启用目录', value: String(metrics.active), hint: '可作为存储目标', accent: 'rgba(15,159,110,0.08)' },
        { label: '禁用目录', value: String(metrics.disabled), hint: '仅保留历史绑定', accent: 'rgba(148,163,184,0.12)' },
        { label: '可写目录', value: String(metrics.writable), hint: '最近检测结果可写', accent: 'rgba(56,189,248,0.14)' },
      ]} />
      {!isManagedMode ? (
        <Alert type="info" showIcon message="当前运行模式为 fixed_local，暂不支持后台存储目录管理。" />
      ) : null}
      {isManagedMode && !storageState.hasCurrentDirectory ? (
        <Alert type="warning" showIcon message="尚未配置当前生效目录" description="请先新增目录并设为当前目录，否则上传功能将不可用。" />
      ) : null}
      <EnterpriseSection
        title="目录列表"
        description="仅显示目录名称，绝对路径可在新增或编辑弹窗中维护。"
        extra={<Typography.Text type="secondary">当前模式：{storageState.storageBackendMode}</Typography.Text>}
      >
        {storageQuery.isError ? <Alert type="error" showIcon message="存储目录加载失败，请稍后重试。" style={{ marginBottom: 16 }} /> : null}
        <Table
          rowKey="id"
          loading={storageQuery.isLoading}
          dataSource={storageState.directories}
          locale={{ emptyText: <Empty description="暂无存储目录" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          scroll={{ x: 1100 }}
          columns={[
            { title: '目录', dataIndex: 'name' },
            {
              title: '状态',
              dataIndex: 'status',
              render: (status: string) => <Tag color={status === 'active' ? 'success' : 'default'}>{status === 'active' ? '启用' : '禁用'}</Tag>,
            },
            {
              title: '当前生效',
              dataIndex: 'is_current',
              render: (isCurrent: boolean) => (
                isCurrent ? <Tag icon={<CheckCircleOutlined />} color="processing">当前目录</Tag> : <Tag>否</Tag>
              ),
            },
            {
              title: '可写状态',
              dataIndex: 'is_writable',
              render: (isWritable: boolean | null | undefined) => {
                if (isWritable === true) return <Tag color="success">可写</Tag>;
                if (isWritable === false) return <Tag color="error">不可写</Tag>;
                return <Tag>未检测</Tag>;
              },
            },
            { title: '最近检测', dataIndex: 'last_check_at', render: formatDateTime },
            { title: '最近错误', dataIndex: 'last_error', render: (value: string | null | undefined) => value ?? '—' },
            {
              title: '操作',
              key: 'actions',
              render: (_: unknown, row: StorageDirectoryRow) => (
                <Space wrap>
                  <Button
                    size="small"
                    icon={<DatabaseOutlined />}
                    disabled={row.is_current || row.status !== 'active'}
                    loading={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(row.id)}
                  >
                    设为当前
                  </Button>
                  <Button size="small" icon={<ReloadOutlined />} loading={checkMutation.isPending} onClick={() => checkMutation.mutate(row.id)}>检测</Button>
                  <Button
                    size="small"
                    autoInsertSpace={false}
                    onClick={() => {
                      setEditingRow(row);
                      editForm.setFieldsValue({ name: row.name, absolute_path: row.absolute_path });
                      setEditOpen(true);
                    }}
                  >
                    编辑
                  </Button>
                  <Popconfirm
                    title="确认禁用该目录吗？"
                    description="禁用后不会再接收新上传。"
                    okText="确认禁用"
                    cancelText="取消"
                    onConfirm={() => disableMutation.mutate(row.id)}
                    disabled={row.is_current || row.status === 'disabled'}
                  >
                    <Button
                      size="small"
                      danger
                      icon={<StopOutlined />}
                      disabled={row.is_current || row.status === 'disabled'}
                      loading={disableMutation.isPending}
                    >
                      禁用
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </EnterpriseSection>

      <Modal
        title="新增存储目录"
        open={createOpen}
        okText="创建目录"
        cancelText="取消"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => {
          void createForm.validateFields().then((values) => createMutation.mutate(values));
        }}
      >
        <Form form={createForm} layout="vertical">
          <Form.Item label="目录名称" name="name" rules={[{ required: true, message: '请输入目录名称' }]}>
            <Input maxLength={128} placeholder="例如：本地盘A" />
          </Form.Item>
          <Form.Item label="绝对路径" name="absolute_path" rules={[{ required: true, message: '请输入绝对路径' }]}>
            <Input placeholder="例如：D:\\CloudStorageData" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingRow ? `编辑目录：${editingRow.name}` : '编辑目录'}
        open={editOpen}
        okText="保存"
        cancelText="取消"
        confirmLoading={updateMutation.isPending}
        onCancel={() => {
          setEditOpen(false);
          setEditingRow(null);
        }}
        onOk={() => {
          void editForm.validateFields().then((values) => updateMutation.mutate(values));
        }}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          {(editingRow?.used_file_count ?? 0) > 0 ? (
            <Alert type="warning" showIcon message="保存后将创建新的存储目录并切换为当前目录" />
          ) : null}
          <Form form={editForm} layout="vertical">
            <Form.Item label="目录名称" name="name" rules={[{ required: true, message: '请输入目录名称' }]}>
              <Input maxLength={128} />
            </Form.Item>
            <Form.Item label="绝对路径" name="absolute_path" rules={[{ required: true, message: '请输入绝对路径' }]}>
              <Input />
            </Form.Item>
          </Form>
        </Space>
      </Modal>
    </div>
  );
}
