import { motion } from 'motion/react';
import { Check, Circle, Clock } from 'lucide-react';
import { INCIDENT_STATUSES } from '../../utils/constants';

function WorkflowProgress({ currentStatus }) {
  const currentIndex = INCIDENT_STATUSES.indexOf(currentStatus);

  return (
    <div className="id-stepper" role="list" aria-label="Incident lifecycle progress">
      {INCIDENT_STATUSES.map((stepStatus, index) => {
        const isCompleted = index < currentIndex || (currentStatus === 'Closed' && index === 3);
        const isCurrent = index === currentIndex && currentStatus !== 'Closed';

        const stateClass = isCompleted ? 'is-completed' : isCurrent ? 'is-current' : '';
        const stateText = isCompleted ? 'Completed' : isCurrent ? 'Current stage' : 'Upcoming';

        return (
          <motion.div
            key={stepStatus}
            role="listitem"
            layout
            className={`id-step ${stateClass}`.trim()}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <div className="id-step-header">
              <span className="id-step-icon" aria-hidden="true">
                {isCompleted ? (
                  <Check size={13} />
                ) : isCurrent ? (
                  <Clock size={13} />
                ) : (
                  <Circle size={10} />
                )}
              </span>
              <span className="id-step-label">{stepStatus}</span>
            </div>
            <span className="id-step-state">{stateText}</span>
          </motion.div>
        );
      })}
    </div>
  );
}

export default WorkflowProgress;
