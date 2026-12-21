import { useState } from 'react';
import { INCIDENT_FIELD_LIMITS } from '../../utils/constants';
import { validateResolutionNotes } from '../../utils/validators';
import Button from '../ui/Button';
import { Textarea } from '../ui/FormControls';
import Modal from '../ui/Modal';

function ResolveForm({ onConfirm, submitting }) {
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationError = validateResolutionNotes(notes);
    if (validationError) {
      setError(validationError);
      return;
    }
    onConfirm(notes.trim());
  };

  return (
    <form id="resolve-incident-form" onSubmit={handleSubmit} noValidate>
      <Textarea
        id="resolution-notes-input"
        name="resolutionNotes"
        label="Resolution notes"
        required
        placeholder="Explain what caused the incident, what fix was deployed, and how recovery was verified..."
        value={notes}
        onChange={(event) => {
          setNotes(event.target.value);
          if (error) {
            setError(null);
          }
        }}
        error={error}
        helperText={`${notes.length}/${INCIDENT_FIELD_LIMITS.resolutionNotesMax} characters`}
        maxLength={INCIDENT_FIELD_LIMITS.resolutionNotesMax}
        disabled={submitting}
      />
    </form>
  );
}

function ResolveIncidentModal({ open, onClose, onConfirm, incidentTitle, submitting = false }) {
  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Resolve Incident"
      description={`Document the root cause and fix applied for "${incidentTitle}".`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="resolve-incident-form" loading={submitting}>
            {submitting ? 'Resolving...' : 'Mark as Resolved'}
          </Button>
        </>
      }
    >
      {open ? <ResolveForm onConfirm={onConfirm} submitting={submitting} /> : null}
    </Modal>
  );
}

export default ResolveIncidentModal;
