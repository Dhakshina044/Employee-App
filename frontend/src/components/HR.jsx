import { useCallback, useEffect, useState } from 'react';
import HRDashboard from './HRDashboard';
import HREmployees from './HREmployees';
import HRAttendance from './HRAttendance';
import HRPayroll from './HRPayroll';
import './HR.css';

const currentMonth = new Date().toISOString().slice(0, 7);

export default function HR({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [users, setUsers] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 6, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [month, setMonth] = useState(currentMonth);
  const [attendanceSummary, setAttendanceSummary] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);

  const fetchEmployees = useCallback(
    async (pageOverride) => {
      const targetPage = pageOverride ?? pagination.page;
      const params = new URLSearchParams({
        search,
        role: 'employee',
        status: statusFilter,
        page: String(targetPage),
        limit: String(pagination.limit)
      });

      const res = await fetch(`http://localhost:5000/api/admin/users?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
      setPagination(data.pagination || { page: 1, limit: 6, total: 0, totalPages: 1 });
    },
    [search, statusFilter, pagination.page, pagination.limit]
  );

  const fetchAllEmployees = useCallback(async () => {
    const params = new URLSearchParams({ role: 'all', status: 'all', page: '1', limit: '200' });
    const res = await fetch(`http://localhost:5000/api/admin/users?${params.toString()}`);
    if (!res.ok) return;
    const data = await res.json();
    setAllEmployees(data.users || []);
  }, []);

  const fetchAttendance = useCallback(async (targetMonth) => {
    const res = await fetch(
      `http://localhost:5000/api/hr/attendance?month=${encodeURIComponent(targetMonth)}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setAttendanceSummary(data.summary || []);
    setAttendanceRecords(data.records || []);
  }, []);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    fetchAllEmployees();
  }, [fetchAllEmployees]);

  useEffect(() => {
    fetchAttendance(month);
  }, [month, fetchAttendance]);

  const title =
    activeTab === 'dashboard'
      ? 'HR Dashboard'
      : activeTab === 'employees'
        ? 'Employee Management'
        : activeTab === 'attendance'
          ? 'Attendance Corrections'
          : 'Payroll Run';

  return (
    <div className="hr-shell">
      <aside className="hr-sidebar">
        <div className="hr-brand">Employee Management System</div>
        <nav className="hr-nav">
          <button
            type="button"
            className={`hr-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={`hr-nav-btn ${activeTab === 'employees' ? 'active' : ''}`}
            onClick={() => setActiveTab('employees')}
          >
            Employees
          </button>
          <button
            type="button"
            className={`hr-nav-btn ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            Attendance
          </button>
          <button
            type="button"
            className={`hr-nav-btn ${activeTab === 'payroll' ? 'active' : ''}`}
            onClick={() => setActiveTab('payroll')}
          >
            Payroll
          </button>
        </nav>
        <button type="button" className="hr-logout-btn" onClick={onLogout}>
          Logout
        </button>
      </aside>

      <div className="hr-main">
        <header className="hr-header">
          <h1 className="hr-title">{title}</h1>
          <div className="hr-user-meta">
            <span className="hr-user-name">{user.name}</span>
            <span className="hr-user-role">{user.role}</span>
          </div>
        </header>

        <main className="hr-content">
          <section className="hr-stats-grid">
            <div className="hr-stat-card">
              <div className="hr-stat-label">Employees</div>
              <div className="hr-stat-value">{pagination.total}</div>
            </div>
            <div className="hr-stat-card">
              <div className="hr-stat-label">Attendance Logs ({month})</div>
              <div className="hr-stat-value">{attendanceRecords.length}</div>
            </div>
          </section>

          {activeTab === 'dashboard' && <HRDashboard user={user} summary={attendanceSummary} />}

          {activeTab === 'employees' && (
            <HREmployees
              users={users}
              pagination={pagination}
              search={search}
              statusFilter={statusFilter}
              onSearchChange={(val) => {
                setSearch(val);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              onStatusChange={(val) => {
                setStatusFilter(val);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              onPageChange={(nextPage) => setPagination((p) => ({ ...p, page: nextPage }))}
              onRefresh={() => {
                fetchEmployees();
                fetchAllEmployees();
              }}
            />
          )}

          {activeTab === 'attendance' && (
            <HRAttendance
              month={month}
              onMonthChange={setMonth}
              summary={attendanceSummary}
              records={attendanceRecords}
              employees={allEmployees.length ? allEmployees : attendanceSummary}
              onSaved={() => fetchAttendance(month)}
            />
          )}

          {activeTab === 'payroll' && <HRPayroll />}
        </main>
      </div>
    </div>
  );
}