export default function HRDashboard({ user, summary }) {
  const presentTotal = summary.reduce((acc, r) => acc + Number(r.present_days || 0), 0);
  const absentTotal = summary.reduce((acc, r) => acc + Number(r.absent_days || 0), 0);
  const lateTotal = summary.reduce((acc, r) => acc + Number(r.late_days || 0), 0);

  return (
    <section className="hr-card">
      <h2>Welcome, {user.name}</h2>
      <p>
        Access ur Profile 
      </p>
      <div className="hr-detail-grid" style={{ marginTop: 14 }}>
        <div className="hr-detail-box">
          <div className="hr-detail-label">Monthly Present Entries</div>
          <div className="hr-detail-value">{presentTotal}</div>
        </div>
        <div className="hr-detail-box">
          <div className="hr-detail-label">Monthly Absent Entries</div>
          <div className="hr-detail-value">{absentTotal}</div>
        </div>
        <div className="hr-detail-box">
          <div className="hr-detail-label">Monthly Late Entries</div>
          <div className="hr-detail-value">{lateTotal}</div>
        </div>
      </div>
    </section>
  );
}