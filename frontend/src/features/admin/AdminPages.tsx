import { Button, Card, Space, Table, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../shared/api/client';

export function UsersPage() {
  const query = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/admin/users');
      return response.data.data as Array<{ id: string; username: string; display_name: string; status: string; roles: string[] }>;
    },
  });

  return (
    <Card>
      <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          User Management
        </Typography.Title>
        <Button type="primary">Create User</Button>
      </Space>
      <Table
        rowKey="id"
        loading={query.isLoading}
        dataSource={query.data ?? []}
        columns={[
          { title: 'Username', dataIndex: 'username' },
          { title: 'Display Name', dataIndex: 'display_name' },
          { title: 'Roles', dataIndex: 'roles', render: (roles: string[]) => roles.join(', ') },
          { title: 'Status', dataIndex: 'status' },
        ]}
      />
    </Card>
  );
}

export function PermissionsPage() {
  const query = useQuery({
    queryKey: ['admin-tree'],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/directories/tree');
      return response.data.data as Array<{ id: string; name: string }>;
    },
  });

  return (
    <Card>
      <Typography.Title level={3}>Permission Management</Typography.Title>
      <Typography.Paragraph type="secondary">
        Assign directory permissions to users or roles from the admin console.
      </Typography.Paragraph>
      <Table rowKey="id" loading={query.isLoading} dataSource={query.data ?? []} columns={[{ title: 'Directory', dataIndex: 'name' }]} pagination={false} />
    </Card>
  );
}

export function LogsPage() {
  const query = useQuery({
    queryKey: ['admin-logs'],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/admin/logs');
      return response.data.data as Array<{ id: number; action: string; target_type: string; result: string; created_at: string }>;
    },
  });

  return (
    <Card>
      <Typography.Title level={3}>Audit Logs</Typography.Title>
      <Table
        rowKey="id"
        loading={query.isLoading}
        dataSource={query.data ?? []}
        columns={[
          { title: 'Action', dataIndex: 'action' },
          { title: 'Target Type', dataIndex: 'target_type' },
          { title: 'Result', dataIndex: 'result' },
          { title: 'Created At', dataIndex: 'created_at' },
        ]}
      />
    </Card>
  );
}

export function RecycleBinPage() {
  const query = useQuery({
    queryKey: ['admin-recycle-bin'],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/admin/recycle-bin');
      return response.data.data as Array<{ id: string; name: string; target_type: string; deleted_at: string | null }>;
    },
  });

  return (
    <Card>
      <Typography.Title level={3}>Recycle Bin</Typography.Title>
      <Table
        rowKey="id"
        loading={query.isLoading}
        dataSource={query.data ?? []}
        columns={[
          { title: 'Name', dataIndex: 'name' },
          { title: 'Target Type', dataIndex: 'target_type' },
          { title: 'Deleted At', dataIndex: 'deleted_at' },
        ]}
      />
    </Card>
  );
}
