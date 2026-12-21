import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronRight, LogOut, Menu, Pencil } from 'lucide-react';
import EditProfileModal from '../components/profile/EditProfileModal';
import { useAuth } from '../context/AuthContext';
import { getUserInitials } from '../utils/formatters';

function getHeaderBreadcrumb(pathname) {
  if (pathname === '/dashboard') {
    return [{ label: 'Dashboard' }];
  }
  if (pathname === '/incidents') {
    return [{ label: 'Incidents' }];
  }
  if (pathname === '/incidents/new') {
    return [{ label: 'Incidents', to: '/incidents' }, { label: 'Report Incident' }];
  }
  if (pathname.startsWith('/incidents/') && pathname.endsWith('/edit')) {
    return [{ label: 'Incidents', to: '/incidents' }, { label: 'Edit Incident' }];
  }
  if (pathname.startsWith('/incidents/')) {
    return [{ label: 'Incidents', to: '/incidents' }, { label: 'Incident Details' }];
  }
  return [{ label: 'Workspace' }];
}

function Header({ onOpenMobileMenu }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const crumbs = getHeaderBreadcrumb(pathname);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const menuContainerRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleSignOut = () => {
    setMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header className="id-header">
        <div className="id-header-left">
          <button
            type="button"
            className="id-mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <Menu size={20} aria-hidden="true" />
          </button>

          <nav className="id-breadcrumb" aria-label="Breadcrumb">
            {crumbs.map((crumb, index) => {
              const isLast = index === crumbs.length - 1;
              return (
                <span key={crumb.label} className="d-inline-flex align-items-center gap-2 min-w-0">
                  {index > 0 ? <ChevronRight size={14} aria-hidden="true" /> : null}
                  {crumb.to && !isLast ? (
                    <Link
                      to={crumb.to}
                      className="id-truncate"
                      style={{ color: 'var(--id-text-secondary)' }}
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="id-breadcrumb-current id-truncate">{crumb.label}</span>
                  )}
                </span>
              );
            })}
          </nav>
        </div>

        <div className="id-header-right">
          {user ? (
            <div className="id-profile-menu-wrap" ref={menuContainerRef}>
              <button
                type="button"
                className={`id-profile-trigger ${menuOpen ? 'is-open' : ''}`}
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`Profile menu for ${user.name}`}
              >
                <span className="id-avatar id-avatar-sm" aria-hidden="true">
                  {getUserInitials(user.name)}
                </span>
                <span className="id-profile-trigger-name">{user.name}</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`id-profile-chevron ${menuOpen ? 'is-rotated' : ''}`}
                />
              </button>

              <AnimatePresence>
                {menuOpen ? (
                  <motion.div
                    role="menu"
                    aria-label="Account menu"
                    className="id-profile-popover"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="id-profile-menu-header">
                      <div className="id-profile-menu-name">{user.name}</div>
                      <div className="id-profile-menu-email">{user.email}</div>
                    </div>

                    <div className="id-profile-menu-list">
                      <button
                        type="button"
                        role="menuitem"
                        className="id-profile-menu-item"
                        onClick={() => {
                          setMenuOpen(false);
                          setEditProfileOpen(true);
                        }}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit Profile</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="id-profile-menu-item is-danger"
                        onClick={handleSignOut}
                      >
                        <LogOut size={15} aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : null}
        </div>
      </header>

      <EditProfileModal open={editProfileOpen} onClose={() => setEditProfileOpen(false)} />
    </>
  );
}

export default Header;
