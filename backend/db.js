const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const db = new Database(path.join(__dirname, 'hrm.db'));

// Mail ID-ah SHA-256 hash format-ku maathura helper
function hashEmail(email) {
  return crypto
    .createHash('sha256')
    .update(email.trim().toLowerCase())
    .digest('hex');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    email_hash TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'hr', 'employee')),
    phone TEXT DEFAULT '',
    department TEXT DEFAULT '',
    designation TEXT DEFAULT '',
    joining_date TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS salary_structures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    basic_salary REAL NOT NULL DEFAULT 0,
    pf_deduction REAL NOT NULL DEFAULT 0,
    tax_deduction REAL NOT NULL DEFAULT 0,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    work_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present', 'absent', 'half_day', 'late')),
    check_in TEXT,
    check_out TEXT,
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, work_date),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS payroll_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    month TEXT NOT NULL,
    basic_salary REAL NOT NULL DEFAULT 0,
    pf_deduction REAL NOT NULL DEFAULT 0,
    tax_deduction REAL NOT NULL DEFAULT 0,
    absent_days INTEGER NOT NULL DEFAULT 0,
    half_days INTEGER NOT NULL DEFAULT 0,
    unpaid_absence_deduction REAL NOT NULL DEFAULT 0,
    net_salary REAL NOT NULL DEFAULT 0,
    generated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

`);

// Default Admin seed (email_hash + bcrypt password_hash)
const defaultAdminEmail = 'Dhakshina@gmail.com';
const defaultAdminEmailHash = hashEmail(defaultAdminEmail);
const adminExists = db
  .prepare('SELECT id FROM users WHERE email_hash = ?')
  .get(defaultAdminEmailHash);

if (!adminExists) {
  const passwordHash = bcrypt.hashSync('dhakshina@22', 10);

  const result = db
    .prepare(`
      INSERT INTO users (name, email, email_hash, password_hash, role, phone, department, designation, joining_date, status)
      VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?, 'active')
    `)
    .run(
      'Arjun Admin',
      defaultAdminEmail,
      defaultAdminEmailHash,
      passwordHash,
      '9876543210',
      'Management',
      'System Admin',
      '2025-01-10'
    );

  db.prepare(`
    INSERT INTO salary_structures (user_id, basic_salary, pf_deduction, tax_deduction)
    VALUES (?, 60000, 3600, 5000)
  `).run(result.lastInsertRowid);
}

db.hashEmail = hashEmail;
module.exports = db;