export default function EmployeeAttendance({ month, onMonthChange, records }) {
  return (
    <section className="emp-card">
      <div className="emp-toolbar">
        <div>
          <h2>My Attendance</h2>
          <p>Employee Arrendance Details</p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => onMonthChange(e.target.value)}
          style={{
            padding: '9px 12px',
            border: '1px solid var(--border)',
            borderRadius: 10,
            background: 'var(--surface)'
          }}
        />
      </div>

      <div className="emp-table-wrap">
        <table className="emp-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Status</th>
              <th>Check-In</th>
              <th>Check-Out</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', padding: 24 }}>
                  No attendance records for {month}.
                </td>
              </tr>
            ) : (
              records.map((r) => (
                <tr key={r.id}>
                  <td>{r.work_date}</td>
                  <td>
                    <span className={`emp-badge ${r.status}`}>{r.status}</span>
                  </td>
                  <td>{r.check_in || '-'}</td>
                  <td>{r.check_out || '-'}</td>
                  <td>{r.note || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}