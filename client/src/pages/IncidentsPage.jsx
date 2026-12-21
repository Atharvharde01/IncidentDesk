import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Inbox, Plus, SearchX } from 'lucide-react';
import { toast } from 'sonner';
import IncidentFiltersBar from '../components/incidents/IncidentFiltersBar';
import IncidentTable from '../components/incidents/IncidentTable';
import Pagination from '../components/incidents/Pagination';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import PageHeader from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { deleteIncidentRequest, fetchIncidents } from '../services/incidentService';
import { fetchAssignees } from '../services/userService';
import { INCIDENT_ENVIRONMENTS, INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '../utils/constants';

function IncidentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [filters, setFilters] = useState(() => ({
    search: searchParams.get('search') || '',
    status: INCIDENT_STATUSES.includes(searchParams.get('status'))
      ? searchParams.get('status')
      : '',
    severity: INCIDENT_SEVERITIES.includes(searchParams.get('severity'))
      ? searchParams.get('severity')
      : '',
    environment: INCIDENT_ENVIRONMENTS.includes(searchParams.get('environment'))
      ? searchParams.get('environment')
      : '',
    assignedTo: searchParams.get('assignedTo') || '',
    createdBy: searchParams.get('createdBy') || '',
    sort: searchParams.get('sort') === 'asc' ? 'asc' : 'desc',
  }));
  const [debouncedSearch, setDebouncedSearch] = useState(filters.search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  useEffect(() => {
    const nextParams = {};
    if (filters.search.trim()) nextParams.search = filters.search.trim();
    if (filters.status) nextParams.status = filters.status;
    if (filters.severity) nextParams.severity = filters.severity;
    if (filters.environment) nextParams.environment = filters.environment;
    if (filters.assignedTo) nextParams.assignedTo = filters.assignedTo;
    if (filters.createdBy) nextParams.createdBy = filters.createdBy;
    if (filters.sort !== 'desc') nextParams.sort = filters.sort;
    setSearchParams(nextParams, { replace: true });
  }, [filters, setSearchParams]);

  useEffect(() => {
    let active = true;
    fetchAssignees()
      .then((res) => {
        if (active) {
          setUsers(res?.data?.users || []);
        }
      })
      .catch(() => {
        // Assignees dropdown remains gracefully usable even if optional user lookup fails
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const params = {
      page,
      limit: pageSize,
      sort: filters.sort,
    };
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (filters.status) params.status = filters.status;
    if (filters.severity) params.severity = filters.severity;
    if (filters.environment) params.environment = filters.environment;
    if (filters.assignedTo) params.assignedTo = filters.assignedTo;
    if (filters.createdBy) params.createdBy = filters.createdBy;

    fetchIncidents(params)
      .then((response) => {
        if (!active) return;
        const data = response?.data || {};
        setIncidents(data.incidents || []);
        setPagination(
          data.pagination || {
            page,
            limit: pageSize,
            total: 0,
            totalPages: 0,
          }
        );
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load incidents.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    page,
    pageSize,
    debouncedSearch,
    filters.status,
    filters.severity,
    filters.environment,
    filters.assignedTo,
    filters.createdBy,
    filters.sort,
    reloadTick,
  ]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  };

  const handleFilterChange = (field, value) => {
    setLoading(true);
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setLoading(true);
    setFilters({
      search: '',
      status: '',
      severity: '',
      environment: '',
      assignedTo: '',
      createdBy: '',
      sort: 'desc',
    });
    setDebouncedSearch('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
    filters.status ||
    filters.severity ||
    filters.environment ||
    filters.assignedTo ||
    filters.createdBy
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await deleteIncidentRequest(deleteTarget.id);
      toast.success('Incident deleted successfully.');
      setDeleteTarget(null);
      setLoading(true);

      if (incidents.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        setReloadTick((prev) => prev + 1);
      }
    } catch (err) {
      toast.error(err.message || 'Unable to delete incident.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        title="Incidents"
        subtitle="Search, filter, assign, and manage software incidents across your shared workspace."
        actions={
          <Button to="/incidents/new" leftIcon={Plus}>
            Report Incident
          </Button>
        }
      />

      <Card>
        <IncidentFiltersBar
          filters={filters}
          onChange={handleFilterChange}
          onReset={handleResetFilters}
          users={users}
          totalMatches={pagination.total}
          hasActiveFilters={hasActiveFilters}
        />

        {loading ? (
          <TableSkeleton rows={6} />
        ) : error ? (
          <ErrorState title="Could not load incidents" description={error} onRetry={handleRetry} />
        ) : incidents.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              icon={SearchX}
              title="No matching incidents found"
              description={
                filters.search.trim()
                  ? `No incidents matched "${filters.search.trim()}" with the selected filters.`
                  : 'No incidents match the active filter criteria. Adjust or clear filters to see all incidents.'
              }
              action={
                <Button variant="outline" onClick={handleResetFilters}>
                  Clear all filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Inbox}
              title="No incidents reported yet"
              description="Your workspace currently has zero incidents. Report an incident to start tracking triage and resolution."
              action={
                <Button to="/incidents/new" leftIcon={Plus}>
                  Report Incident
                </Button>
              }
            />
          )
        ) : (
          <>
            <IncidentTable
              incidents={incidents}
              activeUserId={user?.id}
              onRequestDelete={setDeleteTarget}
            />
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Open Incident?"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}"? Deletion is only permitted while an incident is Open and can only be performed by its creator.`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete Incident'}
        variant="danger"
        loading={deleting}
      />
    </PageTransition>
  );
}

export default IncidentsPage;
