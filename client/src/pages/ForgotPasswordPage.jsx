import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import Button from '../components/ui/Button';
import { Input } from '../components/ui/FormControls';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { forgotPasswordRequest } from '../services/authService';
import { validateForgotPasswordForm } from '../utils/validators';

const DEFAULT_SUCCESS_MESSAGE =
  'If an account exists for this email address, password reset instructions will be sent.';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateForgotPasswordForm({ email });
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await forgotPasswordRequest({ email: email.trim() });
      setSubmittedMessage(response?.message || DEFAULT_SUCCESS_MESSAGE);
    } catch (error) {
      setServerError(
        error.message || 'Unable to process your password reset request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mb-4">
        <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--id-text-primary)' }}>
          Forgot your password?
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--id-text-secondary)', marginTop: '6px' }}>
          Enter your registered email address and we will send you a secure link to reset your
          password.
        </p>
      </div>

      {submittedMessage ? (
        <div className="d-flex flex-column gap-4">
          <div
            className="id-alert-banner"
            role="status"
            style={{
              background: 'var(--id-sev-low-bg)',
              borderColor: 'var(--id-sev-low-border)',
              color: 'var(--id-sev-low-text)',
            }}
          >
            <CheckCircle2
              size={18}
              style={{ flexShrink: 0, marginTop: '2px' }}
              aria-hidden="true"
            />
            <div style={{ fontSize: '0.84rem', lineHeight: 1.55 }}>{submittedMessage}</div>
          </div>

          <p style={{ fontSize: '0.8125rem', color: 'var(--id-text-secondary)', lineHeight: 1.55 }}>
            Check your inbox and spam folder. Reset links expire after 15 minutes and can only be
            used once.
          </p>

          <div className="d-flex flex-column gap-2">
            <Button to="/login" fullWidth size="lg">
              Back to login
            </Button>
            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                setSubmittedMessage('');
                setEmail('');
                setErrors({});
              }}
            >
              Try a different email address
            </Button>
          </div>
        </div>
      ) : (
        <>
          {serverError ? (
            <div className="id-alert-banner id-alert-danger mb-4" role="alert">
              <AlertCircle
                size={18}
                style={{ flexShrink: 0, marginTop: '2px' }}
                aria-hidden="true"
              />
              <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>{serverError}</div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="d-flex flex-column gap-3">
            <Input
              id="forgot-email"
              name="email"
              type="email"
              label="Registered email"
              required
              autoComplete="email"
              placeholder="engineer@company.com"
              leftIcon={Mail}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) {
                  setErrors({});
                }
                if (serverError) {
                  setServerError('');
                }
              }}
              error={errors.email}
              disabled={submitting}
            />

            <Button type="submit" fullWidth size="lg" loading={submitting} className="mt-2">
              {submitting ? 'Sending reset link...' : 'Send reset link'}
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
        </>
      )}
    </PageTransition>
  );
}

export default ForgotPasswordPage;
