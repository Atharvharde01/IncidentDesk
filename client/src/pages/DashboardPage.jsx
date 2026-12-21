import { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Archive,
  CheckCircle2,
  Flame,
  Layers,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import AnalyticsCharts from '../components/dashboard/AnalyticsCharts';
import MetricCard from '../components/dashboard/MetricCard';
import RecentIncidentsList from '../components/dashboard/RecentIncidentsList';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { PageTransition, StaggerContainer } from '../components/ui/MotionPrimitives';
import PageHeader from '../components/ui/PageHeader';
import Skeleton, { TableSkeleton } from '../components/ui/Skeleton';
import { fetchDashboardSummary } from '../services/dashboardService';
import { fetchIncidents } from '../services/incidentService';

const EMPTY_SUMMARY = {
  totalIncidents: 0,
  openIncidents: 0,
  investigatingIncidents: 0,
  criticalIncidents: 0,
  resolvedIncidents: 0,
  closedIncidents: 0,
};

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard">
      <div className="id-metrics-grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} padded>
            <div className="d-flex flex-column gap-3">
              <div className="d-flex justify-content-between align-items-center">
                <Skeleton width="55%" height="12px" />
                <Skeleton width="34px" height="34px" />
              </div>
              <Skeleton width="42%" height="28px" />
              <Skeleton width="68%" height="10px" />
            </div>
          </Card>
        ))}
      </div>
      <div className="id-charts-grid">
        <Card padded>
          <Skeleton width="40%" height="16px" className="mb-3" />
          <Skeleton width="100%" height="220px" />
        </Card>
        <Card padded>
          <Skeleton width="40%" height="16px" className="mb-3" />
          <Skeleton width="100%" height="220px" />
        </Card>
      </div>
      <Card>
        <TableSkeleton rows={5} />
      </Card>
    </div>
  );
}

function DashboardPage() {
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([fetchDashboardSummary(), fetchIncidents({ page: 1, limit: 100, sort: 'desc' })])
      .then(([summaryRes, incidentsRes]) => {
        if (!active) return;
        setSummary(summaryRes?.data?.summary || EMPTY_SUMMARY);
        setIncidents(incidentsRes?.data?.incidents || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load dashboard metrics.');
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const triggerReload = ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    setReloadTick((prev) => prev + 1);
  };

  const metricItems = [
    {
      label: 'Total Incidents',
      value: summary.totalIncidents,
      caption: 'Shared workspace',
      icon: Layers,
      tone: 'indigo',
      to: '/incidents',
    },
    {
      label: 'Open Incidents',
      value: summary.openIncidents,
      caption: 'Awaiting triage',
      icon: Activity,
      tone: 'blue',
      to: '/incidents?status=Open',
    },
    {
      label: 'Investigating',
      value: summary.investigatingIncidents,
      caption: 'Active response',
      icon: Search,
      tone: 'investigating',
      to: '/incidents?status=Investigating',
    },
    {
      label: 'Critical Incidents',
      value: summary.criticalIncidents,
      caption: 'Highest severity',
      icon: Flame,
      tone: 'critical',
      to: '/incidents?severity=Critical',
    },
    {
      label: 'Resolved',
      value: summary.resolvedIncidents,
      caption: 'Pending closure',
      icon: CheckCircle2,
      tone: 'green',
      to: '/incidents?status=Resolved',
    },
    {
      label: 'Closed',
      value: summary.closedIncidents,
      caption: 'Completed',
      icon: Archive,
      tone: 'slate',
      to: '/incidents?status=Closed',
    },
  ];

  return (
    <PageTransition>
      <PageHeader
        title="Dashboard"
        subtitle="Monitor, track, and manage incidents across your workspace."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={RefreshCw}
              loading={refreshing}
              disabled={loading}
              onClick={() => triggerReload({ isRefresh: true })}
            >
              Refresh
            </Button>
            <Button to="/incidents/new" leftIcon={Plus}>
              Report Incident
            </Button>
          </>
        }
      />

      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <Card>
          <ErrorState
            title="Could not load dashboard"
            description={error}
            onRetry={() => triggerReload()}
          />
        </Card>
      ) : (
        <>
          <StaggerContainer className="id-metrics-grid">
            {metricItems.map((metric) => (
              <MetricCard key={metric.label} {...metric} />
            ))}
          </StaggerContainer>

          {summary.totalIncidents === 0 ? (
            <Card>
              <EmptyState
                icon={AlertOctagon}
                title="No incidents in this workspace yet"
                description="Everything looks calm right now. When an application issue or service outage occurs, report it here to coordinate triage, ownership, and resolution."
                action={
                  <Button to="/incidents/new" leftIcon={Plus}>
                    Report First Incident
                  </Button>
                }
              />
            </Card>
          ) : (
            <>
              <AnalyticsCharts incidents={incidents} summary={summary} />
              <RecentIncidentsList incidents={incidents} />
            </>
          )}
        </>
      )}
    </PageTransition>
  );
}

export default DashboardPage;
