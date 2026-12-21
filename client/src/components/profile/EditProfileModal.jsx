import { useState } from 'react';
import { AlertCircle, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import Button from '../ui/Button';
import { Input } from '../ui/FormControls';
import Modal from '../ui/Modal';

function validateProfileName(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    return 'Full name is required';
  }
  if (trimmed.length < 2 || trimmed.length > 80) {
    return 'Full name must be between 2 and 80 characters';
  }
  return null;
}

function EditProfileForm({ initialName, email, onSuccess, onSubmittingChange, submitting }) {
  const { updateProfile } = useAuth();
  const [name, setName] = useState(initialName || '');
  const [fieldError, setFieldError] = useState('');
  const [serverError, setServerError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationError = validateProfileName(name);
    setFieldError(validationError || '');
    setServerError('');

    if (validationError) {
      return;
    }

    onSubmittingChange(true);
    try {
      await updateProfile({ name: name.trim() });
      toast.success('Profile updated successfully.');
      onSuccess();
    } catch (error) {
      const nameApiError = Array.isArray(error.errors)
        ? error.errors.find((item) => item.field === 'name')?.message
        : null;
      if (nameApiError) {
        setFieldError(nameApiError);
      } else {
        setServerError(error.message || 'Unable to update your profile. Please try again.');
      }
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form
      id="edit-profile-form"
      onSubmit={handleSubmit}
      noValidate
      className="d-flex flex-column gap-3"
    >
      {serverError ? (
        <div className="id-alert-banner id-alert-danger" role="alert">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>{serverError}</div>
        </div>
      ) : null}

      <Input
        id="profile-full-name"
        name="name"
        type="text"
        label="Full name"
        required
        autoComplete="name"
        placeholder="Enter your full name"
        leftIcon={User}
        maxLength={80}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (fieldError) setFieldError('');
          if (serverError) setServerError('');
        }}
        error={fieldError}
        helperText="2–80 characters shown across your workspace profile and incidents."
        disabled={submitting}
      />

      <Input
        id="profile-email-readonly"
        name="email"
        type="email"
        label="Email address"
        leftIcon={Mail}
        value={email || ''}
        readOnly
        disabled
        helperText="Your workspace login email cannot be changed here."
      />
    </form>
  );
}

function EditProfileModal({ open, onClose }) {
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (!submitting) {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Edit Profile"
      description="Update the display name shown on your IncidentDesk account."
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="edit-profile-form" loading={submitting}>
            {submitting ? 'Saving...' : 'Save Changes'}
          </Button>
        </>
      }
    >
      {open && user ? (
        <EditProfileForm
          initialName={user.name}
          email={user.email}
          onSuccess={onClose}
          onSubmittingChange={setSubmitting}
          submitting={submitting}
        />
      ) : null}
    </Modal>
  );
}

export default EditProfileModal;
