import {
  DeleteOutlined,
  EditOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tree,
  Typography,
  message,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import type { DataNode } from 'antd/es/tree';

import { EnterpriseMetricGrid, EnterprisePageHeader, EnterpriseSection } from '../../shared/components/EnterprisePage';
import { apiClient } from '../../shared/api/client';

type UserRow = {
  id: string;
  username: string;
  display_name: string;
  status: 'active' | 'disabled';
  roles: string[];
  last_login_at?: string | null;
  created_at: string;
};
type DirectoryNode = { id: string; name: string; children?: DirectoryNode[] };
type GrantRow = {
  id: string;
  role_id: string | null;
  user_id: string | null;
  permissions: { can_list: boolean; can_read: boolean; can_upload: boolean; can_download: boolean; can_manage: boolean };
};
type RoleRow = { id: string; code: string; name: string };
type PermissionFormValues = {
  target_type: 'user' | 'role';
  user_id?: string;
  role_id?: string;
  can_list: boolean;
  can_read: boolean;
  can_upload: boolean;
  can_download: boolean;
  can_manage: boolean;
};
type LogRow = { id: number; action: string; target_type: string; result: string; created_at: string; ip_address?: string | null; actor_id?: string | null; extra?: Record<string, unknown> };
type RecycleRow = { id: string; name: string; target_type: 'file' | 'directory'; deleted_at: string | null; original_path?: string; deleted_by?: string | null };

const ROLE_OPTIONS = [
  { label: '普通成员', value: 'member' },
  { label: '系统管理员', value: 'system_admin' },
];
const ROLE_META: Record<string, { label: string; color: string }> = {
  member: { label: '普通成员', color: 'blue' },
  system_admin: { label: '系统管理员', color: 'purple' },
};
const STATUS_META: Record<string, { label: string; color: string }> = {
  active: { label: '启用', color: 'success' },
  disabled: { label: '禁用', color: 'default' },
};
const RESULT_META: Record<string, { label: string; color: string }> = {
  success: { label: '成功', color: 'success' },
  denied: { label: '拒绝', color: 'warning' },
  failure: { label: '失败', color: 'error' },
};
const TARGET_TYPE_LABELS: Record<string, string> = { user: '用户', directory: '目录', file: '文件', grant: '授权', auth: '认证' };
const PERMISSION_LABELS: Record<keyof GrantRow['permissions'], string> = { can_list: '可见', can_read: '查看', can_upload: '上传', can_download: '下载', can_manage: '管理' };

function err(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const msg = (error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message;
    if (msg) return msg;
  }
  return fallback;
}
function dt(value?: string | null) { return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—'; }
function toTreeData(nodes: DirectoryNode[]): DataNode[] { return nodes.map((n) => ({ key: n.id, title: n.name, children: n.children ? toTreeData(n.children) : undefined })); }
function buildDirMap(nodes: DirectoryNode[], prefix: string[] = [], map = new Map<string, string>()) {
  for (const node of nodes) {
    const next = [...prefix, node.name];
    map.set(node.id, `/${next.join('/')}`);
    if (node.children?.length) buildDirMap(node.children, next, map);
  }
  return map;
}
function permissionTags(permissions: GrantRow['permissions']) { return Object.entries(permissions).filter(([, v]) => v).map(([k]) => PERMISSION_LABELS[k as keyof GrantRow['permissions']]); }

export function UsersPage() {
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [roleFilter, setRoleFilter] = useState<string | undefined>();
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [activeUser, setActiveUser] = useState<UserRow | null>(null);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [resetForm] = Form.useForm();

  const usersQuery = useQuery({
    queryKey: ['admin-users', keyword, statusFilter, roleFilter],
    queryFn: async () => (await apiClient.get('/api/v1/admin/users', { params: { keyword: keyword || undefined, status: statusFilter, role_code: roleFilter } })).data.data as UserRow[],
  });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['admin-users'] }); };
  const createMutation = useMutation({
    mutationFn: async (values: { username: string; display_name: string; password: string; role_codes: string[] }) => apiClient.post('/api/v1/admin/users', values),
    onSuccess: async () => { await refresh(); setCreateOpen(false); createForm.resetFields(); messageApi.success('用户创建成功'); },
    onError: (error) => messageApi.error(err(error, '创建用户失败')),
  });
  const editMutation = useMutation({
    mutationFn: async (values: { display_name: string; status: 'active' | 'disabled'; role_codes: string[] }) => activeUser && apiClient.patch(`/api/v1/admin/users/${activeUser.id}`, values),
    onSuccess: async () => { await refresh(); setEditOpen(false); setActiveUser(null); messageApi.success('用户信息已更新'); },
    onError: (error) => messageApi.error(err(error, '更新用户失败')),
  });
  const resetMutation = useMutation({
    mutationFn: async (values: { new_password: string }) => activeUser && apiClient.post(`/api/v1/admin/users/${activeUser.id}/reset-password`, values),
    onSuccess: () => { setResetOpen(false); setActiveUser(null); resetForm.resetFields(); messageApi.success('密码重置成功'); },
    onError: (error) => messageApi.error(err(error, '重置密码失败')),
  });

  const users = usersQuery.data ?? [];
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {messageContext}
      <EnterprisePageHeader
        eyebrow="用户管理"
        title="用户管理"
        subtitle="集中管理系统管理员与普通成员账号，支持建号、编辑和密码重置。"
        tags={<><Tag color="purple">系统管理员</Tag><Tag color="blue">普通成员</Tag></>}
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>新建用户</Button>}
      />
      <EnterpriseMetricGrid items={[
        { label: '用户总数', value: String(users.length), hint: '当前系统全部账号', accent: 'rgba(21,94,239,0.10)' },
        { label: '启用账号', value: String(users.filter((u) => u.status === 'active').length), hint: '可正常登录', accent: 'rgba(15,159,110,0.08)' },
        { label: '禁用账号', value: String(users.filter((u) => u.status === 'disabled').length), hint: '已禁用登录', accent: 'rgba(148,163,184,0.12)' },
        { label: '管理员人数', value: String(users.filter((u) => u.roles.includes('system_admin')).length), hint: '具备后台权限', accent: 'rgba(147,51,234,0.10)' },
      ]} />
      <EnterpriseSection
        title="账号列表"
        description="支持按关键字、状态和角色筛选。"
        extra={<Space wrap><Input.Search placeholder="搜索登录名 / 显示名" allowClear style={{ width: 220 }} onSearch={(v) => setKeyword(v.trim())} /><Select allowClear style={{ width: 150 }} placeholder="状态" onChange={setStatusFilter} options={[{ label: '启用', value: 'active' }, { label: '禁用', value: 'disabled' }]} /><Select allowClear style={{ width: 160 }} placeholder="角色" onChange={setRoleFilter} options={ROLE_OPTIONS} /><Button icon={<ReloadOutlined />} onClick={() => void refresh()}>刷新</Button></Space>}
      >
        {usersQuery.isError ? <Alert type="error" showIcon message="用户列表加载失败，请稍后重试。" style={{ marginBottom: 16 }} /> : null}
        <Table rowKey="id" loading={usersQuery.isLoading} dataSource={users} locale={{ emptyText: <Empty description="暂无用户数据" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} scroll={{ x: 980 }} columns={[
          { title: '登录名', dataIndex: 'username' },
          { title: '显示名称', dataIndex: 'display_name' },
          { title: '角色', dataIndex: 'roles', render: (roles: string[]) => roles.map((r) => <Tag color={(ROLE_META[r] ?? { color: 'default' }).color} key={r}>{(ROLE_META[r] ?? { label: r }).label}</Tag>) },
          { title: '状态', dataIndex: 'status', render: (s: string) => <Tag color={(STATUS_META[s] ?? { color: 'default' }).color}>{(STATUS_META[s] ?? { label: s }).label}</Tag> },
          { title: '最近登录', dataIndex: 'last_login_at', render: dt },
          { title: '创建时间', dataIndex: 'created_at', render: dt },
          { title: '操作', key: 'action', render: (_: unknown, row: UserRow) => <Space><Button size="small" icon={<EditOutlined />} onClick={() => { setActiveUser(row); editForm.setFieldsValue({ display_name: row.display_name, status: row.status, role_codes: row.roles }); setEditOpen(true); }}>编辑</Button><Button size="small" icon={<KeyOutlined />} onClick={() => { setActiveUser(row); setResetOpen(true); }}>重置密码</Button></Space> },
        ]} />
      </EnterpriseSection>
      <Modal title="新建用户" open={createOpen} okText="创建" cancelText="取消" confirmLoading={createMutation.isPending} onCancel={() => setCreateOpen(false)} onOk={() => void createForm.validateFields().then((v) => createMutation.mutate(v))}>
        <Form form={createForm} layout="vertical" initialValues={{ role_codes: ['member'] }}><Form.Item label="登录名" name="username" rules={[{ required: true, min: 3 }]}><Input /></Form.Item><Form.Item label="显示名称" name="display_name" rules={[{ required: true }]}><Input /></Form.Item><Form.Item label="初始密码" name="password" rules={[{ required: true, min: 8 }]}><Input.Password /></Form.Item><Form.Item label="角色" name="role_codes" rules={[{ required: true }]}><Select mode="multiple" options={ROLE_OPTIONS} /></Form.Item></Form>
      </Modal>
      <Modal title={`编辑用户${activeUser ? `：${activeUser.username}` : ''}`} open={editOpen} okText="保存" cancelText="取消" confirmLoading={editMutation.isPending} onCancel={() => setEditOpen(false)} onOk={() => void editForm.validateFields().then((v) => editMutation.mutate(v))}>
        <Form form={editForm} layout="vertical"><Form.Item label="显示名称" name="display_name" rules={[{ required: true }]}><Input /></Form.Item><Form.Item label="账号状态" name="status" rules={[{ required: true }]}><Select options={[{ label: '启用', value: 'active' }, { label: '禁用', value: 'disabled' }]} /></Form.Item><Form.Item label="角色" name="role_codes" rules={[{ required: true }]}><Select mode="multiple" options={ROLE_OPTIONS} /></Form.Item></Form>
      </Modal>
      <Modal title={`重置密码${activeUser ? `：${activeUser.username}` : ''}`} open={resetOpen} okText="确认重置" cancelText="取消" confirmLoading={resetMutation.isPending} onCancel={() => setResetOpen(false)} onOk={() => void resetForm.validateFields().then((v) => resetMutation.mutate(v))}>
        <Form form={resetForm} layout="vertical"><Form.Item label="新密码" name="new_password" rules={[{ required: true, min: 8 }]}><Input.Password /></Form.Item></Form>
      </Modal>
    </div>
  );
}

