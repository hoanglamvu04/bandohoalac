import '../public-pages-v13.css';
import { useState } from 'react';
import { LogIn, Sparkles } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Login() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', totpCode: '', recoveryCode: '' });
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(form);
      showToast('Đăng nhập thành công. Chào mừng trở lại!', 'success');
      const from = location.state?.from;
      const returnTo = from?.pathname
        ? from.pathname + (from.search || '')
        : '/';
      navigate(returnTo, { replace: true });
    } catch (err) {
      if (err.code === 'TWO_FACTOR_REQUIRED' || err.code === 'TWO_FACTOR_INVALID') {
        setNeedsTwoFactor(true);
      }
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page page-container hm-pages-v13">
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow"><Sparkles size={15} /> HOLA MAPS</span>
        <h1>Đăng nhập</h1>
        <p className="auth-subtitle">Đăng nhập để đóng góp địa điểm, lưu yêu thích và theo dõi điểm Explorer của bạn.</p>

        <label>Email
          <input type="email" name="email" required value={form.email} onChange={updateField} placeholder="you@example.com" />
        </label>
        <label>Mật khẩu
          <input type="password" name="password" required value={form.password} onChange={updateField} placeholder="••••••••" />
        </label>

        {needsTwoFactor && !useRecoveryCode && (
          <label>Mã xác thực 2 lớp
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              name="totpCode"
              required
              minLength={6}
              maxLength={6}
              value={form.totpCode}
              onChange={updateField}
              placeholder="000000"
            />
          </label>
        )}

        {needsTwoFactor && useRecoveryCode && (
          <label>Mã khôi phục
            <input
              name="recoveryCode"
              required
              minLength={12}
              maxLength={32}
              value={form.recoveryCode}
              onChange={updateField}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              autoComplete="off"
            />
          </label>
        )}

        {needsTwoFactor && (
          <button
            className="auth-recovery-toggle"
            type="button"
            onClick={() => {
              setUseRecoveryCode((value) => !value);
              setForm((current) => ({ ...current, totpCode: '', recoveryCode: '' }));
              setError('');
            }}
          >
            {useRecoveryCode ? 'Dùng mã Authenticator' : 'Mất Authenticator? Dùng mã khôi phục'}
          </button>
        )}

        {error && <div className="form-status error">{error}</div>}

        <button className="primary-action wide" type="submit" disabled={submitting}>
          <LogIn size={18} /> {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        <p className="auth-switch">Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link></p>
      </form>
    </main>
  );
}
