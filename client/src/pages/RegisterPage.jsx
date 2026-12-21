import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/FormControls';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { PASSWORD_MAX_UTF8_BYTES, PASSWORD_MIN_LENGTH } from '../utils/constants';
import { getUtf8ByteLength, validateRegisterForm } from '../utils/validators';

function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const passwordBytes = getUtf8ByteLength(formData.password);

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
    const validationErrors = validateRegisterForm(formData);
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
      });
      toast.success('Account created. Welcome to IncidentDesk.');
      navigate('/dashboard', { replace: true });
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
      setServerError(error.message || 'Unable to create your account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mb-4">
        <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
          Create your account
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', marginTop: '6px' }}>
          Join the shared IncidentDesk workspace to report and resolve incidents.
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
          id="register-name"
          name="name"
          type="text"
          label="Full name"
          required
          autoComplete="name"
          placeholder="Atharv Harde"
          leftIcon={User}
          value={formData.name}
          onChange={handleChange('name')}
          error={errors.name}
          helperText="2–80 characters displayed on incidents you create or resolve."
          disabled={submitting}
        />

        <Input
          id="register-email"
          name="email"
          type="email"
          label="Work email"
          required
          autoComplete="email"
          placeholder="engineer@company.com"
          leftIcon={Mail}
          value={formData.email}
          onChange={handleChange('email')}
          error={errors.email}
          disabled={submitting}
        />

        <Input
          id="register-password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          label="Password"
          required
          autoComplete="new-password"
          placeholder="At least 8 characters"
          leftIcon={Lock}
          value={formData.password}
          onChange={handleChange('password')}
          error={errors.password}
          helperText={`Minimum ${PASSWORD_MIN_LENGTH} characters, maximum ${PASSWORD_MAX_UTF8_BYTES} UTF-8 bytes (${passwordBytes}/${PASSWORD_MAX_UTF8_BYTES} bytes).`}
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

        <Input
          id="register-confirm-password"
          name="confirmPassword"
          type={showConfirmPassword ? 'text' : 'password'}
          label="Confirm password"
          required
          autoComplete="new-password"
          placeholder="Re-enter your password"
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
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: '1px solid var(--id-border-subtle)', fontSize: '0.84rem' }}
      >
        <p style={{ color: 'var(--id-text-secondary)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </div>
    </PageTransition>
  );
}

export default RegisterPage;
