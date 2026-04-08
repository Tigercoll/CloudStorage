import {
  ArrowLeftOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  HomeOutlined,
  LogoutOutlined,
  PlusOutlined,
  ReloadOutlined,
  SettingOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Breadcrumb,
  Button,
  Card,
  Descriptions,
  Empty,
  Form,
  Input,
  Layout,
  Menu,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { DataNode } from 'antd/es/tree';
import { Tree } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { apiClient, getApiErrorCode } from '../../shared/api/client';
import { downloadProtectedFile } from '../../shared/api/fileTransfers';
import { uploadFileInChunks } from '../../shared/api/uploads';

const { Sider, Header, Content } = Layout;

type DirectoryNode = {
  id: string;
  name: string;
  children?: DirectoryNode[];
};

type DirectoryPermissions = {
  can_list?: boolean;
  can_read?: boolean;
  can_upload?: boolean;
  can_download?: boolean;
  can_manage?: boolean;
};

type DirectoryChildrenResponse = {
  breadcrumb: Array<{ id: string; name: string }>;
  permissions: DirectoryPermissions;
  directories: Array<{ id: string; name: string }>;
  files: Array<{ id: string; name: string; extension: string; size_bytes: number; preview_status: string; updated_at: string }>;
};

type SearchResult = {
  id: string;
  type: 'directory' | 'file';
  name: string;
  directory_id?: string;
  preview_status?: string;
};

type RowRecord = {
  key: string;
  id: string;
  kind: 'directory' | 'file';
  name: string;
  type: string;
  size: string;
  preview_status: string;
  directory_id?: string;
  updated_at?: string;
};

type StorageRuntimeState = {
  storageBackendMode: 'fixed_local' | 'managed_local';
  hasCurrentDirectory: boolean;
};

const PERMISSION_LABELS: Record<keyof DirectoryPermissions, string> = {
  can_list: '可见',
  can_read: '查看',
  can_upload: '上传',
  can_download: '下载',
  can_manage: '管理',
};

function toTreeData(nodes: DirectoryNode[]): DataNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: node.name,
    children: node.children ? toTreeData(node.children) : undefined,
  }));
}

function flattenDirectoryTree(nodes: DirectoryNode[], acc: Array<{ id: string; name: string }>, prefix = '') {
  for (const node of nodes) {
    const fullName = prefix ? `${prefix} / ${node.name}` : node.name;
    acc.push({ id: node.id, name: fullName });
    if (node.children?.length) {
      flattenDirectoryTree(node.children, acc, fullName);
    }
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(value?: string | null) {
  if (!value) return '—';
  return dayjs(value).format('YYYY-MM-DD HH:mm');
}

function extractErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const maybeResponse = (error as { response?: { data?: { error?: { message?: string } } } }).response;
    const msg = maybeResponse?.data?.error?.message;
    if (msg) return msg;
  }
  return fallback;
}

function getPreviewStatusMeta(status: string) {
  switch (status) {
    case 'ready':
      return { color: 'success', label: '可预览' };
    case 'pending':
      return { color: 'gold', label: '待转换' };
    case 'processing':
      return { color: 'processing', label: '转换中' };
    case 'failed':
      return { color: 'error', label: '转换失败' };
    case 'none':
      return { color: 'default', label: '不支持预览' };
    case '-':
      return { color: 'default', label: '—' };
    default:
      return { color: 'default', label: status || '未知' };
  }
}

function getPermissionTags(permissions: DirectoryPermissions) {
  return (Object.entries(PERMISSION_LABELS) as Array<[keyof DirectoryPermissions, string]>)
    .filter(([key]) => Boolean(permissions[key]))
    .map(([, label]) => label);
}

