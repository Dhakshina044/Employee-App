const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

function getLocalDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    workDate: `${map.year}-${map.month}-${map.day}`,
    month: `${map.year}-${map.month}`,
    time: `${map.hour}:${map.minute}`
  };
}

function getPayrollHistory(month = '') {
  const sql = month
    ? `
      SELECT p.*, u.name, u.email, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      WHERE p.month = ?
      ORDER BY p.month DESC, u.name ASC
    `
    : `
      SELECT p.*, u.name, u.email, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.month DESC, u.name ASC
    `;
  return month ? db.prepare(sql).all(month) : db.prepare(sql).all();
}

function runMonthlyPayroll(month) {
  const targetMonth = String(month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(targetMonth)) {
    throw new Error('Valid month (YYYY-MM) is required.');
  }

  const [year, mon] = targetMonth.split('-').map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();

  const activeUsers = db
    .prepare(`
      SELECT
        u.id,
        COALESCE(s.basic_salary, 0) AS basic_salary,
        COALESCE(s.pf_deduction, 0) AS pf_deduction,
        COALESCE(s.tax_deduction, 0) AS tax_deduction
      FROM users u
      LEFT JOIN salary_structures s ON s.user_id = u.id
      WHERE u.status = 'active'
    `)
    .all();

  const attendanceStmt = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
      SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) AS half_days
    FROM attendance
    WHERE user_id = ? AND work_date LIKE ?
  `);

  const upsertStmt = db.prepare(`
    INSERT INTO payroll_runs (
      user_id, month, basic_salary, pf_deduction, tax_deduction,
      absent_days, half_days, unpaid_absence_deduction, net_salary
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, month) DO UPDATE SET
      basic_salary = excluded.basic_salary,
      pf_deduction = excluded.pf_deduction,
      tax_deduction = excluded.tax_deduction,
      absent_days = excluded.absent_days,
      half_days = excluded.half_days,
      unpaid_absence_deduction = excluded.unpaid_absence_deduction,
      net_salary = excluded.net_salary,
      generated_at = CURRENT_TIMESTAMP
  `);

  const tx = db.transaction(() => {
    for (const u of activeUsers) {
      const att = attendanceStmt.get(u.id, `${targetMonth}%`) || {};
      const absentDays = Number(att.absent_days || 0);
      const halfDays = Number(att.half_days || 0);
      const basic = Number(u.basic_salary || 0);
      const pf = Number(u.pf_deduction || 0);
      const tax = Number(u.tax_deduction || 0);

      const perDay = daysInMonth > 0 ? basic / daysInMonth : 0;
      const unpaidAbsence = Number(((absentDays + halfDays * 0.5) * perDay).toFixed(2));
      const netSalary = Number(Math.max(0, basic - pf - tax - unpaidAbsence).toFixed(2));

      upsertStmt.run(
        u.id,
        targetMonth,
        basic,
        pf,
        tax,
        absentDays,
        halfDays,
        unpaidAbsence,
        netSalary
      );
    }
  });

  tx();
  return activeUsers.length;
}

// ---------- AUTH ----------
app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const user = db
    .prepare('SELECT * FROM users WHERE email_hash = ?')
    .get(db.hashEmail(email));

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ message: 'Account is inactive.' });
  }

  const { password_hash, email_hash, ...safeUser } = user;
  return res.json({ user: safeUser });
});

// ---------- ADMIN USERS ----------
app.get('/api/admin/users', (req, res) => {
  const search = String(req.query.search || '').trim();
  const role = String(req.query.role || 'all').trim().toLowerCase();
  const status = String(req.query.status || 'all').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.max(1, Number(req.query.limit || 6));
  const offset = (page - 1) * limit;

  const where = [];
  const params = [];

  if (search) {
    where.push('(u.name LIKE ? OR u.email LIKE ? OR u.department LIKE ? OR u.designation LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (role && role !== 'all') {
    where.push('u.role = ?');
    params.push(role);
  }
  if (status && status !== 'all') {
    where.push('u.status = ?');
    params.push(status);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM users u ${whereSql}`)
    .get(...params);
  const total = Number(totalRow?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const users = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.phone, u.department,
        u.designation, u.joining_date, u.status, u.created_at,
        COALESCE(s.basic_salary, 0) AS basic_salary,
        COALESCE(s.pf_deduction, 0) AS pf_deduction,
        COALESCE(s.tax_deduction, 0) AS tax_deduction
      FROM users u
      LEFT JOIN salary_structures s ON s.user_id = u.id
      ${whereSql}
      ORDER BY u.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  const summary = db
    .prepare(`
      SELECT
        COUNT(*) AS totalUsers,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS adminCount,
        SUM(CASE WHEN role = 'hr' THEN 1 ELSE 0 END) AS hrCount,
        SUM(CASE WHEN role = 'employee' THEN 1 ELSE 0 END) AS employeeCount,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeCount
      FROM users
    `)
    .get();

  return res.json({
    users,
    summary,
    pagination: { page, limit, total, totalPages }
  });
});