export function PermissionsPage() {
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [grantForm] = Form.useForm<PermissionFormValues>();
  const [selectedDirectoryId, setSelectedDirectoryId] = useState<string | null>(null);

  const treeQuery = useQuery({ queryKey: ['admin-tree'], queryFn: async () => (await apiClient.get('/api/v1/directories/tree')).data.data as DirectoryNode[] });
  const usersQuery = useQuery({ queryKey: ['admin-users-for-grants'], queryFn: async () => (await apiClient.get('/api/v1/admin/users')).data.data as UserRow[] });
  const rolesQuery = useQuery({ queryKey: ['admin-roles'], queryFn: async () => { try { return (await apiClient.get('/api/v1/admin/roles')).data.data as RoleRow[]; } catch { return []; } } });
  useEffect(() => { if (!selectedDirectoryId && treeQuery.data?.[0]) setSelectedDirectoryId(treeQuery.data[0].id); }, [selectedDirectoryId, treeQuery.data]);
  const grantsQuery = useQuery({ queryKey: ['directory-grants', selectedDirectoryId], enabled: Boolean(selectedDirectoryId), queryFn: async () => (await apiClient.get(`/api/v1/directories/${selectedDirectoryId}/grants`)).data.data as GrantRow[] });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['directory-grants'] }); };
  const createGrantMutation = useMutation({
    mutationFn: async (values: PermissionFormValues) => selectedDirectoryId && apiClient.post(`/api/v1/directories/${selectedDirectoryId}/grants`, { role_id: values.target_type === 'role' ? values.role_id ?? null : null, user_id: values.target_type === 'user' ? values.user_id ?? null : null, permissions: { can_list: !!values.can_list, can_read: !!values.can_read, can_upload: !!values.can_upload, can_download: !!values.can_download, can_manage: !!values.can_manage } }),
    onSuccess: async () => { await refresh(); grantForm.resetFields(); grantForm.setFieldsValue({ target_type: 'user', can_list: true, can_read: true, can_upload: false, can_download: false, can_manage: false }); messageApi.success('授权创建成功'); },
    onError: (error) => messageApi.error(err(error, '创建授权失败')),
  });
  const deleteGrantMutation = useMutation({
    mutationFn: async (grantId: string) => selectedDirectoryId && apiClient.delete(`/api/v1/directories/${selectedDirectoryId}/grants/${grantId}`),
    onSuccess: async () => { await refresh(); messageApi.success('授权已删除'); },
    onError: (error) => messageApi.error(err(error, '删除授权失败')),
  });

  const selectedType = Form.useWatch('target_type', grantForm);
  const users = usersQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const grants = grantsQuery.data ?? [];
  const roleOptions = roles.map((r) => ({ label: `${r.name}（${r.code}）`, value: r.id }));
  const dirMap = useMemo(() => buildDirMap(treeQuery.data ?? []), [treeQuery.data]);
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const rolesById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {messageContext}
      <EnterprisePageHeader eyebrow="目录授权" title="目录授权" subtitle="按目录向用户或角色分配可见、查看、上传、下载与管理权限。" tags={<><Tag color="blue">目录级授权</Tag><Tag color="cyan">权限继承</Tag></>} extra={<Button icon={<ReloadOutlined />} onClick={() => void refresh()}>刷新授权</Button>} />
      <EnterpriseMetricGrid items={[
        { label: '当前目录', value: selectedDirectoryId ? '已选择' : '未选择', hint: selectedDirectoryId ? dirMap.get(selectedDirectoryId) ?? '—' : '请选择左侧目录', accent: 'rgba(21,94,239,0.10)' },
        { label: '显式授权数', value: String(grants.length), hint: '仅统计当前目录', accent: 'rgba(15,159,110,0.08)' },
        { label: '用户授权', value: String(grants.filter((g) => g.user_id).length), hint: '指定个人', accent: 'rgba(249,115,22,0.08)' },
        { label: '角色授权', value: String(grants.filter((g) => g.role_id).length), hint: '面向角色', accent: 'rgba(147,51,234,0.10)' },
      ]} />
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(280px,320px) minmax(0,1fr)', alignItems: 'start' }}>
        <EnterpriseSection title="目录树" description="选择需要配置授权的目录。">
          {treeQuery.isError ? <Alert type="error" showIcon message="目录树加载失败。" style={{ marginBottom: 12 }} /> : null}
          {treeQuery.data?.length ? <Tree treeData={toTreeData(treeQuery.data)} selectedKeys={selectedDirectoryId ? [selectedDirectoryId] : []} onSelect={(keys) => setSelectedDirectoryId((keys[0] as string) ?? null)} /> : <Empty description="暂无目录" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </EnterpriseSection>
        <div style={{ display: 'grid', gap: 16 }}>
          <EnterpriseSection title="新增授权" description="同目录同对象仅保留一条显式授权。">
            <Form form={grantForm} layout="vertical" initialValues={{ target_type: 'user', can_list: true, can_read: true, can_upload: false, can_download: false, can_manage: false }}>
              <Form.Item label="授权对象类型" name="target_type" rules={[{ required: true }]}><Select options={[{ label: '指定用户', value: 'user' }, { label: '角色', value: 'role' }]} /></Form.Item>
              {selectedType === 'role' ? (
                roleOptions.length ? <Form.Item label="角色" name="role_id" rules={[{ required: true }]}><Select options={roleOptions} /></Form.Item> : <Alert type="info" showIcon message="当前后端未返回角色 ID，暂时仅支持按用户授权。" style={{ marginBottom: 12 }} />
              ) : (
                <Form.Item label="用户" name="user_id" rules={[{ required: true }]}><Select showSearch options={users.map((u) => ({ label: `${u.display_name}（${u.username}）`, value: u.id }))} /></Form.Item>
              )}
              <Space wrap><Form.Item name="can_list" valuePropName="checked" noStyle><Checkbox>可见</Checkbox></Form.Item><Form.Item name="can_read" valuePropName="checked" noStyle><Checkbox>查看</Checkbox></Form.Item><Form.Item name="can_upload" valuePropName="checked" noStyle><Checkbox>上传</Checkbox></Form.Item><Form.Item name="can_download" valuePropName="checked" noStyle><Checkbox>下载</Checkbox></Form.Item><Form.Item name="can_manage" valuePropName="checked" noStyle><Checkbox>管理</Checkbox></Form.Item></Space>
              <div style={{ marginTop: 16 }}><Button type="primary" loading={createGrantMutation.isPending} disabled={!selectedDirectoryId || (selectedType === 'role' && !roleOptions.length)} onClick={() => void grantForm.validateFields().then((v) => createGrantMutation.mutate(v))}>保存授权</Button></div>
            </Form>
          </EnterpriseSection>
          <EnterpriseSection title="现有授权" description="展示当前目录上的显式授权记录。">
            {grantsQuery.isError ? <Alert type="error" showIcon message="授权列表加载失败。" style={{ marginBottom: 16 }} /> : null}
            <Table rowKey="id" loading={grantsQuery.isLoading} dataSource={grants} pagination={false} locale={{ emptyText: <Empty description="当前目录暂无显式授权" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} columns={[
              { title: '授权对象', key: 'target', render: (_: unknown, row: GrantRow) => row.user_id ? `${usersById.get(row.user_id)?.display_name ?? '用户'}（${usersById.get(row.user_id)?.username ?? row.user_id}）` : `${rolesById.get(row.role_id ?? '')?.name ?? '角色'}（${rolesById.get(row.role_id ?? '')?.code ?? row.role_id}）` },
              { title: '类型', key: 'kind', render: (_: unknown, row: GrantRow) => <Tag>{row.user_id ? '用户授权' : '角色授权'}</Tag> },
              { title: '权限', key: 'permissions', render: (_: unknown, row: GrantRow) => <Space wrap>{permissionTags(row.permissions).map((t) => <Tag color="blue" key={t}>{t}</Tag>)}</Space> },
              { title: '操作', key: 'action', render: (_: unknown, row: GrantRow) => <Popconfirm title="确认删除该授权吗？" okText="确认删除" cancelText="取消" onConfirm={() => deleteGrantMutation.mutate(row.id)}><Button danger size="small" icon={<DeleteOutlined />}>删除授权</Button></Popconfirm> },
            ]} />
          </EnterpriseSection>
        </div>
      </div>
    </div>
  );
}

