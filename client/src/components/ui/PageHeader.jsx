import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

function PageHeader({ title, subtitle = null, backTo = null, backLabel = 'Back', actions = null }) {
  return (
    <div className="id-page-header">
      <div className="id-page-header-text">
        {backTo ? (
          <Link
            to={backTo}
            className="d-inline-flex align-items-center gap-1 mb-2"
            style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--id-text-secondary)' }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        ) : null}
        <h1 className="id-page-title">{title}</h1>
        {subtitle ? <p className="id-page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="id-page-actions">{actions}</div> : null}
    </div>
  );
}

export default PageHeader;