app.post('/api/admin/users', (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || 'employee').trim().toLowerCase();
    const status = String(req.body.status || 'active').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const department = String(req.body.department || '').trim();
    const designation = String(req.body.designation || '').trim();
    const joiningDate = String(req.body.joining_date || '').trim();
    const basicSalary = Number(req.body.basic_salary || 0);
    const pfDeduction = Number(req.body.pf_deduction || 0);
    const taxDeduction = Number(req.body.tax_deduction || 0);

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (!['admin', 'hr', 'employee'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role selected.' });
    }
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status selected.' });
    }

    const emailHash = db.hashEmail(email);
    const exists = db.prepare('SELECT id FROM users WHERE email_hash = ?').get(emailHash);
    if (exists) {
      return res.status(409).json({ message: 'A user with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    const createTx = db.transaction(() => {
      const result = db
        .prepare(`
          INSERT INTO users (name, email, email_hash, password_hash, role, phone, department, designation, joining_date, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          name,
          email,
          emailHash,
          passwordHash,
          role,
          phone,
          department,
          designation,
          joiningDate,
          status
        );

      db.prepare(`
        INSERT INTO salary_structures (user_id, basic_salary, pf_deduction, tax_deduction)
        VALUES (?, ?, ?, ?)
      `).run(result.lastInsertRowid, basicSalary, pfDeduction, taxDeduction);

      return result.lastInsertRowid;
    });

    const newUserId = createTx();
    return res.status(201).json({ message: 'User created successfully.', id: newUserId });
  } catch (err) {
    console.error('Create user error:', err);
    return res.status(500).json({ message: 'Server error while creating user.' });
  }
});

app.put('/api/admin/users/:id', (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!existing) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const name = String(req.body.name ?? existing.name).trim();
    const email = String(req.body.email ?? existing.email).trim().toLowerCase();
    const role = String(req.body.role ?? existing.role).trim().toLowerCase();
    const status = String(req.body.status ?? existing.status).trim().toLowerCase();
    const phone = String(req.body.phone ?? existing.phone).trim();
    const department = String(req.body.department ?? existing.department).trim();
    const designation = String(req.body.designation ?? existing.designation).trim();
    const joiningDate = String(req.body.joining_date ?? existing.joining_date).trim();
    const basicSalary = Number(req.body.basic_salary ?? 0);
    const pfDeduction = Number(req.body.pf_deduction ?? 0);
    const taxDeduction = Number(req.body.tax_deduction ?? 0);

    if (!['admin', 'hr', 'employee'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role selected.' });
    }
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status selected.' });
    }

    const emailHash = db.hashEmail(email);
    const duplicate = db
      .prepare('SELECT id FROM users WHERE email_hash = ? AND id != ?')
      .get(emailHash, userId);
    if (duplicate) {
      return res.status(409).json({ message: 'Email already in use by another user.' });
    }

    const passwordHash = req.body.password
      ? bcrypt.hashSync(String(req.body.password), 10)
      : existing.password_hash;

    const updateTx = db.transaction(() => {
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, email_hash = ?, password_hash = ?,
            role = ?, phone = ?, department = ?, designation = ?,
            joining_date = ?, status = ?
        WHERE id = ?
      `).run(
        name,
        email,
        emailHash,
        passwordHash,
        role,
        phone,
        department,
        designation,
        joiningDate,
        status,
        userId
      );

      db.prepare(`
        INSERT INTO salary_structures (user_id, basic_salary, pf_deduction, tax_deduction)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          basic_salary = excluded.basic_salary,
          pf_deduction = excluded.pf_deduction,
          tax_deduction = excluded.tax_deduction,
          updated_at = CURRENT_TIMESTAMP
      `).run(userId, basicSalary, pfDeduction, taxDeduction);
    });

    updateTx();
    return res.json({ message: 'User updated successfully.' });
  } catch (err) {
    console.error('Update user error:', err);
    return res.status(500).json({ message: 'Server error while updating user.' });
  }
});

