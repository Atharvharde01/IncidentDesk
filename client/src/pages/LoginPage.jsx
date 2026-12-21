import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/FormControls';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { validateLoginForm } from '../utils/validators';

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const passwordResetSuccess = Boolean(location.state?.passwordResetSuccess);
  const rawFrom = location.state?.from?.pathname;
  const redirectTarget =
    rawFrom && rawFrom !== '/' && rawFrom !== '/login' ? rawFrom : '/dashboard';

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
    const validationErrors = validateLoginForm(formData);
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await login({
        email: formData.email.trim(),
        password: formData.password,
      });

      toast.success('Signed in to IncidentDesk.');
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      if (Array.isArray(error.errors) && error.errors.length > 0) {
        const fieldMap = {};
        for (const item of error.errors) {
          if (item.field && item.message && !fieldMap[item.field]) {
            fieldMap[item.field] = item.message;
          }
        }
        if (Object.keys(fieldMap).length > 0) {
          setErrors(fieldMap);
        }
      }
      setServerError(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mb-4">
        <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
          Sign in to IncidentDesk
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', marginTop: '6px' }}>
          Enter your workspace email and password to access incident operations.
        </p>
      </div>

      {passwordResetSuccess ? (
        <div
          className="id-alert-banner mb-4"
          role="status"
          style={{
            background: 'var(--id-sev-low-bg)',
            borderColor: 'var(--id-sev-low-border)',
            color: 'var(--id-sev-low-text)',
          }}
        >
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>
            Your password has been updated. Sign in with your new password.
          </div>
        </div>
      ) : null}

      {serverError ? (
        <div className="id-alert-banner id-alert-danger mb-4" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>{serverError}</div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="d-flex flex-column gap-3">
        <Input
          id="login-email"
          name="email"
          type="email"
          label="Email address"
          required
          autoComplete="email"
          placeholder="engineer@company.com"
          leftIcon={Mail}
          value={formData.email}
          onChange={handleChange('email')}
          error={errors.email}
          disabled={submitting}
        />

        <div>
          <Input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            label="Password"
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            leftIcon={Lock}
            value={formData.password}
            onChange={handleChange('password')}
            error={errors.password}
            disabled={submitting}
            rightAction={
              <button
                type="button"
                className="id-input-action-right"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
          <div className="d-flex justify-content-end mt-1">
            <Link to="/forgot-password" style={{ fontSize: '0.8125rem', fontWeight: 500 }}>
              Forgot password?
            </Link>
          </div>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting} className="mt-2">
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: '1px solid var(--id-border-subtle)', fontSize: '0.84rem' }}
      >
        <p style={{ color: 'var(--id-text-secondary)' }}>
          Need a workspace account?{' '}
          <Link to="/register" style={{ fontWeight: 600 }}>
            Create an account
          </Link>
        </p>
      </div>
    </PageTransition>
  );
}

export default LoginPage;
