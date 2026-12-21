import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListChecks,
  LogOut,
  PlusCircle,
  X,
} from 'lucide-react';
import incidentDeskLogo from '../assets/incidentdesk-logo.svg';
import incidentDeskMark from '../assets/incidentdesk-mark.svg';
import { useAuth } from '../context/AuthContext';
import { getUserInitials } from '../utils/formatters';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Incidents', to: '/incidents', icon: ListChecks },
  { label: 'Report Incident', to: '/incidents/new', icon: PlusCircle },
];

function isNavItemActive(pathname, target) {
  if (target === '/incidents') {
    return (
      pathname === '/incidents' ||
      (pathname.startsWith('/incidents/') && pathname !== '/incidents/new')
    );
  }
  return pathname === target;
}

function SidebarContent({
  collapsed = false,
  onToggleCollapse = null,
  onExpandSidebar = null,
  onCloseMobile = null,
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleNavClick = () => {
    if (collapsed && onExpandSidebar) {
      onExpandSidebar();
    }
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const handleSignOut = () => {
    logout();
    if (onCloseMobile) {
      onCloseMobile();
    }
    navigate('/login', { replace: true });
  };

  return (
    <>
      <div className="id-sidebar-brand">
        <Link
          to="/dashboard"
          className="id-brand-link"
          onClick={handleNavClick}
          aria-label="IncidentDesk Dashboard"
        >
          <img
            src={collapsed ? incidentDeskMark : incidentDeskLogo}
            alt="IncidentDesk"
            className={collapsed ? 'id-brand-mark-img' : 'id-brand-logo-img'}
          />
        </Link>

        {onToggleCollapse ? (
          <button
            type="button"
            className="id-sidebar-collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        ) : null}

        {onCloseMobile ? (
          <button
            type="button"
            className="id-sidebar-collapse-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={15} />
          </button>
        ) : null}
      </div>

      <div className="id-sidebar-body">
        <nav aria-label="Primary navigation">
          {!collapsed ? <div className="id-nav-section-label">Workspace</div> : null}
          <div className="id-nav-list">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`id-nav-item ${active ? 'is-active' : ''}`}
                  onClick={handleNavClick}
                  aria-current={active ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                >
                  {active ? (
                    <motion.span
                      layoutId={onCloseMobile ? 'mobile-nav-pill' : 'desktop-nav-pill'}
                      className="id-nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <span className="id-nav-item-content">
                    <Icon size={18} aria-hidden="true" />
                    {!collapsed ? <span className="id-truncate">{item.label}</span> : null}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      <div className="id-sidebar-footer">
        {user ? (
          <div
            className="id-user-chip"
            title={collapsed ? `${user.name} (${user.email})` : undefined}
          >
            <span className="id-avatar" aria-hidden="true">
              {getUserInitials(user.name)}
            </span>
            {!collapsed ? (
              <div className="id-user-meta">
                <div className="id-user-name id-truncate">{user.name}</div>
                <div className="id-user-email id-truncate">{user.email}</div>
              </div>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          className="id-logout-btn"
          onClick={handleSignOut}
          aria-label="Sign out"
          title={collapsed ? 'Sign out' : undefined}
        >
          <LogOut size={16} aria-hidden="true" />
          {!collapsed ? <span>Sign out</span> : null}
        </button>
      </div>
    </>
  );
}

export default SidebarContent;
