import { AlertTriangle, RotateCcw } from 'lucide-react';
import Button from './Button';

function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this section right now.',
  onRetry = null,
}) {
  return (
    <div className="id-empty-state" role="alert">
      <div
        className="id-empty-icon"
        style={{ background: 'var(--id-danger-soft)', color: 'var(--id-danger)' }}
        aria-hidden="true"
      >
        <AlertTriangle size={24} />
      </div>
      <h3 className="id-empty-title">{title}</h3>
      <p className="id-empty-desc">{description}</p>
      {onRetry ? (
        <div className="mt-2">
          <Button variant="outline" leftIcon={RotateCcw} onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export default ErrorState;
