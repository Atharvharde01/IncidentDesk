import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import incidentDeskLogo from '../assets/incidentdesk-logo.svg';
import Button from '../components/ui/Button';

const COMPACT_AUTH_MEDIA_QUERY = '(max-width: 1023px)';

const HIGHLIGHTS = [
  {
    icon: Activity,
    title: 'Structured Incident Lifecycle',
    description: 'Track issues cleanly from Open through Investigating, Resolved, and Closed.',
  },
  {
    icon: ShieldCheck,
    title: 'Clear Ownership & Accountability',
    description: 'Assign engineers, capture resolution notes, and maintain verifiable timestamps.',
  },
  {
    icon: CheckCircle2,
    title: 'Shared Workspace Visibility',
    description: 'Filter by severity, environment, or service so critical incidents surface first.',
  },
];

function getInitialCompactMatch() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(COMPACT_AUTH_MEDIA_QUERY).matches;
}

function AuthLayout() {
  const location = useLocation();
  const formPanelRef = useRef(null);

  const [isCompactViewport, setIsCompactViewport] = useState(getInitialCompactMatch);
  const [mobileFormRevealed, setMobileFormRevealed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia(COMPACT_AUTH_MEDIA_QUERY);
    const handleChange = (event) => {
      setIsCompactViewport(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  const isRegisterRoute = location.pathname === '/register';
  const isRecoveryRoute =
    location.pathname === '/forgot-password' || location.pathname === '/reset-password';
  const hasPasswordResetBanner = Boolean(location.state?.passwordResetSuccess);

  const showCompactForm =
    !isCompactViewport || mobileFormRevealed || isRecoveryRoute || hasPasswordResetBanner;

  const handleRevealAuthForm = () => {
    setMobileFormRevealed(true);
    requestAnimationFrame(() => {
      if (formPanelRef.current && typeof formPanelRef.current.scrollIntoView === 'function') {
        const prefersReduced =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        formPanelRef.current.scrollIntoView({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    });
  };

  return (
    <div className={`id-auth-shell ${isCompactViewport ? 'is-compact' : ''}`}>
      <section className="id-auth-brand-panel" aria-label="IncidentDesk platform overview">
        <div>
          <Link to="/login" className="id-brand-link" aria-label="IncidentDesk">
            <img src={incidentDeskLogo} alt="IncidentDesk" className="id-brand-logo-img" />
          </Link>
        </div>

        <div className="id-auth-brand-content">
          <div>
            <h1 className="id-auth-headline">
              Calm, structured incident response for software teams.
            </h1>
            <p className="id-auth-subtext mt-3">
              Report application outages, coordinate investigations, document resolutions, and keep
              every engineer aligned in one lightweight workspace.
            </p>
          </div>

          {isCompactViewport && !showCompactForm ? (
            <div className="id-auth-mobile-cta">
              <Button
                type="button"
                size="lg"
                fullWidth
                rightIcon={ArrowRight}
                onClick={handleRevealAuthForm}
              >
                {isRegisterRoute ? 'Create Account' : 'Sign In'}
              </Button>

              <p className="id-auth-mobile-cta-alt">
                {isRegisterRoute ? (
                  <>
                    Already have an account?{' '}
                    <Link
                      to="/login"
                      onClick={() => setMobileFormRevealed(true)}
                      style={{ fontWeight: 600 }}
                    >
                      Sign in
                    </Link>
                  </>
                ) : (
                  <>
                    New to IncidentDesk?{' '}
                    <Link
                      to="/register"
                      onClick={() => setMobileFormRevealed(true)}
                      style={{ fontWeight: 600 }}
                    >
                      Create an account
                    </Link>
                  </>
                )}
              </p>
            </div>
          ) : null}

          <ul className="id-auth-feature-list">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="id-auth-feature-item">
                  <span className="id-auth-feature-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        color: 'var(--id-text-primary)',
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--id-text-secondary)',
                        marginTop: '2px',
                      }}
                    >
                      {item.description}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="id-auth-brand-footer">IncidentDesk · Cloud Incident Management System</div>
      </section>

      <AnimatePresence initial={false}>
        {showCompactForm ? (
          <motion.main
            ref={formPanelRef}
            key="auth-form-panel"
            className="id-auth-form-panel"
            initial={isCompactViewport ? { opacity: 0, y: 18 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={isCompactViewport ? { opacity: 0, y: 12 } : undefined}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {isCompactViewport && !isRecoveryRoute ? (
              <div className="id-auth-mobile-back">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={ArrowLeft}
                  onClick={() => setMobileFormRevealed(false)}
                >
                  Back to overview
                </Button>
              </div>
            ) : null}

            <div className="id-auth-card">
              <Outlet />
            </div>
          </motion.main>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default AuthLayout;
