import { useState } from 'react';
import Button from '../ui/Button';
import { Select } from '../ui/FormControls';
import Modal from '../ui/Modal';

function AssigneeForm({ users, initialAssigneeId, onConfirm, submitting }) {
  const [selectedUserId, setSelectedUserId] = useState(initialAssigneeId || '');

  const options = users.map((user) => ({
    value: user.id,
    label: `${user.name} (${user.email})`,
  }));

  const handleSubmit = (event) => {
    event.preventDefault();
    onConfirm(selectedUserId || null);
  };

  return (
    <form id="change-assignee-form" onSubmit={handleSubmit}>
      <Select
        id="change-assignee-select"
        label="Assigned developer"
        placeholder="Unassigned"
        options={options}
        value={selectedUserId}
        onChange={(event) => setSelectedUserId(event.target.value)}
        helperText="Only the incident creator may change assignment while Open or Investigating."
        disabled={submitting}
      />
    </form>
  );
}

function ChangeAssigneeModal({
  open,
  onClose,
  onConfirm,
  users,
  currentAssigneeId,
  submitting = false,
}) {
  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Change Assigned Developer"
      description="Assign or reassign a registered workspace engineer to investigate this incident."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="change-assignee-form" loading={submitting}>
            {submitting ? 'Updating...' : 'Update Assignee'}
          </Button>
        </>
      }
    >
      {open ? (
        <AssigneeForm
          users={users}
          initialAssigneeId={currentAssigneeId}
          onConfirm={onConfirm}
          submitting={submitting}
        />
      ) : null}
    </Modal>
  );
}

export default ChangeAssigneeModal;
