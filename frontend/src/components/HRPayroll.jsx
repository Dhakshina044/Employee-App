import { useCallback, useEffect, useState } from 'react';

const currentMonth = new Date().toISOString().slice(0, 7);

export default function HRPayroll() {
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [running, setRunning] = useState(false);

  const loadPayroll = useCallback(async (targetMonth) => {
    const res = await fetch(
      `http://localhost:5000/api/hr/payroll?month=${encodeURIComponent(targetMonth)}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setRows(data.payroll || []);
  }, []);

  useEffect(() => {
    loadPayroll(month);
  }, [month, loadPayroll]);

  const handleRun = async () => {
    setRunning(true);
    setMsg('');
    try {
      const res = await fetch('http://localhost:5000/api/hr/payroll/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month })
      });
      const data = await res.json();
      setMsg(data.message || 'Payroll updated.');
      if (res.ok) loadPayroll(month);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="hr-card">
      <div className="hr-toolbar">
        <div>
          <h2>Payroll Run & History</h2>
          <p> Employee payroll</p>
        </div>
        <div className="hr-filters">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button type="button" className="hr-btn-primary" disabled={running} onClick={handleRun}>
            {running ? 'Running...' : 'Run Payroll'}
          </button>
        </div>
      </div>

      {msg && <div className="hr-feedback">{msg}</div>}

      <div className="hr-table-wrap">
        <table className="hr-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Month</th>
              <th>Basic</th>
              <th>Deductions</th>
              <th>Unpaid Absence</th>
              <th>Net Salary</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: 24 }}>
                  No payroll runs for {month}.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.month}</td>
                  <td>₹{Number(r.basic_salary).toLocaleString()}</td>
                  <td>
                    ₹{(Number(r.pf_deduction) + Number(r.tax_deduction)).toLocaleString()}
                  </td>
                  <td>
                    ₹{Number(r.unpaid_absence_deduction).toLocaleString()} ({r.absent_days}A,{' '}
                    {r.half_days}H)
                  </td>
                  <td>
                    <strong>₹{Number(r.net_salary).toLocaleString()}</strong>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}