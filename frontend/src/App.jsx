import { useState } from 'react';
import LoginPage from './pages/LoginPage';
import Admin from './components/Admin';
import HR from './components/HR';
import Employee from './components/Employee';
import './App.css';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('hrm_user');
    return saved ? JSON.parse(saved) : null;
  });

  const handleLoginSuccess = (loggedUser) => {
    localStorage.setItem('hrm_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('hrm_user');
    setUser(null);
  };

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  if (user.role === 'hr') {
    return <HR user={user} onLogout={handleLogout} />;
  }

  if (user.role === 'employee') {
    return <Employee user={user} onLogout={handleLogout} />;
  }

  return <Admin user={user} onLogout={handleLogout} />;
}