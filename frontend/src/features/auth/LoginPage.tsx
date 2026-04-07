import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from './AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background:
          'radial-gradient(1200px 520px at 8% 0%, #dbeafe 0%, transparent 55%), radial-gradient(960px 500px at 100% 100%, #dfeafe 0%, transparent 58%), linear-gradient(180deg, #f8fbff 0%, #eef4fb 100%)',
        padding: 24,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1040,
          display: 'grid',
          gap: 24,
          gridTemplateColumns: 'minmax(0, 1.1fr) minmax(360px, 440px)',
          alignItems: 'stretch',
        }}
      >
        <Card
          style={{
            borderRadius: 24,
            border: 'none',
            background: 'linear-gradient(135deg, #0f2e6b 0%, #1742a8 56%, #2563eb 100%)',
            boxShadow: '0 28px 68px rgba(15, 46, 107, 0.24)',
            color: '#fff',
          }}
          styles={{ body: { padding: 32, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } }}
        >
          <div>
            <Typography.Text style={{ color: 'rgba(255,255,255,0.78)', fontWeight: 600 }}>CloudStorage 企业版</Typography.Text>
            <Typography.Title level={1} style={{ color: '#fff', marginTop: 16, marginBottom: 12, fontSize: 34 }}>
              企业文档协作平台
            </Typography.Title>
            <Typography.Paragraph style={{ color: 'rgba(255,255,255,0.78)', fontSize: 16, lineHeight: 1.8, marginBottom: 0 }}>
              面向团队文档存储、目录授权、在线预览与操作审计的一体化文档云平台。
            </Typography.Paragraph>
          </div>

          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            {[
              '统一管理团队文档与目录权限',
              '支持 PDF / Office 文档在线只读预览',
              '覆盖上传、下载、日志审计与回收站恢复',
            ].map((item) => (
              <div
                key={item}
                style={{
                  borderRadius: 16,
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  padding: '14px 16px',
                }}
              >
                <Typography.Text style={{ color: '#fff' }}>{item}</Typography.Text>
              </div>
            ))}
          </Space>
        </Card>

        <Card
          style={{
            borderRadius: 24,
            border: '1px solid rgba(148, 163, 184, 0.18)',
            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.10)',
          }}
          styles={{ body: { padding: 32 } }}
        >
          <Typography.Text style={{ color: '#1d4ed8', fontWeight: 700 }}>账号登录</Typography.Text>
          <Typography.Title level={2} style={{ marginTop: 12, marginBottom: 8 }}>
            欢迎进入 CloudStorage
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 24, lineHeight: 1.75 }}>
            请使用系统管理员分配的账号登录，进入文件中心或管理后台。
          </Typography.Paragraph>
          {error ? <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} /> : null}
          <Form
            layout="vertical"
            onFinish={async (values) => {
              setLoading(true);
              setError(null);
              try {
                await login(values);
                navigate('/app/files');
              } catch {
                setError('登录失败，请检查账号与密码是否正确。');
              } finally {
                setLoading(false);
              }
            }}
          >
            <Form.Item label="账号" name="username" rules={[{ required: true, message: '请输入账号。' }]}>
              <Input placeholder="请输入登录账号" size="large" autoComplete="username" />
            </Form.Item>
            <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码。' }]}>
              <Input.Password placeholder="请输入登录密码" size="large" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading} size="large" style={{ marginTop: 8 }}>
              登录系统
            </Button>
          </Form>
        </Card>
      </div>
    </div>
  );
}