function parseStorageRuntimeState(payload: unknown): StorageRuntimeState {
  if (Array.isArray(payload)) {
    const hasCurrentDirectory = payload.some((item) => Boolean(
      item
      && typeof item === 'object'
      && 'is_current' in item
      && (item as { is_current?: unknown }).is_current,
    ));
    return { storageBackendMode: 'managed_local', hasCurrentDirectory };
  }

  if (payload && typeof payload === 'object') {
    const value = payload as {
      storage_backend_mode?: unknown;
      has_current_directory?: unknown;
      directories?: unknown;
    };
    const storageBackendMode = value.storage_backend_mode === 'fixed_local' ? 'fixed_local' : 'managed_local';
    const hasCurrentDirectory = typeof value.has_current_directory === 'boolean'
      ? value.has_current_directory
      : Array.isArray(value.directories)
        ? value.directories.some((item) => Boolean(
          item
          && typeof item === 'object'
          && 'is_current' in item
          && (item as { is_current?: unknown }).is_current,
        ))
        : false;
    return { storageBackendMode, hasCurrentDirectory };
  }

  return { storageBackendMode: 'managed_local', hasCurrentDirectory: false };
}

function InfoHero({ title, subtitle, extra }: { title: string; subtitle: string; extra?: ReactNode }) {
  return (
    <Card
      style={{
        borderRadius: 20,
        border: 'none',
        background: 'linear-gradient(135deg, #e8f1ff 0%, #f8fbff 60%, #ffffff 100%)',
        boxShadow: '0 16px 40px rgba(29, 78, 216, 0.08)',
      }}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <div>
            <Typography.Text style={{ color: '#1d4ed8', fontWeight: 700 }}>文件中心</Typography.Text>
            <Typography.Title level={3} style={{ margin: '8px 0 0' }}>{title}</Typography.Title>
          </div>
          {extra}
        </Space>
        <Typography.Paragraph type="secondary" style={{ margin: 0, lineHeight: 1.8 }}>{subtitle}</Typography.Paragraph>
      </Space>
    </Card>
  );
}

function MetricCards({ items }: { items: Array<{ label: string; value: string; hint: string }> }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
      {items.map((item) => (
        <Card key={item.label} style={{ borderRadius: 18 }}>
          <Typography.Text type="secondary">{item.label}</Typography.Text>
          <Typography.Title level={4} style={{ margin: '8px 0 4px' }}>{item.value}</Typography.Title>
          <Typography.Text type="secondary">{item.hint}</Typography.Text>
        </Card>
      ))}
    </div>
  );
}

