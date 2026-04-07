import {
  DeleteOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  HomeOutlined,
  SettingOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Layout, Menu, Space, Spin, Table, Tag, Tree, Typography } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../shared/api/client';

const { Sider, Header, Content } = Layout;

type DirectoryNode = {
  id: string;
  name: string;
  children?: DirectoryNode[];
};

type DirectoryChildrenResponse = {
  breadcrumb: Array<{ id: string; name: string }>;
  permissions: Record<string, boolean>;
  directories: Array<{ id: string; name: string }>;
  files: Array<{ id: string; name: string; extension: string; size_bytes: number; preview_status: string; updated_at: string }>;
};

function toTreeData(nodes: DirectoryNode[]): DataNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: node.name,
    children: node.children ? toTreeData(node.children) : undefined,
  }));
}

export function FileCenterPage() {
  const navigate = useNavigate();
  const { directoryId } = useParams();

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

  const columns = useMemo(
    () => [
      {
        title: 'Name',
        dataIndex: 'name',
        key: 'name',
      },
      {
        title: 'Type',
        dataIndex: 'type',
        key: 'type',
      },
      {
        title: 'Size',
        dataIndex: 'size',
        key: 'size',
      },
      {
        title: 'Preview',
        dataIndex: 'preview_status',
        key: 'preview_status',
        render: (value: string) => <Tag>{value}</Tag>,
      },
      {
        title: 'Action',
        key: 'action',
        render: (_: unknown, record: { kind: string; id: string; preview_status?: string }) => (
          <Space>
            {record.kind === 'file' ? (
              <Button size="small" onClick={() => navigate(`/app/files/${record.id}/preview`)}>
                Preview
              </Button>
            ) : (
              <Button size="small" onClick={() => navigate(`/app/files/${record.id}`)}>
                Open
              </Button>
            )}
          </Space>
        ),
      },
    ],
    [navigate],
  );

  const tableData = useMemo(() => {
    const directories = (childrenQuery.data?.directories ?? []).map((item) => ({
      key: item.id,
      id: item.id,
      name: item.name,
      type: 'Directory',
      size: '-',
      kind: 'directory',
      preview_status: '-',
    }));
    const files = (childrenQuery.data?.files ?? []).map((item) => ({
      key: item.id,
      id: item.id,
      name: item.name,
      type: item.extension.toUpperCase(),
      size: `${item.size_bytes} B`,
      kind: 'file',
      preview_status: item.preview_status,
    }));
    return [...directories, ...files];
  }, [childrenQuery.data]);

  return (
    <Layout style={{ minHeight: 'calc(100vh - 64px)', background: '#fff' }}>
      <Sider width={260} theme="light" style={{ borderRight: '1px solid #f0f0f0', padding: 16 }}>
        <Typography.Title level={4}>File Center</Typography.Title>
        {treeQuery.isLoading ? <Spin /> : null}
        {treeQuery.isError ? <Alert type="error" message="Failed to load directories." /> : null}
        {treeQuery.data ? (
          <Tree
            treeData={toTreeData(treeQuery.data)}
            selectedKeys={selectedDirectoryId ? [selectedDirectoryId] : []}
            onSelect={(keys) => {
              const nextId = keys[0] as string | undefined;
              if (nextId) {
                navigate(`/app/files/${nextId}`);
              }
            }}
          />
        ) : null}
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', borderBottom: '1px solid #f0f0f0' }}>
          <Space>
            <Button type="primary">Upload</Button>
            <Button>New Folder</Button>
            <Button icon={<FileSearchOutlined />}>Search</Button>
          </Space>
        </Header>
        <Content style={{ padding: 24 }}>
          <Card>
            <Typography.Title level={3}>File Center</Typography.Title>
            <Typography.Paragraph type="secondary">
              Browse shared folders, preview documents, and manage uploads.
            </Typography.Paragraph>
            <Space style={{ marginBottom: 16 }} wrap>
              {(childrenQuery.data?.breadcrumb ?? []).map((item) => (
                <Tag key={item.id}>{item.name}</Tag>
              ))}
            </Space>
            {childrenQuery.isLoading ? <Spin /> : null}
            {childrenQuery.isError ? <Alert type="error" message="Failed to load directory details." /> : null}
            <Table columns={columns} dataSource={tableData} pagination={false} />
          </Card>
        </Content>
      </Layout>
    </Layout>
  );
}

export function UserShell({ children, isAdmin, onLogout }: { children: React.ReactNode; isAdmin: boolean; onLogout: () => void }) {
  const navigate = useNavigate();
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff' }}>
        <Space>
          <HomeOutlined />
          <Typography.Text style={{ color: '#fff' }}>CloudStorage</Typography.Text>
        </Space>
        <Space>
          {isAdmin ? (
            <Button onClick={() => navigate('/admin/users')} icon={<SettingOutlined />}>
              Admin
            </Button>
          ) : null}
          <Button onClick={onLogout}>Logout</Button>
        </Space>
      </Header>
      {children}
    </Layout>
  );
}

export function AdminShell({ children, onBack, onLogout }: { children: React.ReactNode; onBack: () => void; onLogout: () => void }) {
  const navigate = useNavigate();
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={240} theme="light">
        <div style={{ padding: 24 }}>
          <Typography.Title level={4}>Admin Console</Typography.Title>
        </div>
        <Menu
          mode="inline"
          items={[
            { key: '/admin/users', label: 'User Management', icon: <TeamOutlined /> },
            { key: '/admin/permissions', label: 'Permission Management', icon: <FolderOpenOutlined /> },
            { key: '/admin/logs', label: 'Audit Logs', icon: <FileSearchOutlined /> },
            { key: '/admin/recycle-bin', label: 'Recycle Bin', icon: <DeleteOutlined /> },
          ]}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <Button onClick={onBack}>Back to Files</Button>
          <Button onClick={onLogout}>Logout</Button>
        </Header>
        <Content style={{ padding: 24 }}>{children}</Content>
      </Layout>
    </Layout>
  );
}
