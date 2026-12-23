import { useState } from 'react';
import './LoginForm.css';

export default function LoginForm({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Login failed');
        return;
      }

      onLoginSuccess(data.user);
    } catch {
      setError('Backend port 5000- error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="login-card" onSubmit={handleSubmit}>
      <span className="login-badge">Employee Management System</span>
      <h1 className="login-title">Sign In</h1>
      <p className="login-subtitle">enter ur proper mail and password</p>

      {error && <div className="login-error">{error}</div>}

      <div className="field-group">
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          type="email"
          placeholder="Enter ur mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <label htmlFor="login-password">Password</label>
        <input
          id="login-password"
          type="password"
          placeholder="Enter ur password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>

      <button className="login-btn" type="submit" disabled={loading}>
        {loading ? 'Verifying...' : 'Login'}
      </button>

      <p className="login-hint">
        Set Up For Employee
      </p>
    </form>
  );
}