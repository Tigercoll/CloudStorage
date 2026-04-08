import {
  ArrowLeftOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Card, Layout, Menu, Space, Typography } from 'antd';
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
      <Sider
        width={264}
        style={{
          background: 'linear-gradient(180deg, #081a36 0%, #0b2042 100%)',
          padding: 18,
          boxShadow: '8px 0 30px rgba(8, 26, 54, 0.16)',
        }}
      >
        <Card
          variant="borderless"
          style={{
            marginBottom: 16,
            borderRadius: 24,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.06) 100%)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
          styles={{ body: { padding: 20 } }}
        >
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)', letterSpacing: 1 }}>管理后台</Typography.Text>
            <Typography.Title level={4} style={{ margin: 0, color: '#ffffff' }}>
              CloudStorage 管理后台
            </Typography.Title>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.72)', lineHeight: 1.8 }}>
              统一管理用户、目录权限、操作日志、回收站和本地存储配置。
            </Typography.Text>
            <div
              style={{
                marginTop: 4,
                borderRadius: 16,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.10)',
                padding: '12px 14px',
              }}
            >
              <Typography.Text style={{ color: '#dbeafe', fontSize: 12 }}>当前访问身份</Typography.Text>
              <Typography.Paragraph style={{ color: '#ffffff', margin: '6px 0 0', fontWeight: 600 }}>
                系统管理员
              </Typography.Paragraph>
            </div>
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

        <div style={{ marginTop: 16, paddingInline: 8 }}>
          <Typography.Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>
            仅系统管理员可访问此区域
          </Typography.Text>
        </div>
      </Sider>

      <Layout>
        <Header
          style={{
            background: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(10px)',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #e5ebf5',
          }}
        >
          <Space size={12}>
            <Avatar style={{ background: '#155eef' }}>{userName.slice(0, 1).toUpperCase()}</Avatar>
            <Space direction="vertical" size={0}>
              <Typography.Text type="secondary">当前管理员</Typography.Text>
              <Typography.Text strong>{userName}</Typography.Text>
            </Space>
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
