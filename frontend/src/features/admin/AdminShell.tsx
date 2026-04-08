import {
  ArrowLeftOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Button, Card, Layout, Menu, Space, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const { Content, Header, Sider } = Layout;

type AdminShellProps = {
  children: ReactNode;
  userName: string;
  onBack: () => void;
  onLogout: () => void;
  showStorageManagement?: boolean;
};

export function AdminShell({
  children,
  userName,
  onBack,
  onLogout,
  showStorageManagement = false,
}: AdminShellProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { key: '/admin/users', label: '用户管理', icon: <TeamOutlined /> },
    { key: '/admin/permissions', label: '目录授权', icon: <FolderOpenOutlined /> },
    { key: '/admin/logs', label: '操作日志', icon: <FileSearchOutlined /> },
    { key: '/admin/recycle-bin', label: '回收站', icon: <DeleteOutlined /> },
    ...(showStorageManagement
      ? [{ key: '/admin/storage-directories', label: '存储管理', icon: <DatabaseOutlined /> }]
      : []),
  ];

  return (
    <Layout style={{ minHeight: '100vh', background: '#f3f6fb' }}>
      <Sider width={248} style={{ background: '#081a36', padding: 16 }}>
        <Card
          variant="borderless"
          style={{ marginBottom: 16, borderRadius: 20, background: 'rgba(255,255,255,0.08)' }}
          styles={{ body: { padding: 18 } }}
        >
          <Space direction="vertical" size={6}>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)' }}>管理后台</Typography.Text>
            <Typography.Title level={4} style={{ margin: 0, color: '#ffffff' }}>
              CloudStorage 控制台
            </Typography.Title>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)' }}>
              用户、权限、日志、回收站与本地存储目录统一管理。
            </Typography.Text>
          </Space>
        </Card>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          style={{ background: 'transparent', borderInlineEnd: 'none' }}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#ffffff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #e5ebf5',
          }}
        >
          <Space direction="vertical" size={0}>
            <Typography.Text type="secondary">当前管理员</Typography.Text>
            <Typography.Text strong>{userName}</Typography.Text>
          </Space>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
              返回文件中心
            </Button>
            <Button icon={<LogoutOutlined />} onClick={onLogout}>
              退出登录
            </Button>
          </Space>
        </Header>
        <Content style={{ padding: 24, background: '#f3f6fb' }}>{children}</Content>
      </Layout>
    </Layout>
  );
}
