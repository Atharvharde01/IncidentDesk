import mongoose from 'mongoose';

export const INCIDENT_ENVIRONMENTS = Object.freeze(['Development', 'Staging', 'Production']);
export const INCIDENT_SEVERITIES = Object.freeze(['Low', 'Medium', 'High', 'Critical']);
export const INCIDENT_STATUSES = Object.freeze(['Open', 'Investigating', 'Resolved', 'Closed']);

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
    },
    affectedService: {
      type: String,
      required: [true, 'Affected service is required'],
      trim: true,
      maxlength: [100, 'Affected service cannot exceed 100 characters'],
    },
    environment: {
      type: String,
      enum: {
        values: INCIDENT_ENVIRONMENTS,
        message: 'Environment must be Development, Staging, or Production',
      },
      default: 'Production',
    },
    severity: {
      type: String,
      enum: {
        values: INCIDENT_SEVERITIES,
        message: 'Severity must be Low, Medium, High, or Critical',
      },
      default: 'Medium',
    },
    status: {
      type: String,
      enum: {
        values: INCIDENT_STATUSES,
        message: 'Status must be Open, Investigating, Resolved, or Closed',
      },
      default: 'Open',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporting user (createdBy) is required'],
    },
    resolutionNotes: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'incidents',
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ severity: 1, createdAt: -1 });
incidentSchema.index({ environment: 1, status: 1 });
incidentSchema.index({ assignedTo: 1, status: 1 });
incidentSchema.index({ createdBy: 1, createdAt: -1 });
incidentSchema.index({ createdAt: -1 });

const Incident = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);

export default Incident;
