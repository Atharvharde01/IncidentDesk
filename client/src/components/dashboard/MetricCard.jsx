import { useNavigate } from 'react-router-dom';
import { StaggerItem } from '../ui/MotionPrimitives';

const TONE_STYLES = {
  indigo: {
    bg: 'var(--id-accent-soft)',
    color: 'var(--id-accent)',
  },
  blue: {
    bg: 'var(--id-status-open-bg)',
    color: 'var(--id-status-open-text)',
  },
  investigating: {
    bg: 'var(--id-status-investigating-bg)',
    color: 'var(--id-status-investigating-text)',
  },
  critical: {
    bg: 'var(--id-sev-critical-bg)',
    color: 'var(--id-sev-critical-text)',
  },
  green: {
    bg: 'var(--id-status-resolved-bg)',
    color: 'var(--id-status-resolved-text)',
  },
  slate: {
    bg: 'var(--id-status-closed-bg)',
    color: 'var(--id-status-closed-text)',
  },
};

function MetricCard({ label, value, caption, icon: Icon, tone = 'indigo', to = '/incidents' }) {
  const navigate = useNavigate();
  const palette = TONE_STYLES[tone] || TONE_STYLES.indigo;

  return (
    <StaggerItem>
      <button
        type="button"
        className="id-metric-card"
        onClick={() => navigate(to)}
        aria-label={`${label}: ${value}`}
      >
        <div className="id-metric-top">
          <span className="id-metric-label">{label}</span>
          <span
            className="id-metric-icon"
            style={{ background: palette.bg, color: palette.color }}
            aria-hidden="true"
          >
            <Icon size={17} />
          </span>
        </div>
        <div>
          <div className="id-metric-value id-tabular">{value}</div>
          {caption ? <div className="id-metric-caption mt-1">{caption}</div> : null}
        </div>
      </button>
    </StaggerItem>
  );
}

export default MetricCard;
