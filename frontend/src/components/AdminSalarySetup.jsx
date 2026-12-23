import { useState } from 'react';

export default function AdminSalarySetup({ users, onRefresh }) {
  const [editingId, setEditingId] = useState(null);
  const [salaryForm, setSalaryForm] = useState({
    basic_salary: 0,
    pf_deduction: 0,
    tax_deduction: 0
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const startEdit = (user) => {
    setEditingId(user.id);
    setSalaryForm({
      basic_salary: Number(user.basic_salary || 0),
      pf_deduction: Number(user.pf_deduction || 0),
      tax_deduction: Number(user.tax_deduction || 0)
    });
    setFeedback('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFeedback('');
  };

  const handleSave = async (user) => {
    setSaving(true);
    setFeedback('');
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone || '',
          department: user.department || '',
          designation: user.designation || '',
          joining_date: user.joining_date || '',
          status: user.status,
          basic_salary: Number(salaryForm.basic_salary || 0),
          pf_deduction: Number(salaryForm.pf_deduction || 0),
          tax_deduction: Number(salaryForm.tax_deduction || 0)
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback(data.message || 'Salary update failed.');
        return;
      }

      setEditingId(null);
      setFeedback(data.message || `Salary updated for ${user.name}.`);
      onRefresh();
    } catch {
      setFeedback('Server error while updating salary.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-card">
      <div className="admin-toolbar">
        <div>
          <h2>Salary Setup</h2>
          <p>Employee Salary Details</p>
        </div>
      </div>

      {feedback && <div className="admin-feedback">{feedback}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Role</th>
              <th>Department</th>
              <th>Basic Salary (₹)</th>
              <th>PF Deduction (₹)</th>
              <th>Tax Deduction (₹)</th>
              <th>Estimated Net (₹)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: 24 }}>
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isEditing = editingId === u.id;
                const basic = isEditing ? Number(salaryForm.basic_salary || 0) : Number(u.basic_salary || 0);
                const pf = isEditing ? Number(salaryForm.pf_deduction || 0) : Number(u.pf_deduction || 0);
                const tax = isEditing ? Number(salaryForm.tax_deduction || 0) : Number(u.tax_deduction || 0);
                const estNet = Math.max(0, basic - pf - tax);

                return (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td style={{ textTransform: 'capitalize' }}>{u.role}</td>
                    <td>{u.department || '-'}</td>
                    <td>
                      {isEditing ? (
                        <input
                          type="number"
                          value={salaryForm.basic_salary}
                          onChange={(e) =>
                            setSalaryForm((prev) => ({ ...prev, basic_salary: e.target.value }))
                          }
                          style={{ width: 110, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border)' }}
                        />
                      ) : (
                        `₹${basic.toLocaleString()}`
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="number"
                          value={salaryForm.pf_deduction}
                          onChange={(e) =>
                            setSalaryForm((prev) => ({ ...prev, pf_deduction: e.target.value }))
                          }
                          style={{ width: 100, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border)' }}
                        />
                      ) : (
                        `₹${pf.toLocaleString()}`
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="number"
                          value={salaryForm.tax_deduction}
                          onChange={(e) =>
                            setSalaryForm((prev) => ({ ...prev, tax_deduction: e.target.value }))
                          }
                          style={{ width: 100, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border)' }}
                        />
                      ) : (
                        `₹${tax.toLocaleString()}`
                      )}
                    </td>
                    <td>
                      <strong>₹{estNet.toLocaleString()}</strong>
                    </td>
                    <td>
                      {isEditing ? (
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="admin-btn-sm"
                            disabled={saving}
                            onClick={() => handleSave(u)}
                          >
                            {saving ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className="admin-btn-sm"
                            onClick={cancelEdit}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="admin-btn-sm"
                          onClick={() => startEdit(u)}
                        >
                          Edit Salary
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}