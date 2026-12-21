import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-react';
import {
  INCIDENT_ENVIRONMENTS,
  INCIDENT_FIELD_LIMITS,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../../utils/constants';
import Button from '../ui/Button';

function IncidentFiltersBar({ filters, onChange, onReset, users, totalMatches, hasActiveFilters }) {
  return (
    <div className="id-filters-bar">
      <div className="id-filters-primary">
        <div className="id-input-wrap">
          <span className="id-input-icon-left" aria-hidden="true">
            <Search size={15} />
          </span>
          <label htmlFor="incident-search" className="id-sr-only">
            Search incidents
          </label>
          <input
            id="incident-search"
            type="search"
            className="id-input has-left-icon has-right-action"
            placeholder="Search title, description, or service..."
            maxLength={INCIDENT_FIELD_LIMITS.searchMax}
            value={filters.search}
            onChange={(event) => onChange('search', event.target.value)}
          />
          {filters.search ? (
            <button
              type="button"
              className="id-input-action-right"
              onClick={() => onChange('search', '')}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>

        <div>
          <label htmlFor="filter-status" className="id-sr-only">
            Filter by status
          </label>
          <select
            id="filter-status"
            className="id-select"
            value={filters.status}
            onChange={(event) => onChange('status', event.target.value)}
          >
            <option value="">All statuses</option>
            {INCIDENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-severity" className="id-sr-only">
            Filter by severity
          </label>
          <select
            id="filter-severity"
            className="id-select"
            value={filters.severity}
            onChange={(event) => onChange('severity', event.target.value)}
          >
            <option value="">All severities</option>
            {INCIDENT_SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-environment" className="id-sr-only">
            Filter by environment
          </label>
          <select
            id="filter-environment"
            className="id-select"
            value={filters.environment}
            onChange={(event) => onChange('environment', event.target.value)}
          >
            <option value="">All environments</option>
            {INCIDENT_ENVIRONMENTS.map((environment) => (
              <option key={environment} value={environment}>
                {environment}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-assignee" className="id-sr-only">
            Filter by assigned developer
          </label>
          <select
            id="filter-assignee"
            className="id-select"
            value={filters.assignedTo}
            onChange={(event) => onChange('assignedTo', event.target.value)}
          >
            <option value="">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-creator" className="id-sr-only">
            Filter by creator
          </label>
          <select
            id="filter-creator"
            className="id-select"
            value={filters.createdBy}
            onChange={(event) => onChange('createdBy', event.target.value)}
          >
            <option value="">All creators</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="id-filters-meta">
        <span
          style={{ fontSize: '0.8125rem', color: 'var(--id-text-secondary)' }}
          className="id-tabular"
        >
          Showing <strong>{totalMatches}</strong> matching{' '}
          {totalMatches === 1 ? 'incident' : 'incidents'}
        </span>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="d-inline-flex align-items-center gap-2">
            <ArrowUpDown size={14} style={{ color: 'var(--id-text-muted)' }} aria-hidden="true" />
            <label htmlFor="sort-incidents" className="id-sr-only">
              Sort incidents
            </label>
            <select
              id="sort-incidents"
              className="id-select"
              style={{ height: '34px', width: 'auto', minWidth: '142px', fontSize: '0.8rem' }}
              value={filters.sort}
              onChange={(event) => onChange('sort', event.target.value)}
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </div>

          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" leftIcon={RotateCcw} onClick={onReset}>
              Clear filters
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default IncidentFiltersBar;
