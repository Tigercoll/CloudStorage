import { Card, Col, Row, Space, Typography } from 'antd';
import type { ReactNode } from 'react';

export type EnterpriseMetricItem = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: string;
};

type HeaderProps = {
  title: string;
  subtitle?: ReactNode;
  extra?: ReactNode;
  eyebrow?: string;
  tags?: ReactNode;
};

type SectionProps = {
  title: string;
  description?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  danger?: boolean;
};

export function EnterprisePageHeader({ title, subtitle, extra, eyebrow, tags }: HeaderProps) {
  return (
    <Card
      variant="borderless"
      style={{
        borderRadius: 24,
        boxShadow: '0 18px 40px rgba(15, 23, 42, 0.08)',
        background: 'linear-gradient(135deg, #ffffff 0%, #f7faff 100%)',
      }}
      styles={{ body: { padding: 24 } }}
    >
      <div
        style={{
          display: 'flex',
          gap: 20,
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
        }}
      >
        <Space direction="vertical" size={8} style={{ maxWidth: 760 }}>
          {eyebrow ? (
            <Typography.Text style={{ color: '#155eef', fontSize: 12, letterSpacing: 1.2 }}>
              {eyebrow.toUpperCase()}
            </Typography.Text>
          ) : null}
          <Typography.Title level={2} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          {subtitle ? (
            <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>
              {subtitle}
            </Typography.Paragraph>
          ) : null}
          {tags ? <Space wrap>{tags}</Space> : null}
        </Space>
        {extra ? <div style={{ display: 'flex', justifyContent: 'flex-end', flex: '1 1 320px' }}>{extra}</div> : null}
      </div>
    </Card>
  );
}

export function EnterpriseMetricGrid({ items }: { items: EnterpriseMetricItem[] }) {
  return (
    <Row gutter={[16, 16]}>
      {items.map((item) => (
        <Col xs={24} sm={12} lg={6} key={item.label}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 20,
              height: '100%',
              boxShadow: '0 10px 24px rgba(15, 23, 42, 0.06)',
              background: item.accent
                ? `linear-gradient(135deg, ${item.accent} 0%, rgba(255,255,255,0.98) 100%)`
                : '#ffffff',
            }}
            styles={{ body: { padding: 20 } }}
          >
            <Space direction="vertical" size={6} style={{ width: '100%' }}>
              <Typography.Text type="secondary">{item.label}</Typography.Text>
              <Typography.Title level={3} style={{ margin: 0 }}>
                {item.value}
              </Typography.Title>
              {item.hint ? <Typography.Text type="secondary">{item.hint}</Typography.Text> : null}
            </Space>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

export function EnterpriseSection({ title, description, extra, children, danger = false }: SectionProps) {
  return (
    <Card
      variant="borderless"
      style={{
        borderRadius: 24,
        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.06)',
        border: danger ? '1px solid rgba(239, 68, 68, 0.18)' : '1px solid rgba(15, 23, 42, 0.04)',
      }}
      styles={{ body: { padding: 24 } }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <Space direction="vertical" size={4}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          {description ? (
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {description}
            </Typography.Text>
          ) : null}
        </Space>
        {extra ? <div>{extra}</div> : null}
      </div>
      {children}
    </Card>
  );
}
