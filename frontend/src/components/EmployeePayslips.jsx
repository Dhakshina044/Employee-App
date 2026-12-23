import { useCallback, useEffect, useState } from 'react';

export default function EmployeePayslips({ userId }) {
  const [month, setMonth] = useState('');
  const [payslips, setPayslips] = useState([]);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const loadPayslips = useCallback(async () => {
    setError('');
    try {
      const query = month ? `?month=${encodeURIComponent(month)}` : '';
      const res = await fetch(`http://localhost:5000/api/employee/payslips/${userId}${query}`);
      if (!res.ok) {
        setError('Unable to load payslips.');
        return;
      }
      const data = await res.json();
      setPayslips(data.payslips || []);
    } catch {
      setError('Server error while loading payslips.');
    }
  }, [userId, month]);

  useEffect(() => {
    loadPayslips();
  }, [loadPayslips]);

  return (
    <>
      <section className="emp-card">
        <div className="emp-toolbar">
          <div>
            <h2>My Payslips</h2>
            <p>View your monthly salary.</p>
          </div>
          <div className="emp-actions">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{
                padding: '9px 12px',
                border: '1px solid var(--border)',
                borderRadius: 10,
                background: 'var(--surface)'
              }}
            />
            {month && (
              <button type="button" className="emp-btn-sm" onClick={() => setMonth('')}>
                Show All
              </button>
            )}
          </div>
        </div>

        {error && <div className="emp-feedback">{error}</div>}

        <div className="emp-table-wrap">
          <table className="emp-table">
            <thead>
              <tr>
                <th>Month</th>
                <th>Basic</th>
                <th>PF + Tax</th>
                <th>Unpaid Absence</th>
                <th>Net Salary</th>
                <th>Payslip</th>
              </tr>
            </thead>
            <tbody>
              {payslips.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: 24 }}>
                    No payslips available yet.
                  </td>
                </tr>
              ) : (
                payslips.map((p) => (
                  <tr key={p.id}>
                    <td>{p.month}</td>
                    <td>₹{Number(p.basic_salary).toLocaleString()}</td>
                    <td>
                      ₹{(Number(p.pf_deduction) + Number(p.tax_deduction)).toLocaleString()}
                    </td>
                    <td>
                      ₹{Number(p.unpaid_absence_deduction).toLocaleString()} ({p.absent_days}A,{' '}
                      {p.half_days}H)
                    </td>
                    <td>
                      <strong>₹{Number(p.net_salary).toLocaleString()}</strong>
                    </td>
                    <td>
                      <button type="button" className="emp-btn-sm" onClick={() => setSelected(p)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <div className="emp-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="emp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="emp-modal-header">
              <h2>Payslip · {selected.month}</h2>
              <button
                type="button"
                className="emp-modal-close"
                onClick={() => setSelected(null)}
              >
                x
              </button>
            </div>
            <div className="emp-detail-grid">
              <div className="emp-detail-box">
                <div className="emp-detail-label">Basic Salary</div>
                <div className="emp-detail-value">
                  ₹{Number(selected.basic_salary).toLocaleString()}
                </div>
              </div>
              <div className="emp-detail-box">
                <div className="emp-detail-label">PF Deduction</div>
                <div className="emp-detail-value">
                  ₹{Number(selected.pf_deduction).toLocaleString()}
                </div>
              </div>
              <div className="emp-detail-box">
                <div className="emp-detail-label">Tax Deduction</div>
                <div className="emp-detail-value">
                  ₹{Number(selected.tax_deduction).toLocaleString()}
                </div>
              </div>
              <div className="emp-detail-box">
                <div className="emp-detail-label">Unpaid Absence</div>
                <div className="emp-detail-value">
                  ₹{Number(selected.unpaid_absence_deduction).toLocaleString()}
                </div>
              </div>
              <div className="emp-detail-box" style={{ gridColumn: '1 / -1' }}>
                <div className="emp-detail-label">Net Salary</div>
                <div className="emp-detail-value">
                  ₹{Number(selected.net_salary).toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}