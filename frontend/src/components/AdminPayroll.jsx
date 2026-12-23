import { useCallback, useEffect, useState } from 'react';

const currentMonth = new Date().toISOString().slice(0, 7);

export default function AdminPayroll() {
  const [payrollMonth, setPayrollMonth] = useState(currentMonth);
  const [payrollRows, setPayrollRows] = useState([]);
  const [payrollMsg, setPayrollMsg] = useState('');
  const [runningPayroll, setRunningPayroll] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  const fetchPayroll = useCallback(async (monthValue) => {
    const query = monthValue ? `?month=${encodeURIComponent(monthValue)}` : '';
    const res = await fetch(`http://localhost:5000/api/admin/payroll${query}`);
    if (!res.ok) return;
    const data = await res.json();
    setPayrollRows(data.payroll || []);
  }, []);

  useEffect(() => {
    fetchPayroll(payrollMonth);
  }, [payrollMonth, fetchPayroll]);

  const handleRunPayroll = async () => {
    setRunningPayroll(true);
    setPayrollMsg('');
    try {
      const res = await fetch('http://localhost:5000/api/admin/payroll/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: payrollMonth })
      });
      const data = await res.json();
      if (res.ok) {
        setPayrollMsg(`${data.message} (${data.count} active users processed)`);
        fetchPayroll(payrollMonth);
      } else {
        setPayrollMsg(data.message || 'Payroll run failed.');
      }
    } finally {
      setRunningPayroll(false);
    }
  };

  return (
    <>
      <section className="admin-card">
        <div className="admin-payroll-bar">
          <div>
            <h2>Monthly Payroll Run</h2>
            <p>Employee Payroll Details</p>
          </div>
          <div className="admin-payroll-controls">
            <input
              type="month"
              value={payrollMonth}
              onChange={(e) => setPayrollMonth(e.target.value)}
            />
            <button
              type="button"
              className="admin-btn-primary"
              disabled={runningPayroll}
              onClick={handleRunPayroll}
            >
              {runningPayroll ? 'Running...' : 'Run Payroll'}
            </button>
          </div>
        </div>

        {payrollMsg && <div className="admin-feedback">{payrollMsg}</div>}

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Month</th>
                <th>Basic</th>
                <th>PF + Tax</th>
                <th>Unpaid Absence</th>
                <th>Net Salary</th>
                <th>Payslip</th>
              </tr>
            </thead>
            <tbody>
              {payrollRows.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>
                    No payroll records for this month yet.
                  </td>
                </tr>
              ) : (
                payrollRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    <td>{row.month}</td>
                    <td>₹{Number(row.basic_salary).toLocaleString()}</td>
                    <td>
                      ₹{(Number(row.pf_deduction) + Number(row.tax_deduction)).toLocaleString()}
                    </td>
                    <td>
                      ₹{Number(row.unpaid_absence_deduction).toLocaleString()} ({row.absent_days}A,{' '}
                      {row.half_days}H)
                    </td>
                    <td>
                      <strong>₹{Number(row.net_salary).toLocaleString()}</strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-btn-sm"
                        onClick={() => setSelectedPayslip(row)}
                      >
                        View Payslip
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedPayslip && (
        <div className="admin-modal-backdrop" onClick={() => setSelectedPayslip(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>Payslip · {selectedPayslip.month}</h2>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setSelectedPayslip(null)}
              >
                x
              </button>
            </div>
            <div className="admin-detail-grid">
              <div className="admin-detail-box">
                <div className="admin-detail-label">Employee</div>
                <div className="admin-detail-value">{selectedPayslip.name}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Department</div>
                <div className="admin-detail-value">{selectedPayslip.department || '-'}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Basic Salary</div>
                <div className="admin-detail-value">
                  ₹{Number(selectedPayslip.basic_salary).toLocaleString()}
                </div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">PF + Tax</div>
                <div className="admin-detail-value">
                  ₹
                  {(
                    Number(selectedPayslip.pf_deduction) + Number(selectedPayslip.tax_deduction)
                  ).toLocaleString()}
                </div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Unpaid Absence Deduction</div>
                <div className="admin-detail-value">
                  ₹{Number(selectedPayslip.unpaid_absence_deduction).toLocaleString()}
                </div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Net Salary</div>
                <div className="admin-detail-value">
                  ₹{Number(selectedPayslip.net_salary).toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}