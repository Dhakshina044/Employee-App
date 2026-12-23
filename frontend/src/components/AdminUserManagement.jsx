import { useState } from 'react';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'employee',
  phone: '',
  department: '',
  designation: '',
  joining_date: '',
  status: 'active',
  basic_salary: 0,
  pf_deduction: 0,
  tax_deduction: 0
};

export default function AdminUserManagement({
  users,
  pagination,
  search,
  roleFilter,
  statusFilter,
  onSearchChange,
  onRoleChange,
  onStatusChange,
  onPageChange,
  onToggleStatus,
  onRefresh
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  const [viewData, setViewData] = useState(null);
  const [viewMonth, setViewMonth] = useState(new Date().toISOString().slice(0, 7));

  const openAddModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (targetUser) => {
    setEditingUser(targetUser);
    setForm({
      ...EMPTY_FORM,
      ...targetUser,
      role: targetUser.role || 'employee',
      status: targetUser.status || 'active',
      password: ''
    });
    setModalError('');
    setModalOpen(true);
  };

  const openViewModal = async (userId, monthValue = viewMonth) => {
    const res = await fetch(
      `http://localhost:5000/api/admin/users/${userId}/details?month=${encodeURIComponent(monthValue)}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setViewData(data);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    setModalError('');

    const isEdit = Boolean(editingUser?.id);
    const url = isEdit
      ? `http://localhost:5000/api/admin/users/${editingUser.id}`
      : 'http://localhost:5000/api/admin/users';

    const payload = {
      ...form,
      role: form.role || 'employee',
      status: form.status || 'active',
      basic_salary: Number(form.basic_salary || 0),
      pf_deduction: Number(form.pf_deduction || 0),
      tax_deduction: Number(form.tax_deduction || 0)
    };
    if (isEdit && !payload.password) {
      delete payload.password;
    }

    try {
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        setModalError(data.message || 'Save failed');
        return;
      }
      setModalOpen(false);
      onRefresh();
    } catch {
      setModalError('Server error while saving user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              placeholder="Search Employee"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <select value={roleFilter} onChange={(e) => onRoleChange(e.target.value)}>
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="hr">HR</option>
              <option value="employee">Employee</option>
            </select>
            <select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)}>
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <button type="button" className="admin-btn-primary" onClick={openAddModal}>
            + Add User
          </button>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Department</th>
                <th>Basic Salary</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td style={{ textTransform: 'capitalize' }}>{u.role}</td>
                    <td>{u.department || '-'}</td>
                    <td>₹{Number(u.basic_salary || 0).toLocaleString()}</td>
                    <td>
                      <span className={`admin-badge ${u.status}`}>{u.status}</span>
                    </td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="admin-btn-sm"
                          onClick={() => openViewModal(u.id, viewMonth)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="admin-btn-sm"
                          onClick={() => openEditModal(u)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-btn-sm"
                          onClick={() => onToggleStatus(u)}
                        >
                          {u.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="admin-pagination">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
          </span>
          <div className="admin-pagination-btns">
            <button
              type="button"
              className="admin-btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              Prev
            </button>
            <button
              type="button"
              className="admin-btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {modalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>{editingUser ? 'Edit User & Salary' : 'Add New User'}</h2>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setModalOpen(false)}
              >
                x
              </button>
            </div>

            {modalError && <div className="admin-modal-error">{modalError}</div>}

            <form onSubmit={handleSaveUser}>
              <div className="admin-modal-grid">
                <div className="field-group">
                  <label>Full Name</label>
                  <input name="name" value={form.name} onChange={handleFormChange} required />
                </div>
                <div className="field-group">
                  <label>Email</label>
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleFormChange}
                    required
                  />
                </div>
                <div className="field-group">
                  <label>{editingUser ? 'New Password (optional)' : 'Password'}</label>
                  <input
                    type="password"
                    name="password"
                    placeholder={editingUser ? 'Leave blank to keep old' : 'User@123'}
                    value={form.password}
                    onChange={handleFormChange}
                    required={!editingUser}
                  />
                </div>
                <div className="field-group">
                  <label>Role</label>
                  <select name="role" value={form.role} onChange={handleFormChange}>
                    <option value="employee">Employee</option>
                    <option value="hr">HR</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="field-group">
                  <label>Status</label>
                  <select name="status" value={form.status} onChange={handleFormChange}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div className="field-group">
                  <label>Phone</label>
                  <input name="phone" value={form.phone} onChange={handleFormChange} />
                </div>
                <div className="field-group">
                  <label>Department</label>
                  <input name="department" value={form.department} onChange={handleFormChange} />
                </div>
                <div className="field-group">
                  <label>Designation</label>
                  <input name="designation" value={form.designation} onChange={handleFormChange} />
                </div>
                <div className="field-group">
                  <label>Joining Date</label>
                  <input
                    type="date"
                    name="joining_date"
                    value={form.joining_date}
                    onChange={handleFormChange}
                  />
                </div>

                <div className="admin-modal-section">Salary Structure</div>

                <div className="field-group">
                  <label>Basic Salary</label>
                  <input
                    type="number"
                    name="basic_salary"
                    value={form.basic_salary}
                    onChange={handleFormChange}
                  />
                </div>
                <div className="field-group">
                  <label>PF Deduction</label>
                  <input
                    type="number"
                    name="pf_deduction"
                    value={form.pf_deduction}
                    onChange={handleFormChange}
                  />
                </div>
                <div className="field-group">
                  <label>Tax Deduction</label>
                  <input
                    type="number"
                    name="tax_deduction"
                    value={form.tax_deduction}
                    onChange={handleFormChange}
                  />
                </div>
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewData && (
        <div className="admin-modal-backdrop" onClick={() => setViewData(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>Employee Details</h2>
              <button type="button" className="admin-modal-close" onClick={() => setViewData(null)}>
                x
              </button>
            </div>

            <div className="admin-detail-grid">
              <div className="admin-detail-box">
                <div className="admin-detail-label">Name</div>
                <div className="admin-detail-value">{viewData.user.name}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Role & Status</div>
                <div className="admin-detail-value">
                  {viewData.user.role} · {viewData.user.status}
                </div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Phone</div>
                <div className="admin-detail-value">{viewData.user.phone || '-'}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Joining Date</div>
                <div className="admin-detail-value">{viewData.user.joining_date || '-'}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Department / Designation</div>
                <div className="admin-detail-value">
                  {viewData.user.department || '-'} / {viewData.user.designation || '-'}
                </div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Salary (Basic / PF / Tax)</div>
                <div className="admin-detail-value">
                  ₹{viewData.user.basic_salary} / ₹{viewData.user.pf_deduction} / ₹
                  {viewData.user.tax_deduction}
                </div>
              </div>
            </div>

            <div className="admin-payroll-controls" style={{ marginBottom: 12 }}>
              <label>Attendance Month:</label>
              <input
                type="month"
                value={viewMonth}
                onChange={(e) => {
                  setViewMonth(e.target.value);
                  openViewModal(viewData.user.id, e.target.value);
                }}
              />
            </div>

            <div className="admin-detail-grid">
              <div className="admin-detail-box">
                <div className="admin-detail-label">Present</div>
                <div className="admin-detail-value">{viewData.attendanceSummary?.present_days ?? 0}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Absent</div>
                <div className="admin-detail-value">{viewData.attendanceSummary?.absent_days ?? 0}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Half Day</div>
                <div className="admin-detail-value">{viewData.attendanceSummary?.half_days ?? 0}</div>
              </div>
              <div className="admin-detail-box">
                <div className="admin-detail-label">Late</div>
                <div className="admin-detail-value">{viewData.attendanceSummary?.late_days ?? 0}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}