export function LogsPage() {
  const [actionFilter, setActionFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState<string | undefined>();
  const [resultFilter, setResultFilter] = useState<string | undefined>();
  const [submitted, setSubmitted] = useState(0);
  const logsQuery = useQuery({ queryKey: ['admin-logs', actionFilter, targetTypeFilter, resultFilter, submitted], queryFn: async () => (await apiClient.get('/api/v1/admin/logs', { params: { action: actionFilter || undefined, target_type: targetTypeFilter, result: resultFilter } })).data.data as LogRow[] });
  const logs = logsQuery.data ?? [];
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <EnterprisePageHeader eyebrow="操作日志" title="操作日志" subtitle="统一追踪关键操作、权限命中和失败记录。" tags={<><Tag color="success">审计可追溯</Tag><Tag color="blue">可筛选查询</Tag></>} extra={<Button icon={<ReloadOutlined />} onClick={() => setSubmitted((v) => v + 1)}>查询日志</Button>} />
      <EnterpriseMetricGrid items={[
        { label: '日志总数', value: String(logs.length), hint: '当前筛选范围', accent: 'rgba(21,94,239,0.10)' },
        { label: '成功记录', value: String(logs.filter((l) => l.result === 'success').length), hint: '执行成功', accent: 'rgba(15,159,110,0.08)' },
        { label: '拒绝记录', value: String(logs.filter((l) => l.result === 'denied').length), hint: '权限不足', accent: 'rgba(249,115,22,0.08)' },
        { label: '失败记录', value: String(logs.filter((l) => l.result === 'failure').length), hint: '业务或接口异常', accent: 'rgba(239,68,68,0.08)' },
      ]} />
      <EnterpriseSection title="日志列表" description="建议按动作、目标类型和结果组合筛选。" extra={<Space wrap><Input placeholder="动作，如 login" style={{ width: 180 }} onChange={(e) => setActionFilter(e.target.value)} /><Select allowClear placeholder="目标类型" style={{ width: 150 }} onChange={setTargetTypeFilter} options={[{ label: '用户', value: 'user' }, { label: '目录', value: 'directory' }, { label: '文件', value: 'file' }, { label: '授权', value: 'grant' }, { label: '认证', value: 'auth' }]} /><Select allowClear placeholder="结果" style={{ width: 120 }} onChange={setResultFilter} options={[{ label: '成功', value: 'success' }, { label: '拒绝', value: 'denied' }, { label: '失败', value: 'failure' }]} /></Space>}>
        {logsQuery.isError ? <Alert type="error" showIcon message="日志加载失败，请稍后重试。" style={{ marginBottom: 16 }} /> : null}
        <Table rowKey="id" loading={logsQuery.isLoading} dataSource={logs} scroll={{ x: 1100 }} locale={{ emptyText: <Empty description="暂无日志记录" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} columns={[
          { title: '时间', dataIndex: 'created_at', render: dt },
          { title: '操作人', dataIndex: 'actor_id', render: (v: string | null | undefined) => v ?? '匿名 / 系统' },
          { title: '动作', dataIndex: 'action' },
          { title: '目标类型', dataIndex: 'target_type', render: (v: string) => TARGET_TYPE_LABELS[v] ?? v },
          { title: '结果', dataIndex: 'result', render: (v: string) => <Tag color={(RESULT_META[v] ?? { color: 'default' }).color}>{(RESULT_META[v] ?? { label: v }).label}</Tag> },
          { title: 'IP 地址', dataIndex: 'ip_address', render: (v: string | null | undefined) => v ?? '—' },
          { title: '详情', dataIndex: 'extra', render: (v: Record<string, unknown> | undefined) => <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', background: '#f8fafc', padding: 10, borderRadius: 12, maxWidth: 320 }}>{JSON.stringify(v ?? {}, null, 2)}</pre> },
        ]} />
      </EnterpriseSection>
    </div>
  );
}

export function RecycleBinPage() {
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [keyword, setKeyword] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState<'file' | 'directory' | undefined>();
  const [submitted, setSubmitted] = useState(0);
  const recycleQuery = useQuery({ queryKey: ['admin-recycle-bin', keyword, targetTypeFilter, submitted], queryFn: async () => (await apiClient.get('/api/v1/admin/recycle-bin', { params: { keyword: keyword || undefined, target_type: targetTypeFilter } })).data.data as RecycleRow[] });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['admin-recycle-bin'] }); };
  const restoreMutation = useMutation({ mutationFn: async (row: RecycleRow) => apiClient.post(`/api/v1/admin/recycle-bin/${row.target_type}/${row.id}/restore`), onSuccess: async () => { await refresh(); messageApi.success('恢复成功'); }, onError: (error) => messageApi.error(err(error, '恢复失败')) });
  const purgeMutation = useMutation({ mutationFn: async (row: RecycleRow) => apiClient.delete(`/api/v1/admin/recycle-bin/${row.target_type}/${row.id}`), onSuccess: async () => { await refresh(); messageApi.success('已彻底删除'); }, onError: (error) => messageApi.error(err(error, '彻底删除失败')) });
  const items = recycleQuery.data ?? [];
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {messageContext}
      <EnterprisePageHeader eyebrow="回收站" title="回收站" subtitle="统一管理已软删除的文件与目录，恢复或彻底删除。" tags={<><Tag color="warning">软删除保留</Tag><Tag color="error">危险操作需确认</Tag></>} extra={<Button icon={<ReloadOutlined />} onClick={() => setSubmitted((v) => v + 1)}>刷新列表</Button>} />
      <EnterpriseMetricGrid items={[
        { label: '待处理项目', value: String(items.length), hint: '回收站当前总数', accent: 'rgba(239,68,68,0.08)' },
        { label: '文件数量', value: String(items.filter((i) => i.target_type === 'file').length), hint: '文件对象', accent: 'rgba(21,94,239,0.10)' },
        { label: '目录数量', value: String(items.filter((i) => i.target_type === 'directory').length), hint: '目录对象', accent: 'rgba(249,115,22,0.08)' },
        { label: '最近删除时间', value: items[0]?.deleted_at ? dt(items[0].deleted_at) : '—', hint: '按接口顺序展示', accent: 'rgba(148,163,184,0.12)' },
      ]} />
      <EnterpriseSection title="回收站列表" description="建议优先恢复误删内容；彻底删除不可回退。" danger extra={<Space wrap><Input.Search placeholder="搜索名称或原路径" style={{ width: 220 }} allowClear onSearch={(v) => setKeyword(v.trim())} /><Select allowClear style={{ width: 150 }} placeholder="对象类型" onChange={setTargetTypeFilter} options={[{ label: '文件', value: 'file' }, { label: '目录', value: 'directory' }]} /></Space>}>
        <Alert type="warning" showIcon message="彻底删除为不可逆操作" description="删除后将清理对应资源，请谨慎执行。" style={{ marginBottom: 16 }} />
        {recycleQuery.isError ? <Alert type="error" showIcon message="回收站列表加载失败。" style={{ marginBottom: 16 }} /> : null}
        <Table rowKey={(row) => `${row.target_type}-${row.id}`} loading={recycleQuery.isLoading} dataSource={items} scroll={{ x: 980 }} locale={{ emptyText: <Empty description="回收站暂无内容" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} columns={[
          { title: '名称', dataIndex: 'name' },
          { title: '类型', dataIndex: 'target_type', render: (v: 'file' | 'directory') => <Tag color={v === 'file' ? 'blue' : 'gold'}>{v === 'file' ? '文件' : '目录'}</Tag> },
          { title: '原路径', dataIndex: 'original_path', render: (v?: string) => v ?? '—' },
          { title: '删除人', dataIndex: 'deleted_by', render: (v?: string | null) => v ?? '—' },
          { title: '删除时间', dataIndex: 'deleted_at', render: dt },
          { title: '操作', key: 'action', render: (_: unknown, row: RecycleRow) => <Space><Button size="small" icon={<UndoOutlined />} loading={restoreMutation.isPending} onClick={() => restoreMutation.mutate(row)}>恢复</Button><Popconfirm title="确认彻底删除该项目吗？" description="该操作不可撤销。" okText="确认删除" cancelText="取消" onConfirm={() => purgeMutation.mutate(row)}><Button size="small" danger icon={<DeleteOutlined />} loading={purgeMutation.isPending}>彻底删除</Button></Popconfirm></Space> },
        ]} />
      </EnterpriseSection>
    </div>
  );
}