app.patch('/api/admin/users/:id/status', (req, res) => {
  const userId = Number(req.params.id);
  const status = String(req.body.status || '').trim().toLowerCase();
  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const info = db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
  if (info.changes === 0) {
    return res.status(404).json({ message: 'User not found.' });
  }
  return res.json({ message: 'Status updated.' });
});

app.get('/api/admin/users/:id/details', (req, res) => {
  const userId = Number(req.params.id);
  const month = String(req.query.month || getLocalDateParts().month).trim();

  const user = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.phone, u.department,
        u.designation, u.joining_date, u.status,
        COALESCE(s.basic_salary, 0) AS basic_salary,
        COALESCE(s.pf_deduction, 0) AS pf_deduction,
        COALESCE(s.tax_deduction, 0) AS tax_deduction
      FROM users u
      LEFT JOIN salary_structures s ON s.user_id = u.id
      WHERE u.id = ?
    `)
    .get(userId);

  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }

  const attendanceSummary = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present_days,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_days,
        COALESCE(SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END), 0) AS half_days,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0) AS late_days
      FROM attendance
      WHERE user_id = ? AND work_date LIKE ?
    `)
    .get(userId, `${month}%`);

  return res.json({ user, attendanceSummary });
});

// ---------- HR ATTENDANCE ----------
app.get('/api/hr/attendance', (req, res) => {
  const month = String(req.query.month || getLocalDateParts().month).trim();

  const summary = db
    .prepare(`
      SELECT
        u.id, u.name, u.role, u.department,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0) AS present_days,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_days,
        COALESCE(SUM(CASE WHEN a.status = 'half_day' THEN 1 ELSE 0 END), 0) AS half_days,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0) AS late_days
      FROM users u
      LEFT JOIN attendance a ON a.user_id = u.id AND a.work_date LIKE ?
      GROUP BY u.id
      ORDER BY u.name ASC
    `)
    .all(`${month}%`);

  const records = db
    .prepare(`
      SELECT a.*, u.name, u.department
      FROM attendance a
      JOIN users u ON u.id = a.user_id
      WHERE a.work_date LIKE ?
      ORDER BY a.work_date DESC, u.name ASC
    `)
    .all(`${month}%`);

  return res.json({ summary, records });
});

app.put('/api/hr/attendance', (req, res) => {
  const userId = Number(req.body.user_id);
  const workDate = String(req.body.work_date || '').trim();
  const status = String(req.body.status || '').trim().toLowerCase();
  const checkIn = req.body.check_in || null;
  const checkOut = req.body.check_out || null;
  const note = String(req.body.note || '').trim();

  if (!userId || !workDate || !['present', 'absent', 'half_day', 'late'].includes(status)) {
    return res.status(400).json({ message: 'Valid employee, date, and status are required.' });
  }

  const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!userExists) {
    return res.status(404).json({ message: 'Employee not found.' });
  }

  db.prepare(`
    INSERT INTO attendance (user_id, work_date, status, check_in, check_out, note)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, work_date) DO UPDATE SET
      status = excluded.status,
      check_in = excluded.check_in,
      check_out = excluded.check_out,
      note = excluded.note
  `).run(userId, workDate, status, checkIn, checkOut, note);

  return res.json({ message: 'Attendance saved.' });
});

// ---------- PAYROLL ----------
app.get('/api/hr/payroll', (req, res) => {
  const month = String(req.query.month || '').trim();
  return res.json({ payroll: getPayrollHistory(month) });
});

