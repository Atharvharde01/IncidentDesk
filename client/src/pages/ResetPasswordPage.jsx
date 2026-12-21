import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/FormControls';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { resetPasswordRequest } from '../services/authService';
import { PASSWORD_MAX_UTF8_BYTES, PASSWORD_MIN_LENGTH } from '../utils/constants';
import { getUtf8ByteLength, validateResetPasswordForm } from '../utils/validators';

const RESET_TOKEN_HEX_REGEX = /^[0-9a-f]{64}$/i;

function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [resetToken] = useState(() => {
    const params = new URLSearchParams(location.search);
    return (params.get('token') || '').trim();
  });

  const [tokenState, setTokenState] = useState(() =>
    RESET_TOKEN_HEX_REGEX.test(resetToken) ? 'valid' : 'invalid'
  );
  const [formData, setFormData] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetCompleted, setResetCompleted] = useState(false);

  // Immediately strip the sensitive reset token from the visible browser URL
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('token=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const passwordBytes = getUtf8ByteLength(formData.newPassword);

  const handleChange = (field) => (event) => {
    setFormData((prev) => ({ ...prev, [field]: event.target.value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (serverError) {
      setServerError('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateResetPasswordForm(formData);
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await resetPasswordRequest({
        token: resetToken,
        newPassword: formData.newPassword,
      });

      logout({ silent: true });
      setResetCompleted(true);
      toast.success('Password updated successfully. Please sign in with your new password.');
      navigate('/login', { replace: true, state: { passwordResetSuccess: true } });
    } catch (error) {
      const message = error.message || 'Unable to reset your password. Please try again.';
      if (error.status === 400 && /expired/i.test(message)) {
        setTokenState('expired');
      } else if (error.status === 400 && /invalid|already been used/i.test(message)) {
        setTokenState('invalid');
      } else {
        setServerError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (resetCompleted) {
    return (
      <PageTransition>
        <div className="d-flex flex-column align-items-center text-center gap-3 py-2">
          <div
            className="id-empty-icon"
            style={{ background: 'var(--id-sev-low-bg)', color: 'var(--id-sev-low-text)' }}
            aria-hidden="true"
          >
            <CheckCircle2 size={24} />
          </div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
            Password updated
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', lineHeight: 1.6 }}>
            Your password has been reset and previous sessions have been signed out. Sign in with
            your new password to continue.
          </p>
          <Button to="/login" fullWidth size="lg" className="mt-2">
            Continue to login
          </Button>
        </div>
      </PageTransition>
    );
  }

  if (tokenState === 'invalid' || tokenState === 'expired') {
    const isExpired = tokenState === 'expired';
    return (
      <PageTransition>
        <div className="d-flex flex-column align-items-center text-center gap-3 py-2">
          <div
            className="id-empty-icon"
            style={{
              background: isExpired ? 'var(--id-sev-medium-bg)' : 'var(--id-danger-soft)',
              color: isExpired ? 'var(--id-sev-medium-text)' : 'var(--id-danger)',
            }}
            aria-hidden="true"
          >
            {isExpired ? <Clock size={24} /> : <ShieldAlert size={24} />}
          </div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
            {isExpired ? 'Reset link expired' : 'Invalid reset link'}
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', lineHeight: 1.6 }}>
            {isExpired
              ? 'This password reset link has expired. For security, reset links remain active for 15 minutes.'
              : 'This password reset link is invalid, incomplete, or has already been used.'}
          </p>
          <div className="d-flex flex-column gap-2 w-100 mt-2">
            <Button to="/forgot-password" fullWidth size="lg">
              Request a new reset link
            </Button>
            <Button to="/login" variant="outline" fullWidth leftIcon={ArrowLeft}>
              Back to login
            </Button>
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="mb-4">
        <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
          Create a new password
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', marginTop: '6px' }}>
          Choose a strong password for your IncidentDesk account. Existing sessions will be signed
          out after reset.
        </p>
      </div>

      {serverError ? (
        <div className="id-alert-banner id-alert-danger mb-4" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>{serverError}</div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="d-flex flex-column gap-3">
        <Input
          id="reset-new-password"
          name="newPassword"
          type={showNewPassword ? 'text' : 'password'}
          label="New password"
          required
          autoComplete="new-password"
          placeholder="At least 8 characters"
          leftIcon={Lock}
          value={formData.newPassword}
          onChange={handleChange('newPassword')}
          error={errors.newPassword}
          helperText={`Minimum ${PASSWORD_MIN_LENGTH} characters, maximum ${PASSWORD_MAX_UTF8_BYTES} UTF-8 bytes (${passwordBytes}/${PASSWORD_MAX_UTF8_BYTES} bytes).`}
          disabled={submitting}
          rightAction={
            <button
              type="button"
              className="id-input-action-right"
              onClick={() => setShowNewPassword((prev) => !prev)}
              aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
            >
              {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        <Input
          id="reset-confirm-password"
          name="confirmPassword"
          type={showConfirmPassword ? 'text' : 'password'}
          label="Confirm new password"
          required
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          leftIcon={Lock}
          value={formData.confirmPassword}
          onChange={handleChange('confirmPassword')}
          error={errors.confirmPassword}
          disabled={submitting}
          rightAction={
            <button
              type="button"
              className="id-input-action-right"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            >
              {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        <Button type="submit" fullWidth size="lg" loading={submitting} className="mt-2">
          {submitting ? 'Updating password...' : 'Reset password'}
        </Button>
      </form>

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: '1px solid var(--id-border-subtle)', fontSize: '0.84rem' }}
      >
        <Link
          to="/login"
          className="d-inline-flex align-items-center gap-1"
          style={{ fontWeight: 600 }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to login</span>
        </Link>
      </div>
    </PageTransition>
  );
}

export default ResetPasswordPage;
