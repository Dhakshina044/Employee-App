import { useState } from 'react';

export default function EmployeeDashboard({ profile, userId, onAttendanceChanged }) {
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const runAction = async (type) => {
    setLoading(true);
    setMsg('');
    try {
      const endpoint =
        type === 'in'
          ? 'http://localhost:5000/api/employee/attendance/check-in'
          : 'http://localhost:5000/api/employee/attendance/check-out';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      });
      const data = await res.json().catch(() => ({}));
      setMsg(data.message || (res.ok ? 'Updated.' : 'Request failed.'));
      if (res.ok) onAttendanceChanged();
    } catch {
      setMsg('Server error while updating attendance.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <section className="emp-card">
        <div className="emp-toolbar">
          <div>
            <h2>Welcome, {profile?.name || 'Employee'}</h2>
            <p>Access Ur Profile</p>
          </div>
          <div className="emp-actions">
            <button
              type="button"
              className="emp-btn-primary"
              disabled={loading}
              onClick={() => runAction('in')}
            >
              Check In
            </button>
            <button
              type="button"
              className="emp-btn-secondary"
              disabled={loading}
              onClick={() => runAction('out')}
            >
              Check Out
            </button>
          </div>
        </div>

        {msg && <div className="emp-feedback">{msg}</div>}

        <div className="emp-detail-grid">
          <div className="emp-detail-box">
            <div className="emp-detail-label">Email</div>
            <div className="emp-detail-value">{profile?.email || '-'}</div>
          </div>
          <div className="emp-detail-box">
            <div className="emp-detail-label">Phone</div>
            <div className="emp-detail-value">{profile?.phone || '-'}</div>
          </div>
          <div className="emp-detail-box">
            <div className="emp-detail-label">Department</div>
            <div className="emp-detail-value">{profile?.department || '-'}</div>
          </div>
          <div className="emp-detail-box">
            <div className="emp-detail-label">Designation</div>
            <div className="emp-detail-value">{profile?.designation || '-'}</div>
          </div>
          <div className="emp-detail-box">
            <div className="emp-detail-label">Joining Date</div>
            <div className="emp-detail-value">{profile?.joining_date || '-'}</div>
          </div>
          <div className="emp-detail-box">
            <div className="emp-detail-label">Basic Salary</div>
            <div className="emp-detail-value">
              ₹{Number(profile?.basic_salary || 0).toLocaleString()}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}