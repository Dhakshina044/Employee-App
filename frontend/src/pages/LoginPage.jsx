import LoginForm from '../components/LoginForm';
import './LoginPage.css';

export default function LoginPage({ onLoginSuccess }) {
  return (
    <main className="login-page">
      <LoginForm onLoginSuccess={onLoginSuccess} />
    </main>
  );
}