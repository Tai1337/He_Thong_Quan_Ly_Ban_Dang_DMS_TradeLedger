import { useState, useEffect } from 'react';
import { Eye, EyeOff, Lock, User, AlertCircle, ArrowRight, X, HelpCircle } from 'lucide-react';
import { login } from '../../services/api';
import './Login.css';

const REMEMBERED_USER_KEY = 'dms_remembered_username';

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState(() => localStorage.getItem(REMEMBERED_USER_KEY) || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBERED_USER_KEY)));
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!showForgotModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowForgotModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForgotModal]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');


    if (username && password) {
      setLoading(true);
      try {
        const data = await login(username, password);
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_USER_KEY, username.trim());
        } else {
          localStorage.removeItem(REMEMBERED_USER_KEY);
        }
        if (data.accessToken) {
          localStorage.setItem('access_token', data.accessToken);
        }
        onLogin(data.user);
      } catch (error) {
        setErrorMsg(error.message || 'Không thể kết nối đến máy chủ Backend.');
      } finally {
        setLoading(false);
      }
    } else {
      setErrorMsg('Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu');
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        {/* Brand Header */}
        <div className="login-brand">
          <div className="login-brand-header">
            <img src="/logo.png" alt="Logo DMS TradeLedger" className="login-brand-logo" />
            <h1 className="login-title">DMS-NPP TradeLedger</h1>
          </div>
          <p className="login-subtitle">Hệ thống Quản lý Bán hàng, Mua hàng &amp; Tồn kho NPP</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {errorMsg && (
            <div className="error-message" role="alert">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}


          <div className="form-group">
            <label htmlFor="login-username">
              Tên đăng nhập / Email <span className="text-danger">*</span>
            </label>
            <div className="input-container">
              <User size={16} className="input-icon" />
              <input
                id="login-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: admin hoặc user@npp.com"
                autoComplete="username"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="login-password">
              Mật khẩu <span className="text-danger">*</span>
            </label>
            <div className="input-container password-field">
              <Lock size={16} className="input-icon" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu của bạn"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex="-1"
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <Eye size={17} /> : <EyeOff size={17} />}
              </button>
            </div>
          </div>

          <div className="login-options">
            <label className="checkbox-label" htmlFor="login-remember">
              <input
                id="login-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Ghi nhớ đăng nhập</span>
            </label>
            <button
              type="button"
              className="forgot-password"
              onClick={() => setShowForgotModal(true)}
            >
              Quên mật khẩu?
            </button>
          </div>

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? (
              <span>Đang xác thực...</span>
            ) : (
              <>
                <span>Đăng nhập vào hệ thống</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>

          <div className="demo-credentials">
            <span className="demo-label">Gợi ý đăng nhập thử nghiệm:</span>
            <code>admin@example.com / 123456</code>
          </div>
        </form>
      </div>

      {showForgotModal && (
        <div
          className="modal-backdrop login-forgot-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          onClick={(e) => e.target === e.currentTarget && setShowForgotModal(false)}
        >
          <div className="login-forgot-modal">
            <div className="login-forgot-header">
              <div className="login-forgot-title-wrap">
                <HelpCircle size={18} className="login-forgot-icon" />
                <h2 id="forgot-password-title">Hỗ trợ cấp lại mật khẩu</h2>
              </div>
              <button
                type="button"
                className="login-forgot-close"
                onClick={() => setShowForgotModal(false)}
                aria-label="Đóng hộp thoại"
              >
                <X size={18} />
              </button>
            </div>
            <div className="login-forgot-body">
              <p>
                Vì lý do bảo mật dữ liệu Nhà Phân Phối (DMS-NPP), tài khoản nội bộ không hỗ trợ tự đặt lại mật khẩu công khai.
              </p>
              <ul className="login-forgot-steps">
                <li>Liên hệ trực tiếp <strong>Quản trị viên hệ thống (ADMIN)</strong> hoặc Bộ phận IT NPP để đặt lại mật khẩu tạm thời.</li>
                <li>Tổng đài hỗ trợ kỹ thuật: <strong>1900-8888 (Nhánh 2)</strong>.</li>
                <li>Sau khi đăng nhập lại, hãy đổi sang mật khẩu cá nhân mới trong mục <strong>Hồ sơ → Đổi mật khẩu</strong>.</li>
              </ul>
            </div>
            <div className="login-forgot-footer">
              <button
                type="button"
                className="login-forgot-ok-btn"
                onClick={() => setShowForgotModal(false)}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