export function FileCenterPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const { directoryId } = useParams();
  const [searchInput, setSearchInput] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [activeRecord, setActiveRecord] = useState<RowRecord | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [folderForm] = Form.useForm<{ name: string }>();
  const [renameForm] = Form.useForm<{ name: string }>();
  const [moveForm] = Form.useForm<{ target_directory_id: string }>();
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const treeQuery = useQuery({
    queryKey: ['directory-tree'],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/directories/tree');
      return response.data.data as DirectoryNode[];
    },
  });

  const selectedDirectoryId = directoryId ?? treeQuery.data?.[0]?.id;

  const childrenQuery = useQuery({
    queryKey: ['directory-children', selectedDirectoryId],
    enabled: Boolean(selectedDirectoryId),
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/directories/${selectedDirectoryId}/children`);
      return response.data.data as DirectoryChildrenResponse;
    },
  });

  const searchQuery = useQuery({
    queryKey: ['search', searchKeyword, selectedDirectoryId],
    enabled: Boolean(searchKeyword.trim()),
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/search', {
        params: {
          q: searchKeyword.trim(),
          type: 'all',
          directory_id: selectedDirectoryId,
        },
      });
      return response.data.data as SearchResult[];
    },
  });

  const invalidateFiles = async () => {
    await queryClient.invalidateQueries({ queryKey: ['directory-children'] });
    await queryClient.invalidateQueries({ queryKey: ['directory-tree'] });
    await queryClient.invalidateQueries({ queryKey: ['search'] });
  };

  const createFolderMutation = useMutation({
    mutationFn: async (name: string) => {
      await apiClient.post('/api/v1/directories', { parent_id: selectedDirectoryId ?? null, name });
    },
    onSuccess: async () => {
      await invalidateFiles();
      setCreateFolderOpen(false);
      folderForm.resetFields();
      messageApi.success('目录已创建。');
    },
    onError: (error) => {
      messageApi.error(extractErrorMessage(error, '创建目录失败。'));
    },
  });

  const storageRuntimeQuery = useQuery({
    queryKey: ['file-center-storage-runtime', auth.user?.id],
    enabled: auth.isAdmin,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const response = await apiClient.get('/api/v1/admin/storage-directories');
        return parseStorageRuntimeState(response.data?.data);
      } catch (error) {
        if (getApiErrorCode(error) === 'STORAGE_MODE_DISABLED') {
          return { storageBackendMode: 'fixed_local', hasCurrentDirectory: true } as StorageRuntimeState;
        }
        throw error;
      }
    },
  });

  const renameMutation = useMutation({
    mutationFn: async ({ record, name }: { record: RowRecord; name: string }) => {
      if (record.kind === 'directory') {
        await apiClient.patch(`/api/v1/directories/${record.id}`, { name });
      } else {
        await apiClient.patch(`/api/v1/files/${record.id}`, { original_name: name });
      }
    },
    onSuccess: async () => {
      await invalidateFiles();
      setRenameOpen(false);
      setActiveRecord(null);
      renameForm.resetFields();
      messageApi.success('重命名成功。');
    },
    onError: (error) => {
      messageApi.error(extractErrorMessage(error, '重命名失败。'));
    },
  });

  const moveMutation = useMutation({
    mutationFn: async ({ record, targetDirectoryId }: { record: RowRecord; targetDirectoryId: string }) => {
      if (record.kind === 'directory') {
        await apiClient.post(`/api/v1/directories/${record.id}/move`, { target_parent_id: targetDirectoryId });
      } else {
        await apiClient.post(`/api/v1/files/${record.id}/move`, { target_directory_id: targetDirectoryId });
      }
    },
    onSuccess: async () => {
      await invalidateFiles();
      setMoveOpen(false);
      setActiveRecord(null);
      moveForm.resetFields();
      messageApi.success('移动成功。');
    },
    onError: (error) => {
      messageApi.error(extractErrorMessage(error, '移动失败。'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (record: RowRecord) => {
      if (record.kind === 'directory') {
        await apiClient.delete(`/api/v1/directories/${record.id}`);
      } else {
        await apiClient.delete(`/api/v1/files/${record.id}`);
      }
    },
    onSuccess: async () => {
      await invalidateFiles();
      messageApi.success('已移入回收站。');
    },
    onError: (error) => {
      messageApi.error(extractErrorMessage(error, '删除失败。'));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedDirectoryId) throw new Error('未选择目标目录。');
      setUploadingFileName(file.name);
      setUploadPercent(0);
      await uploadFileInChunks({
        directoryId: selectedDirectoryId,
        file,
        onProgress: (percent) => setUploadPercent(percent),
      });
    },
    onSuccess: async () => {
      setUploadingFileName(null);
      setUploadPercent(0);
      await invalidateFiles();
      messageApi.success('文件上传完成。');
    },
    onError: (error) => {
      setUploadingFileName(null);
      setUploadPercent(0);
      messageApi.error(extractErrorMessage(error, '文件上传失败。'));
    },
  });

  const currentPermissions = childrenQuery.data?.permissions ?? {};
  const permissionTags = getPermissionTags(currentPermissions);
  const isSearchMode = Boolean(searchKeyword.trim());
  const storageRuntimeState = storageRuntimeQuery.data;
  const uploadDisabledByStorage = Boolean(
    auth.isAdmin
      && storageRuntimeState?.storageBackendMode === 'managed_local'
      && !storageRuntimeState?.hasCurrentDirectory,
  );

  const directoryOptions = useMemo(() => {
    const list: Array<{ id: string; name: string }> = [];
    flattenDirectoryTree(treeQuery.data ?? [], list);
    return list;
  }, [treeQuery.data]);

  const tableData = useMemo<RowRecord[]>(() => {
    if (isSearchMode) {
      return (searchQuery.data ?? []).map((item) => item.type === 'directory'
        ? { key: `directory-${item.id}`, id: item.id, kind: 'directory', name: item.name, type: '目录', size: '—', preview_status: '-' }
        : { key: `file-${item.id}`, id: item.id, kind: 'file', name: item.name, type: '文件', size: '—', preview_status: item.preview_status ?? '-', directory_id: item.directory_id });
    }

    const directories = (childrenQuery.data?.directories ?? []).map((item) => ({
      key: `directory-${item.id}`,
      id: item.id,
      kind: 'directory' as const,
      name: item.name,
      type: '目录',
      size: '—',
      preview_status: '-',
    }));
    const files = (childrenQuery.data?.files ?? []).map((item) => ({
      key: `file-${item.id}`,
      id: item.id,
      kind: 'file' as const,
      name: item.name,
      type: item.extension.toUpperCase(),
      size: formatBytes(item.size_bytes),
      preview_status: item.preview_status,
      directory_id: selectedDirectoryId,
      updated_at: item.updated_at,
    }));
    return [...directories, ...files];
  }, [childrenQuery.data, isSearchMode, searchQuery.data, selectedDirectoryId]);

  const headerTitle = isSearchMode
    ? '搜索结果'
    : childrenQuery.data?.breadcrumb[childrenQuery.data.breadcrumb.length - 1]?.name ?? '请选择目录';
  const headerSubtitle = isSearchMode ? `当前正在查看关键词“${searchKeyword}”的搜索结果。` : '浏览团队共享文档、上传文件并执行预览、下载、移动等操作。';

  const openRenameModal = (record: RowRecord) => {
    setActiveRecord(record);
    renameForm.setFieldsValue({ name: record.name });
    setRenameOpen(true);
  };

  const openMoveModal = (record: RowRecord) => {
    setActiveRecord(record);
    setMoveOpen(true);
  };

  const handleDownload = async (record: RowRecord) => {
    try {
      await downloadProtectedFile(`/api/v1/files/${record.id}/download`, record.name);
    } catch (error) {
      messageApi.error(extractErrorMessage(error, '下载失败。'));
    }
  };

  const columns = useMemo(() => [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (value: string, record: RowRecord) => (
        <Space>
          <Avatar size="small" style={{ background: record.kind === 'directory' ? '#e0f2fe' : '#e8eefc', color: '#155eef' }} icon={record.kind === 'directory' ? <FolderOpenOutlined /> : <FileSearchOutlined />} />
          <Typography.Text strong>{value}</Typography.Text>
        </Space>
      ),
    },
    { title: '类型', dataIndex: 'type', key: 'type' },
    { title: '大小', dataIndex: 'size', key: 'size' },
    {
      title: '预览状态',
      dataIndex: 'preview_status',
      key: 'preview_status',
      render: (value: string) => {
        const meta = getPreviewStatusMeta(value);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at', render: (value?: string) => formatDateTime(value) },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: RowRecord) => (
        <Space wrap>
          {record.kind === 'directory' ? <Button size="small" onClick={() => navigate(`/app/files/${record.id}`)}>进入</Button> : <Button size="small" onClick={() => navigate(`/app/files/${record.id}/preview`)}>预览</Button>}
          {record.kind === 'file' ? <Button size="small" icon={<DownloadOutlined />} disabled={!currentPermissions.can_download && !isSearchMode} onClick={() => void handleDownload(record)}>下载</Button> : null}
          <Button size="small" icon={<EditOutlined />} disabled={!currentPermissions.can_manage && !isSearchMode} onClick={() => openRenameModal(record)}>重命名</Button>
          <Button size="small" icon={<FolderOpenOutlined />} disabled={!currentPermissions.can_manage && !isSearchMode} onClick={() => openMoveModal(record)}>移动</Button>
          <Popconfirm title="确认删除该项目吗？" description="删除后可在管理后台回收站中恢复。" okText="确认删除" cancelText="取消" onConfirm={() => deleteMutation.mutate(record)}>
            <Button size="small" danger icon={<DeleteOutlined />} disabled={!currentPermissions.can_manage && !isSearchMode}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ], [currentPermissions.can_download, currentPermissions.can_manage, deleteMutation, isSearchMode, navigate]);

  return (
    <Layout style={{ minHeight: 'calc(100vh - 72px)', background: '#f3f6fb' }}>
      {messageContext}
      <Sider width={300} theme="light" style={{ background: '#f3f6fb', padding: 24, borderRight: '1px solid #e5ebf5' }}>
        <Card style={{ borderRadius: 20, height: '100%' }}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>目录导航</Typography.Title>
              <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>选择你有权限访问的目录，快速进入共享文档空间。</Typography.Paragraph>
            </div>
            {treeQuery.isError ? <Alert type="error" message="目录树加载失败，请稍后重试。" showIcon /> : null}
            {treeQuery.data?.length ? (
              <Tree
                treeData={toTreeData(treeQuery.data ?? [])}
                selectedKeys={selectedDirectoryId ? [selectedDirectoryId] : []}
                onSelect={(keys) => {
                  const nextId = keys[0] as string | undefined;
                  if (nextId) {
                    setSearchKeyword('');
                    setSearchInput('');
                    navigate(`/app/files/${nextId}`);
                  }
                }}
              />
            ) : treeQuery.isLoading ? (
              <Typography.Text type="secondary">正在加载目录...</Typography.Text>
            ) : (
              <Empty description="暂无可访问目录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Space>
        </Card>
      </Sider>
      <Content style={{ padding: 24 }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <InfoHero title={headerTitle} subtitle={headerSubtitle} extra={<Space wrap><Tag color="blue">企业文档协作</Tag><Tag color={isSearchMode ? 'gold' : 'success'}>{isSearchMode ? '搜索模式' : '目录模式'}</Tag></Space>} />

          <MetricCards
            items={[
              { label: '当前空间', value: headerTitle, hint: selectedDirectoryId ? '基于当前目录进行操作' : '等待选择目录' },
              { label: '子目录数', value: isSearchMode ? '—' : String(childrenQuery.data?.directories.length ?? 0), hint: '当前可见的下级目录数量' },
              { label: '文件数', value: isSearchMode ? String(searchQuery.data?.length ?? 0) : String(childrenQuery.data?.files.length ?? 0), hint: isSearchMode ? '当前搜索返回结果' : '当前目录中的文件数' },
              { label: '权限摘要', value: permissionTags.join(' / ') || '暂无权限', hint: '根据目录授权实时显示' },
            ]}
          />

          {childrenQuery.data?.breadcrumb?.length ? (
            <Card style={{ borderRadius: 18 }}>
              <Typography.Text type="secondary">当前路径</Typography.Text>
              <div style={{ marginTop: 12 }}>
                <Breadcrumb items={(childrenQuery.data?.breadcrumb ?? []).map((item) => ({ title: <span style={{ cursor: 'pointer' }} onClick={() => navigate(`/app/files/${item.id}`)}>{item.name}</span> }))} />
              </div>
            </Card>
          ) : null}

          {permissionTags.length > 0 ? <Alert type="info" showIcon message="当前目录权限" description={<Space wrap>{permissionTags.map((tag) => <Tag color="blue" key={tag}>{tag}</Tag>)}</Space>} /> : null}
          {isSearchMode ? <Alert type="warning" showIcon message="正在查看搜索结果" description="搜索范围限定在当前目录及其有权限访问的范围内。" /> : null}

          {uploadDisabledByStorage ? <Alert type="warning" showIcon message="请先在管理后台配置本地存储目录" /> : null}

          {uploadingFileName ? (
            <Card style={{ borderRadius: 18 }}>
              <Typography.Text strong>{`正在上传：${uploadingFileName}`}</Typography.Text>
              <Progress percent={uploadPercent} size="small" style={{ marginTop: 12 }} />
            </Card>
          ) : null}

          <Card
            title={isSearchMode ? '搜索结果' : '目录内容'}
            style={{ borderRadius: 18 }}
            extra={
              <Space wrap>
                <Button type="primary" icon={<UploadOutlined />} disabled={!selectedDirectoryId || !currentPermissions.can_upload || uploadMutation.isPending || uploadDisabledByStorage} onClick={() => uploadInputRef.current?.click()}>上传文件</Button>
                <input ref={uploadInputRef} hidden type="file" onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadMutation.mutate(file); event.currentTarget.value = ''; }} />
                <Button icon={<PlusOutlined />} disabled={!selectedDirectoryId || !currentPermissions.can_upload} onClick={() => setCreateFolderOpen(true)}>新建目录</Button>
                <Input.Search value={searchInput} placeholder="搜索当前目录范围内的文件或目录" allowClear enterButton={<FileSearchOutlined />} style={{ width: 320 }} onChange={(event) => setSearchInput(event.target.value)} onSearch={(value) => setSearchKeyword(value.trim())} />
                <Button icon={<ReloadOutlined />} onClick={() => void invalidateFiles()}>刷新列表</Button>
                {isSearchMode ? <Button onClick={() => { setSearchKeyword(''); setSearchInput(''); }}>清除搜索</Button> : null}
              </Space>
            }
          >
            <Descriptions size="small" column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="可上传">{currentPermissions.can_upload ? '是' : '否'}</Descriptions.Item>
              <Descriptions.Item label="可管理">{currentPermissions.can_manage ? '是' : '否'}</Descriptions.Item>
            </Descriptions>
            {childrenQuery.isError ? <Alert type="error" message="目录内容加载失败，请稍后重试。" showIcon style={{ marginBottom: 16 }} /> : null}
            {searchQuery.isError ? <Alert type="error" message="搜索失败，请稍后再试。" showIcon style={{ marginBottom: 16 }} /> : null}
            {(childrenQuery.isLoading || searchQuery.isFetching) && !tableData.length ? <Typography.Text type="secondary">正在加载数据...</Typography.Text> : null}
            <Table columns={columns} dataSource={tableData} pagination={false} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={isSearchMode ? '没有找到匹配结果' : '当前目录暂无内容'} /> }} scroll={{ x: 980 }} />
          </Card>
        </div>
      </Content>

      <Modal title="新建目录" open={createFolderOpen} okText="创建" cancelText="取消" confirmLoading={createFolderMutation.isPending} onCancel={() => setCreateFolderOpen(false)} onOk={() => void folderForm.validateFields().then((values) => createFolderMutation.mutate(values.name.trim()))}>
        <Form form={folderForm} layout="vertical">
          <Form.Item label="目录名称" name="name" rules={[{ required: true, message: '请输入目录名称。' }]}>
            <Input maxLength={255} placeholder="例如：项目资料" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title={activeRecord?.kind === 'directory' ? '重命名目录' : '重命名文件'} open={renameOpen} okText="保存" cancelText="取消" confirmLoading={renameMutation.isPending} onCancel={() => setRenameOpen(false)} onOk={() => { if (!activeRecord) return; void renameForm.validateFields().then((values) => renameMutation.mutate({ record: activeRecord, name: values.name.trim() })); }}>
        <Form form={renameForm} layout="vertical">
          <Form.Item label="新名称" name="name" rules={[{ required: true, message: '请输入新的名称。' }]}>
            <Input maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="移动到其他目录" open={moveOpen} okText="确认移动" cancelText="取消" confirmLoading={moveMutation.isPending} onCancel={() => setMoveOpen(false)} onOk={() => { if (!activeRecord) return; void moveForm.validateFields().then((values) => moveMutation.mutate({ record: activeRecord, targetDirectoryId: values.target_directory_id })); }}>
        <Form form={moveForm} layout="vertical">
          <Form.Item label="目标目录" name="target_directory_id" rules={[{ required: true, message: '请选择目标目录。' }]}>
            <Select showSearch placeholder="请选择目标目录" options={directoryOptions.map((option) => ({ label: option.name, value: option.id }))} filterOption={(input, option) => Boolean(option?.label?.toString().toLowerCase().includes(input.toLowerCase()))} />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

export function UserShell({ children, isAdmin, userName, onLogout }: { children: ReactNode; isAdmin: boolean; userName: string; onLogout: () => void }) {
  const navigate = useNavigate();
  return (
    <Layout style={{ minHeight: '100vh', background: '#f3f6fb' }}>
      <Header style={{ height: 72, padding: '0 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', borderBottom: '1px solid #e5ebf5' }}>
        <Space size={14}>
          <Avatar size={44} style={{ background: '#155eef' }} icon={<HomeOutlined />} />
          <Space direction="vertical" size={0}>
            <Typography.Title level={4} style={{ margin: 0 }}>CloudStorage 文档云</Typography.Title>
            <Typography.Text type="secondary">企业级文档存储、预览与权限协作平台</Typography.Text>
          </Space>
        </Space>
        <Space size={12}>
          {isAdmin ? <Button type="primary" icon={<SettingOutlined />} onClick={() => navigate('/admin/users')}>管理后台</Button> : null}
          <Card size="small" variant="borderless" style={{ borderRadius: 999, background: '#f5f8ff' }}><Space size={8}><Avatar size="small" icon={<UserOutlined />} /><span>{userName}</span></Space></Card>
          <Button icon={<LogoutOutlined />} onClick={onLogout}>退出登录</Button>
        </Space>
      </Header>
      {children}
    </Layout>
  );
}

export function AdminShell({ children, userName, onBack, onLogout }: { children: ReactNode; userName: string; onBack: () => void; onLogout: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <Layout style={{ minHeight: '100vh', background: '#f3f6fb' }}>
      <Sider width={248} style={{ background: '#081a36', padding: 16 }}>
        <Card variant="borderless" style={{ marginBottom: 16, borderRadius: 20, background: 'rgba(255,255,255,0.08)' }} styles={{ body: { padding: 18 } }}>
          <Space direction="vertical" size={6}>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)' }}>管理后台</Typography.Text>
            <Typography.Title level={4} style={{ margin: 0, color: '#ffffff' }}>CloudStorage 控制台</Typography.Title>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)' }}>集中管理用户、目录授权、日志审计与回收站。</Typography.Text>
          </Space>
        </Card>
        <Menu theme="dark" mode="inline" selectedKeys={[location.pathname]} style={{ background: 'transparent', borderInlineEnd: 'none' }} items={[{ key: '/admin/users', label: '用户管理', icon: <TeamOutlined /> }, { key: '/admin/permissions', label: '目录授权', icon: <FolderOpenOutlined /> }, { key: '/admin/logs', label: '操作日志', icon: <FileSearchOutlined /> }, { key: '/admin/recycle-bin', label: '回收站', icon: <DeleteOutlined /> }]} onClick={({ key }) => navigate(key)} />
      </Sider>
      <Layout>
        <Header style={{ background: '#ffffff', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e5ebf5' }}>
          <Space direction="vertical" size={0}><Typography.Text type="secondary">当前管理员</Typography.Text><Typography.Text strong>{userName}</Typography.Text></Space>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={onBack}>返回文件中心</Button>
            <Button icon={<LogoutOutlined />} onClick={onLogout}>退出登录</Button>
          </Space>
        </Header>
        <Content style={{ padding: 24, background: '#f3f6fb' }}>{children}</Content>
      </Layout>
    </Layout>
  );
}
