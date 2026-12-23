import { useState } from 'react';

const todayStr = new Date().toISOString().slice(0, 10);

export default function HRAttendance({
  month,
  onMonthChange,
  summary,
  records,
  employees,
  onSaved
}) {
  const [form, setForm] = useState({
    user_id: employees[0]?.id || '',
    work_date: todayStr,
    status: 'present',
    check_in: '09:30',
    check_out: '18:00',
    note: ''
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch('http://localhost:5000/api/hr/attendance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          user_id: Number(form.user_id || employees[0]?.id)
        })
      });
      const data = await res.json();
      setMsg(data.message || 'Saved.');
      if (res.ok) onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="hr-card">
        <div className="hr-toolbar">
          <div>
            <h2>Attendance Correction</h2>
            <p> correct daily status</p>
          </div>
          <div className="hr-filters">
            <label>Month:</label>
            <input type="month" value={month} onChange={(e) => onMonthChange(e.target.value)} />
          </div>
        </div>

        {msg && <div className="hr-feedback">{msg}</div>}

        <form onSubmit={handleSubmit}>
          <div className="hr-modal-grid">
            <div className="field-group">
              <label>Employee</label>
              <select
                value={form.user_id || employees[0]?.id || ''}
                onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value }))}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label>Work Date</label>
              <input
                type="date"
                value={form.work_date}
                onChange={(e) => setForm((p) => ({ ...p, work_date: e.target.value }))}
                required
              />
            </div>
            <div className="field-group">
              <label>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="half_day">Half Day</option>
                <option value="late">Late</option>
              </select>
            </div>
            <div className="field-group">
              <label>Check-In</label>
              <input
                type="time"
                value={form.check_in}
                onChange={(e) => setForm((p) => ({ ...p, check_in: e.target.value }))}
              />
            </div>
            <div className="field-group">
              <label>Check-Out</label>
              <input
                type="time"
                value={form.check_out}
                onChange={(e) => setForm((p) => ({ ...p, check_out: e.target.value }))}
              />
            </div>
            <div className="field-group">
              <label>Correction Note</label>
              <input
                value={form.note}
                placeholder="Reason for correction"
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
              />
            </div>
          </div>
          <div className="hr-modal-actions">
            <button type="submit" className="hr-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        </form>
      </section>

      <section className="hr-card">
        <h2>Monthly Attendance Summary ({month})</h2>
        <div className="hr-table-wrap">
          <table className="hr-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Half Day</th>
                <th>Late</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.department || '-'}</td>
                  <td>{row.present_days}</td>
                  <td>{row.absent_days}</td>
                  <td>{row.half_days}</td>
                  <td>{row.late_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hr-card">
        <h2>Attendance Log ({month})</h2>
        <div className="hr-table-wrap">
          <table className="hr-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>Status</th>
                <th>Check-In</th>
                <th>Check-Out</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: 20 }}>
                    No attendance records for {month}.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id}>
                    <td>{rec.work_date}</td>
                    <td>{rec.name}</td>
                    <td>
                      <span className={`hr-badge ${rec.status}`}>{rec.status}</span>
                    </td>
                    <td>{rec.check_in || '-'}</td>
                    <td>{rec.check_out || '-'}</td>
                    <td>{rec.note || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}