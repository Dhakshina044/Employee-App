const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

function runMonthlyPayroll(month) {
  const employees = db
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

  const runTx = db.transaction(() => {
    const upsertPayroll = db.prepare(`
      INSERT INTO payroll_runs (
        user_id, month, basic_salary, pf_deduction, tax_deduction,
        absent_days, half_days, unpaid_absence_deduction, net_salary, generated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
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

    const getAttendance = db.prepare(`
      SELECT
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
        SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) AS half_days
      FROM attendance
      WHERE user_id = ? AND substr(work_date, 1, 7) = ?
    `);

    for (const emp of employees) {
      const att = getAttendance.get(emp.id, month) || {};
      const absentDays = Number(att.absent_days || 0);
      const halfDays = Number(att.half_days || 0);
      const unpaidUnits = absentDays + halfDays * 0.5;
      const perDayPay = Number(emp.basic_salary || 0) / 30;
      const unpaidDeduction = Math.round(perDayPay * unpaidUnits * 100) / 100;
      const totalDeductions = Number(emp.pf_deduction || 0) + Number(emp.tax_deduction || 0);
      const netSalary = Math.max(
        0,
        Math.round((Number(emp.basic_salary || 0) - totalDeductions - unpaidDeduction) * 100) / 100
      );

      upsertPayroll.run(
        emp.id,
        month,
        emp.basic_salary, 
        emp.pf_deduction,
        emp.tax_deduction,
        absentDays,
        halfDays,
        unpaidDeduction,
        netSalary
      );
    }
  });

  runTx();
  return employees.length;
}

function getPayrollHistory(month) {
  const sql = month
    ? `
      SELECT p.*, u.name, u.email, u.role, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      WHERE p.month = ?
      ORDER BY p.month DESC, u.name ASC
    `
    : `
      SELECT p.*, u.name, u.email, u.role, u.department, u.designation
      FROM payroll_runs p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.month DESC, u.name ASC
    `;

  return month ? db.prepare(sql).all(month) : db.prepare(sql).all();
}

// Login: email_hash lookup + bcrypt password compare
app.post('/api/auth/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const emailHash = db.hashEmail(email);

  const user = db
    .prepare(`
      SELECT id, name, email, password_hash, role, phone, department, designation, joining_date, status
      FROM users
      WHERE email_hash = ?
    `)
    .get(emailHash);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  if (user.status !== 'active') {
    return res.status(403).json({ message: 'Account is inactive. Contact Admin.' });
  }

  const { password_hash, ...safeUser } = user;
  return res.json({ user: safeUser });
});

// Admin: search, filter, pagination oda users list
app.get('/api/admin/users', (req, res) => {
  const search = (req.query.search || '').trim().toLowerCase();
  const role = (req.query.role || '').trim().toLowerCase();
  const status = (req.query.status || '').trim().toLowerCase();
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.max(1, parseInt(req.query.limit || '6', 10));
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(
      LOWER(u.name) LIKE ? OR
      LOWER(u.email) LIKE ? OR
      LOWER(u.department) LIKE ? OR
      LOWER(u.designation) LIKE ?
    )`);
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }

  if (role && role !== 'all') {
    conditions.push('u.role = ?');
    params.push(role);
  }

  if (status && status !== 'all') {
    conditions.push('u.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS count FROM users u ${whereClause}`)
    .get(...params);

  const users = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.phone, u.department,
        u.designation, u.joining_date, u.status,
        COALESCE(s.basic_salary, 0) AS basic_salary,
        COALESCE(s.pf_deduction, 0) AS pf_deduction,
        COALESCE(s.tax_deduction, 0) AS tax_deduction
      FROM users u
      LEFT JOIN salary_structures s ON s.user_id = u.id
      ${whereClause}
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

  res.json({
    users,
    pagination: {
      page,
      limit,
      total: totalRow.count,
      totalPages: Math.max(1, Math.ceil(totalRow.count / limit))
    },
    summary
  });
});

// Admin: pudhu user create panni email_hash + bcrypt password_hash save panra API
app.post('/api/admin/users', (req, res) => {
  const {
    name,
    email,
    password = 'User@123',
    role,
    phone = '',
    department = '',
    designation = '',
    joining_date = '',
    status = 'active',
    basic_salary = 0,
    pf_deduction = 0,
    tax_deduction = 0
  } = req.body;

  if (!name || !email || !role) {
    return res.status(400).json({ message: 'Name, email, and role are required.' });
  }

  try {
    const cleanEmail = email.trim().toLowerCase();
    const emailHash = db.hashEmail(cleanEmail);
    const passwordHash = bcrypt.hashSync(password, 10);

    const info = db
      .prepare(`
        INSERT INTO users (name, email, email_hash, password_hash, role, phone, department, designation, joining_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        cleanEmail,
        emailHash,
        passwordHash,
        role,
        phone.trim(),
        department.trim(),
        designation.trim(),
        joining_date,
        status
      );

    db.prepare(`
      INSERT INTO salary_structures (user_id, basic_salary, pf_deduction, tax_deduction)
      VALUES (?, ?, ?, ?)
    `).run(
      info.lastInsertRowid,
      Number(basic_salary) || 0,
      Number(pf_deduction) || 0,
      Number(tax_deduction) || 0
    );

    return res.status(201).json({ id: info.lastInsertRowid, message: 'User created.' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Email already exists.' });
    }
    return res.status(500).json({ message: 'Failed to create user.' });
  }
});

// Admin: user details, email_hash, optional password and salary edit
app.put('/api/admin/users/:id', (req, res) => {
  const userId = Number(req.params.id);
  const {
    name,
    email,
    password,
    role,
    phone = '',
    department = '',
    designation = '',
    joining_date = '',
    status = 'active',
    basic_salary = 0,
    pf_deduction = 0,
    tax_deduction = 0
  } = req.body;

  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!existing) {
    return res.status(404).json({ message: 'User not found.' });
  }

  try {
    const cleanEmail = email.trim().toLowerCase();
    const emailHash = db.hashEmail(cleanEmail);

    if (password && password.trim()) {
      const passwordHash = bcrypt.hashSync(password, 10);
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, email_hash = ?, password_hash = ?, role = ?, phone = ?, department = ?, designation = ?, joining_date = ?, status = ?
        WHERE id = ?
      `).run(
        name.trim(),
        cleanEmail,
        emailHash,
        passwordHash,
        role,
        phone.trim(),
        department.trim(),
        designation.trim(),
        joining_date,
        status,
        userId
      );
    } else {
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, email_hash = ?, role = ?, phone = ?, department = ?, designation = ?, joining_date = ?, status = ?
        WHERE id = ?
      `).run(
        name.trim(),
        cleanEmail,
        emailHash,
        role,
        phone.trim(),
        department.trim(),
        designation.trim(),
        joining_date,
        status,
        userId
      );
    }

    db.prepare(`
      INSERT INTO salary_structures (user_id, basic_salary, pf_deduction, tax_deduction, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        basic_salary = excluded.basic_salary,
        pf_deduction = excluded.pf_deduction,
        tax_deduction = excluded.tax_deduction,
        updated_at = CURRENT_TIMESTAMP
    `).run(
      userId,
      Number(basic_salary) || 0,
      Number(pf_deduction) || 0,
      Number(tax_deduction) || 0
    );

    return res.json({ message: 'User updated.' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Email already exists.' });
    }
    return res.status(500).json({ message: 'Failed to update user.' });
  }
});

// Admin: user activate / deactivate
app.patch('/api/admin/users/:id/status', (req, res) => {
  const userId = Number(req.params.id);
  const { status } = req.body;

  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const info = db
    .prepare('UPDATE users SET status = ? WHERE id = ?')
    .run(status, userId);

  if (info.changes === 0) {
    return res.status(404).json({ message: 'User not found.' });
  }

  return res.json({ message: `User marked as ${status}.` });
});

// Admin: user details + salary + attendance summary total view btn:
app.get('/api/admin/users/:id/details', (req, res) => {
  const userId = Number(req.params.id);
  const month = (req.query.month || new Date().toISOString().slice(0, 7)).trim();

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
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_days,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
        SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) AS half_days,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_days
      FROM attendance
      WHERE user_id = ? AND substr(work_date, 1, 7) = ?
    `)
    .get(userId, month);

  return res.json({ user, month, attendanceSummary });
});

// Admin: monthly payroll run (net = basic - pf - tax - unpaid_absence) pyroll btn:
app.post('/api/admin/payroll/run', (req, res) => {
  const month = (req.body.month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ message: 'Valid month (YYYY-MM) is required.' });
  }

  const count = runMonthlyPayroll(month);
  return res.json({ message: `Payroll generated for ${month}.`, count });
});

