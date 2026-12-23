import { useState } from 'react';

export default function HREmployees({
  users,
  pagination,
  search,
  statusFilter,
  onSearchChange,
  onStatusChange,
  onPageChange,
  onRefresh
}) {
  const [editingEmp, setEditingEmp] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [viewEmp, setViewEmp] = useState(null);

  const openEdit = (emp) => {
    setErrorMsg('');
    setEditingEmp(emp);
    setForm({
      name: emp.name || '',
      email: emp.email || '',
      role: emp.role || 'employee',
      phone: emp.phone || '',
      department: emp.department || '',
      designation: emp.designation || '',
      joining_date: emp.joining_date || '',
      status: emp.status || 'active',
      basic_salary: emp.basic_salary || 0,
      pf_deduction: emp.pf_deduction || 0,
      tax_deduction: emp.tax_deduction || 0
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingEmp) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${editingEmp.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Failed to update employee.');
        return;
      }
      setEditingEmp(null);
      onRefresh();
    } catch {
      setErrorMsg('Server error while updating employee.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="hr-card">
        <div className="hr-toolbar">
          <div className="hr-filters">
            <input
              type="text"
              placeholder="Search employee, dept..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)}>
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="hr-table-wrap">
          <table className="hr-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Designation</th>
                <th>Joining Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>
                    No employees found.
                  </td>
                </tr>
              ) : (
                users.map((emp) => (
                  <tr key={emp.id}>
                    <td>{emp.name}</td>
                    <td>{emp.email}</td>
                    <td>{emp.department || '-'}</td>
                    <td>{emp.designation || '-'}</td>
                    <td>{emp.joining_date || '-'}</td>
                    <td>
                      <span className={`hr-badge ${emp.status}`}>{emp.status}</span>
                    </td>
                    <td>
                      <div className="hr-actions">
                        <button type="button" className="hr-btn-sm" onClick={() => setViewEmp(emp)}>
                          View
                        </button>
                        <button type="button" className="hr-btn-sm" onClick={() => openEdit(emp)}>
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="hr-pagination">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} employees)
          </span>
          <div className="hr-pagination-btns">
            <button
              type="button"
              className="hr-btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              Prev
            </button>
            <button
              type="button"
              className="hr-btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {viewEmp && (
        <div className="hr-modal-backdrop" onClick={() => setViewEmp(null)}>
          <div className="hr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="hr-modal-header">
              <h2>Employee Profile</h2>
              <button type="button" className="hr-modal-close" onClick={() => setViewEmp(null)}>
                x
              </button>
            </div>
            <div className="hr-detail-grid">
              <div className="hr-detail-box">
                <div className="hr-detail-label">Name</div>
                <div className="hr-detail-value">{viewEmp.name}</div>
              </div>
              <div className="hr-detail-box">
                <div className="hr-detail-label">Email</div>
                <div className="hr-detail-value">{viewEmp.email}</div>
              </div>
              <div className="hr-detail-box">
                <div className="hr-detail-label">Phone</div>
                <div className="hr-detail-value">{viewEmp.phone || '-'}</div>
              </div>
              <div className="hr-detail-box">
                <div className="hr-detail-label">Joining Date</div>
                <div className="hr-detail-value">{viewEmp.joining_date || '-'}</div>
              </div>
              <div className="hr-detail-box">
                <div className="hr-detail-label">Department</div>
                <div className="hr-detail-value">{viewEmp.department || '-'}</div>
              </div>
              <div className="hr-detail-box">
                <div className="hr-detail-label">Designation</div>
                <div className="hr-detail-value">{viewEmp.designation || '-'}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingEmp && (
        <div className="hr-modal-backdrop" onClick={() => setEditingEmp(null)}>
          <div className="hr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="hr-modal-header">
              <h2>Edit Employee</h2>
              <button type="button" className="hr-modal-close" onClick={() => setEditingEmp(null)}>
                x
              </button>
            </div>
            {errorMsg && <div className="hr-feedback">{errorMsg}</div>}
            <form onSubmit={handleSave}>
              <div className="hr-modal-grid">
                <div className="field-group">
                  <label>Full Name</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>
                <div className="field-group">
                  <label>Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div className="field-group">
                  <label>Department</label>
                  <input
                    value={form.department}
                    onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                  />
                </div>
                <div className="field-group">
                  <label>Designation</label>
                  <input
                    value={form.designation}
                    onChange={(e) => setForm((p) => ({ ...p, designation: e.target.value }))}
                  />
                </div>
                <div className="field-group">
                  <label>Joining Date</label>
                  <input
                    type="date"
                    value={form.joining_date}
                    onChange={(e) => setForm((p) => ({ ...p, joining_date: e.target.value }))}
                  />
                </div>
                <div className="field-group">
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="hr-modal-actions">
                <button
                  type="button"
                  className="hr-btn-secondary"
                  onClick={() => setEditingEmp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="hr-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}