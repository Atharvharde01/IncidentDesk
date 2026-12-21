import { useState } from 'react';
import {
  INCIDENT_ENVIRONMENTS,
  INCIDENT_FIELD_LIMITS,
  INCIDENT_SEVERITIES,
} from '../../utils/constants';
import { validateIncidentForm } from '../../utils/validators';
import Button from '../ui/Button';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Input, Select, Textarea } from '../ui/FormControls';

function IncidentForm({
  initialValues = {
    title: '',
    description: '',
    affectedService: '',
    environment: 'Production',
    severity: 'Medium',
    assignedTo: '',
  },
  users = [],
  submitLabel = 'Create Incident',
  cancelTo = '/incidents',
  submitting = false,
  onSubmit,
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});

  const handleFieldChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationErrors = validateIncidentForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    onSubmit({
      title: values.title.trim(),
      description: values.description.trim(),
      affectedService: values.affectedService.trim(),
      environment: values.environment,
      severity: values.severity,
      assignedTo: values.assignedTo || null,
    });
  };

  const assigneeOptions = users.map((user) => ({
    value: user.id,
    label: `${user.name} (${user.email})`,
  }));

  return (
    <form onSubmit={handleSubmit} noValidate className="id-form-container d-flex flex-column gap-4">
      <Card>
        <CardHeader
          title="Incident Details"
          subtitle="Provide a clear summary and technical context for responders."
        />
        <CardBody className="d-flex flex-column gap-4">
          <Input
            id="incident-title"
            name="title"
            label="Incident title"
            required
            placeholder="e.g., Payment API returning HTTP 500 on checkout capture"
            value={values.title}
            onChange={handleFieldChange('title')}
            error={errors.title}
            helperText={`${INCIDENT_FIELD_LIMITS.titleMin}–${INCIDENT_FIELD_LIMITS.titleMax} characters.`}
            maxLength={INCIDENT_FIELD_LIMITS.titleMax}
            disabled={submitting}
          />

          <Input
            id="incident-service"
            name="affectedService"
            label="Affected service"
            required
            placeholder="e.g., Payment Service, Authentication Service, Database Service"
            value={values.affectedService}
            onChange={handleFieldChange('affectedService')}
            error={errors.affectedService}
            helperText={`Name of the impacted application or service (${INCIDENT_FIELD_LIMITS.affectedServiceMin}–${INCIDENT_FIELD_LIMITS.affectedServiceMax} characters).`}
            maxLength={INCIDENT_FIELD_LIMITS.affectedServiceMax}
            disabled={submitting}
          />

          <Textarea
            id="incident-description"
            name="description"
            label="Problem description"
            required
            placeholder="Describe observed symptoms, scope of user impact, and relevant error codes or reproduction steps..."
            value={values.description}
            onChange={handleFieldChange('description')}
            error={errors.description}
            maxLength={INCIDENT_FIELD_LIMITS.descriptionMax}
            helperText="Include observable behavior and impacted endpoints to speed up investigation."
            disabled={submitting}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Classification & Assignment"
          subtitle="Set the affected environment, severity tier, and optional developer owner."
        />
        <CardBody className="d-flex flex-column gap-4">
          <div className="id-form-grid-2">
            <Select
              id="incident-environment"
              name="environment"
              label="Environment"
              required
              options={INCIDENT_ENVIRONMENTS}
              value={values.environment}
              onChange={handleFieldChange('environment')}
              error={errors.environment}
              helperText="Backend defaults to Production if unspecified."
              disabled={submitting}
            />

            <Select
              id="incident-severity"
              name="severity"
              label="Severity"
              required
              options={INCIDENT_SEVERITIES}
              value={values.severity}
              onChange={handleFieldChange('severity')}
              error={errors.severity}
              helperText="Backend defaults to Medium if unspecified."
              disabled={submitting}
            />
          </div>

          <Select
            id="incident-assignee"
            name="assignedTo"
            label="Assigned developer"
            placeholder="Unassigned (assign later)"
            options={assigneeOptions}
            value={values.assignedTo}
            onChange={handleFieldChange('assignedTo')}
            helperText="Optional. Choose a workspace developer to investigate this incident."
            disabled={submitting}
          />

          <div className="id-form-actions">
            <Button to={cancelTo} variant="outline" disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {submitLabel}
            </Button>
          </div>
        </CardBody>
      </Card>
    </form>
  );
}

export default IncidentForm;
