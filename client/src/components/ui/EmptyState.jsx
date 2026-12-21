import { Inbox } from 'lucide-react';

function EmptyState({ icon: Icon = Inbox, title, description, action = null }) {
  return (
    <div className="id-empty-state">
      <div className="id-empty-icon" aria-hidden="true">
        <Icon size={24} />
      </div>
      <h3 className="id-empty-title">{title}</h3>
      <p className="id-empty-desc">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export default EmptyState;