app.post('/api/hr/payroll/run', (req, res) => {
  try {
    const count = runMonthlyPayroll(req.body.month || getLocalDateParts().month);
    return res.json({ message: 'Payroll processed successfully.', count });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

app.get('/api/admin/payroll', (req, res) => {
  const month = String(req.query.month || '').trim();
  return res.json({ payroll: getPayrollHistory(month) });
});

app.post('/api/admin/payroll/run', (req, res) => {
  try {
    const count = runMonthlyPayroll(req.body.month || getLocalDateParts().month);
    return res.json({ message: 'Payroll processed successfully.', count });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// ---------- EMPLOYEE ----------
app.get('/api/employee/profile/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ message: 'Invalid user ID.' });
  }

  const profile = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.phone, u.department,
        u.designation, u.joining_date, u.status,
        COALESCE(s.basic_salary, 0) AS basic_salary,
        COALESCE(s.pf_deduction, 0) AS pf_deduction,
        COALESCE(s.tax_deduction, 0) AS tax_deduction
      FROM users u
      LEFT JOIN salary_structures s ON s.user_id = u.id
      WHERE u.id = ?
    `)
    .get(userId);

  if (!profile) {
    return res.status(404).json({ message: 'Employee not found.' });
  }
  return res.json({ profile });
});

app.get('/api/employee/attendance/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  const month = String(req.query.month || getLocalDateParts().month).trim();

  const summary = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present_days,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_days,
        COALESCE(SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END), 0) AS half_days,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0) AS late_days
      FROM attendance
      WHERE user_id = ? AND work_date LIKE ?
    `)
    .get(userId, `${month}%`);

  const records = db
    .prepare(`
      SELECT *
      FROM attendance
      WHERE user_id = ? AND work_date LIKE ?
      ORDER BY work_date DESC
    `)
    .all(userId, `${month}%`);

  return res.json({ summary, records });
});

app.post('/api/employee/attendance/check-in', (req, res) => {
  const userId = Number(req.body.user_id);
  if (!userId) return res.status(400).json({ message: 'user_id is required.' });

  const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!userExists) {
    return res.status(404).json({ message: 'Employee not found.' });
  }

  const { workDate, time: checkIn } = getLocalDateParts();
  const status = checkIn > '09:45' ? 'late' : 'present';

  const existing = db
    .prepare('SELECT id, check_in FROM attendance WHERE user_id = ? AND work_date = ?')
    .get(userId, workDate);

  if (existing && existing.check_in) {
    return res.status(409).json({ message: 'Already checked in for today.' });
  }

  db.prepare(`
    INSERT INTO attendance (user_id, work_date, status, check_in, note)
    VALUES (?, ?, ?, ?, 'Self check-in')
    ON CONFLICT(user_id, work_date) DO UPDATE SET
      check_in = excluded.check_in,
      status = excluded.status
  `).run(userId, workDate, status, checkIn);

  return res.json({
    message: `Checked in at ${checkIn} (${status}).`,
    work_date: workDate,
    check_in: checkIn,
    status
  });
});

app.post('/api/employee/attendance/check-out', (req, res) => {
  const userId = Number(req.body.user_id);
  if (!userId) return res.status(400).json({ message: 'user_id is required.' });

  const { workDate, time: checkOut } = getLocalDateParts();
  const existing = db
    .prepare('SELECT id, check_in FROM attendance WHERE user_id = ? AND work_date = ?')
    .get(userId, workDate);

  if (!existing || !existing.check_in) {
    return res.status(400).json({ message: 'Please check in first.' });
  }

  db.prepare(`
    UPDATE attendance
    SET check_out = ?
    WHERE user_id = ? AND work_date = ?
  `).run(checkOut, userId, workDate);

  return res.json({
    message: `Checked out at ${checkOut}.`,
    work_date: workDate,
    check_out: checkOut
  });
});

app.get('/api/employee/payslips/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  const month = String(req.query.month || '').trim();

  const sql = month
    ? `
      SELECT p.*, u.name, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ? AND p.month = ?
      ORDER BY p.month DESC
    `
    : `
      SELECT p.*, u.name, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
      ORDER BY p.month DESC
    `;

  const payslips = month ? db.prepare(sql).all(userId, month) : db.prepare(sql).all(userId);
  return res.json({ payslips });
});

app.listen(PORT, () => {
  console.log(`HRM server running on http://localhost:${PORT}`);
});