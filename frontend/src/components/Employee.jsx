import { useCallback, useEffect, useState } from 'react';
import EmployeeDashboard from './EmployeeDashboard';
import EmployeeAttendance from './EmployeeAttendance';
import EmployeePayslips from './EmployeePayslips';
import './Employee.css';

const currentMonth = new Date().toISOString().slice(0, 7);

export default function Employee({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [profile, setProfile] = useState(user);
  const [month, setMonth] = useState(currentMonth);
  const [summary, setSummary] = useState({
    present_days: 0,
    absent_days: 0,
    half_days: 0,
    late_days: 0
  });
  const [records, setRecords] = useState([]);

  const loadProfile = useCallback(async () => {
    const res = await fetch(`http://localhost:5000/api/employee/profile/${user.id}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.profile) setProfile(data.profile);
  }, [user.id]);

  const loadAttendance = useCallback(async () => {
    const res = await fetch(
      `http://localhost:5000/api/employee/attendance/${user.id}?month=${encodeURIComponent(month)}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setSummary(
      data.summary || { present_days: 0, absent_days: 0, half_days: 0, late_days: 0 }
    );
    setRecords(data.records || []);
  }, [user.id, month]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const title =
    activeTab === 'dashboard'
      ? 'My Dashboard'
      : activeTab === 'attendance'
        ? 'My Attendance'
        : 'My Payslips';

  return (
    <div className="emp-shell">
      <aside className="emp-sidebar">
        <div className="emp-brand">Employee Management System</div>
        <nav className="emp-nav">
          <button
            type="button"
            className={`emp-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={`emp-nav-btn ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            My Attendance
          </button>
          <button
            type="button"
            className={`emp-nav-btn ${activeTab === 'payslips' ? 'active' : ''}`}
            onClick={() => setActiveTab('payslips')}
          >
            My Payslips
          </button>
        </nav>
        <button type="button" className="emp-logout-btn" onClick={onLogout}>
          Logout
        </button>
      </aside>

      <div className="emp-main">
        <header className="emp-header">
          <h1 className="emp-title">{title}</h1>
          <div className="emp-user-meta">
            <span className="emp-user-name">{profile?.name || user.name}</span>
            <span className="emp-user-role">{user.role}</span>
          </div>
        </header>

        <main className="emp-content">
          <section className="emp-stats-grid">
            <div className="emp-stat-card">
              <div className="emp-stat-label">Present ({month})</div>
              <div className="emp-stat-value">{summary.present_days}</div>
            </div>
            <div className="emp-stat-card">
              <div className="emp-stat-label">Absent ({month})</div>
              <div className="emp-stat-value">{summary.absent_days}</div>
            </div>
            <div className="emp-stat-card">
              <div className="emp-stat-label">Half Day ({month})</div>
              <div className="emp-stat-value">{summary.half_days}</div>
            </div>
            <div className="emp-stat-card">
              <div className="emp-stat-label">Late ({month})</div>
              <div className="emp-stat-value">{summary.late_days}</div>
            </div>
          </section>

          {activeTab === 'dashboard' && (
            <EmployeeDashboard
              profile={profile}
              userId={user.id}
              onAttendanceChanged={loadAttendance}
            />
          )}

          {activeTab === 'attendance' && (
            <EmployeeAttendance month={month} onMonthChange={setMonth} records={records} />
          )}

          {activeTab === 'payslips' && <EmployeePayslips userId={user.id} />}
        </main>
      </div>
    </div>
  );
}