// Admin: payroll history / payslips list each month data btn:
app.get('/api/admin/payroll', (req, res) => {
  const month = (req.query.month || '').trim();
  return res.json({ payroll: getPayrollHistory(month) });
});

// HR: monthly attendance records + per-employee monthly summary month btn:
app.get('/api/hr/attendance', (req, res) => {
  const month = (req.query.month || new Date().toISOString().slice(0, 7)).trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ message: 'Valid month (YYYY-MM) is required.' });
  }

  const summary = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.department, u.designation, u.status,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0) AS present_days,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_days,
        COALESCE(SUM(CASE WHEN a.status = 'half_day' THEN 1 ELSE 0 END), 0) AS half_days,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0) AS late_days
      FROM users u
      LEFT JOIN attendance a
        ON a.user_id = u.id AND substr(a.work_date, 1, 7) = ?
      WHERE u.role IN ('employee', 'hr')
      GROUP BY u.id
      ORDER BY u.name ASC
    `)
    .all(month);

  const records = db
    .prepare(`
      SELECT
        a.id, a.user_id, a.work_date, a.status, a.check_in, a.check_out, a.note,
        u.name, u.department
      FROM attendance a
      JOIN users u ON u.id = a.user_id
      WHERE substr(a.work_date, 1, 7) = ?
      ORDER BY a.work_date DESC, u.name ASC
    `)
    .all(month);

  return res.json({ month, summary, records });
});

// HR: mark or correct daily attendance
app.put('/api/hr/attendance', (req, res) => {
  const userId = Number(req.body.user_id);
  const workDate = (req.body.work_date || '').trim();
  const status = (req.body.status || '').trim();
  const checkIn = (req.body.check_in || '').trim();
  const checkOut = (req.body.check_out || '').trim();
  const note = (req.body.note || '').trim();

  const allowedStatuses = ['present', 'absent', 'half_day', 'late'];
  if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate) || !allowedStatuses.includes(status)) {
    return res.status(400).json({
      message: 'Valid user_id, work_date (YYYY-MM-DD), and status are required.'
    });
  }

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }

  db.prepare(`
    INSERT INTO attendance (user_id, work_date, status, check_in, check_out, note)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, work_date) DO UPDATE SET
      status = excluded.status,
      check_in = excluded.check_in,
      check_out = excluded.check_out,
      note = excluded.note
  `).run(userId, workDate, status, checkIn || null, checkOut || null, note);

  return res.json({ message: 'Attendance saved.' });
});

// HR: monthly payroll run
app.post('/api/hr/payroll/run', (req, res) => {
  const month = (req.body.month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ message: 'Valid month (YYYY-MM) is required.' });
  }

  const count = runMonthlyPayroll(month);
  return res.json({ message: `Payroll generated for ${month}.`, count });
});

// HR: payroll history / payslips list
app.get('/api/hr/payroll', (req, res) => {
  const month = (req.query.month || '').trim();
  return res.json({ payroll: getPayrollHistory(month) });
});

// Employee: show  own profile + salary structure 
app.get('/api/employee/profile/:userId', (req, res) => {
  const userId = Number(req.params.userId);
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

// Employee: check-in for today (auto late if after 09:45)
app.post('/api/employee/attendance/check-in', (req, res) => {
  const userId = Number(req.body.user_id);
  if (!userId) return res.status(400).json({ message: 'user_id is required.' });

  const now = new Date();
  const workDate = now.toISOString().slice(0, 10);
  const checkIn = now.toTimeString().slice(0, 5);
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

// Employee: check-out for today (half_day if < 4 hours, else keep existing/present)
app.post('/api/employee/attendance/check-out', (req, res) => {
  const userId = Number(req.body.user_id);
  if (!userId) return res.status(400).json({ message: 'user_id is required.' });

  const now = new Date();
  const workDate = now.toISOString().slice(0, 10);
  const checkOut = now.toTimeString().slice(0, 5);

  const row = db
    .prepare('SELECT id, status, check_in, check_out FROM attendance WHERE user_id = ? AND work_date = ?')
    .get(userId, workDate);

  if (!row || !row.check_in) {
    return res.status(400).json({ message: 'Check in first before checking out.' });
  }

  const [inH, inM] = row.check_in.split(':').map(Number);
  const [outH, outM] = checkOut.split(':').map(Number);
  const workedHours = (outH * 60 + outM - (inH * 60 + inM)) / 60;
  const nextStatus = workedHours < 4 ? 'half_day' : row.status;

  db.prepare(`
    UPDATE attendance
    SET check_out = ?, status = ?
    WHERE id = ?
  `).run(checkOut, nextStatus, row.id);

  return res.json({
    message: `Checked out at ${checkOut}.`,
    work_date: workDate,
    check_out: checkOut,
    status: nextStatus
  });
});

// Employee: own monthly attendance + summary
app.get('/api/employee/attendance/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  const month = (req.query.month || new Date().toISOString().slice(0, 7)).trim();

  const records = db
    .prepare(`
      SELECT id, work_date, status, check_in, check_out, note
      FROM attendance
      WHERE user_id = ? AND substr(work_date, 1, 7) = ?
      ORDER BY work_date DESC
    `)
    .all(userId, month);

  const summary = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) AS present_days,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) AS absent_days,
        COALESCE(SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END), 0) AS half_days,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0) AS late_days
      FROM attendance
      WHERE user_id = ? AND substr(work_date, 1, 7) = ?
    `)
    .get(userId, month);

  return res.json({ month, summary, records });
});

// Employee: own payslips
app.get('/api/employee/payslips/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  const month = (req.query.month || '').trim();

  const rows = month
    ? db
        .prepare(`
          SELECT * FROM payroll_runs
          WHERE user_id = ? AND month = ?
          ORDER BY month DESC
        `)
        .all(userId, month)
    : db
        .prepare(`
          SELECT * FROM payroll_runs
          WHERE user_id = ?
          ORDER BY month DESC
        `)
        .all(userId);

  return res.json({ payslips: rows });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});