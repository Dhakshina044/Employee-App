import { useCallback, useEffect, useState } from 'react';
import AdminDashboard from './AdminDashboard';
import AdminUserManagement from './AdminUserManagement';
import AdminSalarySetup from './AdminSalarySetup';
import AdminPayroll from './AdminPayroll';
import './Admin.css';

export default function Admin({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({});
  const [pagination, setPagination] = useState({ page: 1, limit: 6, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [statusError, setStatusError] = useState('');

  const fetchUsers = useCallback(
    async (pageOverride) => {
      const targetPage = pageOverride ?? pagination.page;
      const params = new URLSearchParams({
        search,
        role: roleFilter,
        status: statusFilter,
        page: String(targetPage),
        limit: String(pagination.limit)
      });

      const res = await fetch(`http://localhost:5000/api/admin/users?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
      setSummary(data.summary || {});
      setPagination(data.pagination || { page: 1, limit: 6, total: 0, totalPages: 1 });
    },
    [search, roleFilter, statusFilter, pagination.page, pagination.limit]
  );

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggleStatus = async (targetUser) => {
    setStatusError('');
    const nextStatus = targetUser.status === 'active' ? 'inactive' : 'active';
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setStatusError(data.message || 'Status update failed.');
        return;
      }
      fetchUsers();
    } catch {
      setStatusError('Server error while updating status.');
    }
  };

  const stats = [
    { label: 'Total Users', value: summary.totalUsers ?? 0 },
    { label: 'Admins', value: summary.adminCount ?? 0 },
    { label: 'HR Staff', value: summary.hrCount ?? 0 },
    { label: 'Employees', value: summary.employeeCount ?? 0 },
    { label: 'Active Accounts', value: summary.activeCount ?? 0 }
  ];

  const headerTitle =
    activeTab === 'dashboard'
      ? 'Admin Dashboard'
      : activeTab === 'users'
        ? 'User Management'
        : activeTab === 'salary'
          ? 'Salary Setup'
          : 'Payroll & Payslips';

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">Employee Management System</div>
        <nav className="admin-nav">
          <button
            type="button"
            className={`admin-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            Admin Management
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${activeTab === 'salary' ? 'active' : ''}`}
            onClick={() => setActiveTab('salary')}
          >
            Salary Setup
          </button>
          <button
            type="button"
            className={`admin-nav-btn ${activeTab === 'payroll' ? 'active' : ''}`}
            onClick={() => setActiveTab('payroll')}
          >
            Payroll
          </button>
        </nav>
        <button type="button" className="admin-logout-btn" onClick={onLogout}>
          Logout
        </button>
      </aside>

      <div className="admin-main">
        <header className="admin-header">
          <h1 className="admin-title">{headerTitle}</h1>
          <div className="admin-user-meta">
            <span className="admin-user-name">{user.name}</span>
            <span className="admin-user-role">{user.role}</span>
          </div>
        </header>

        <main className="admin-content">
          <section className="admin-stats-grid">
            {stats.map((item) => (
              <div className="admin-stat-card" key={item.label}>
                <div className="admin-stat-label">{item.label}</div>
                <div className="admin-stat-value">{item.value}</div>
              </div>
            ))}
          </section>

          {statusError && <div className="admin-modal-error">{statusError}</div>}

          {activeTab === 'dashboard' && <AdminDashboard user={user} />}

          {activeTab === 'users' && (
            <AdminUserManagement
              users={users}
              pagination={pagination}
              search={search}
              roleFilter={roleFilter}
              statusFilter={statusFilter}
              onSearchChange={(val) => {
                setSearch(val);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              onRoleChange={(val) => {
                setRoleFilter(val);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              onStatusChange={(val) => {
                setStatusFilter(val);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              onPageChange={(nextPage) => setPagination((p) => ({ ...p, page: nextPage }))}
              onToggleStatus={handleToggleStatus}
              onRefresh={() => fetchUsers()}
            />
          )}

          {activeTab === 'salary' && (
            <AdminSalarySetup users={users} onRefresh={() => fetchUsers()} />
          )}

          {activeTab === 'payroll' && <AdminPayroll />}
        </main>
      </div>
    </div>
  );
}