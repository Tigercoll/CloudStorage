import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from './AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f7fb' }}>
      <Card style={{ width: 420, boxShadow: '0 16px 48px rgba(15,23,42,0.08)' }}>
        <Typography.Title level={2} style={{ marginBottom: 8 }}>
          CloudStorage Login
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Sign in to access the collaborative document cloud.
        </Typography.Paragraph>
        {error ? <Alert type="error" message={error} style={{ marginBottom: 16 }} /> : null}
        <Form
          layout="vertical"
          onFinish={async (values) => {
            setLoading(true);
            setError(null);
            try {
              await login(values);
              navigate('/app/files');
            } catch (err) {
              setError('Login failed. Please verify your username and password.');
            } finally {
              setLoading(false);
            }
          }}
        >
          <Form.Item label="Username" name="username" rules={[{ required: true }]}> 
            <Input placeholder="admin" />
          </Form.Item>
          <Form.Item label="Password" name="password" rules={[{ required: true }]}> 
            <Input.Password placeholder="••••••••" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            Sign in
          </Button>
        </Form>
      </Card>
    </div>
  );
}
