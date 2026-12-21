import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { INCIDENT_SEVERITIES } from '../../utils/constants';

const SEVERITY_COLORS = {
  Low: '#16A34A',
  Medium: '#D97706',
  High: '#EA580C',
  Critical: '#DC2626',
};

const STATUS_COLORS = {
  Open: '#2563EB',
  Investigating: '#4F46E5',
  Resolved: '#16A34A',
  Closed: '#64748B',
};

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const entry = payload[0];
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid var(--id-border)',
        borderRadius: '10px',
        padding: '8px 12px',
        boxShadow: 'var(--id-shadow-md)',
        fontSize: '0.8125rem',
      }}
    >
      <div style={{ fontWeight: 600, color: 'var(--id-text-primary)' }}>{label || entry.name}</div>
      <div style={{ color: 'var(--id-text-secondary)', marginTop: '2px' }} className="id-tabular">
        {entry.value} {entry.value === 1 ? 'incident' : 'incidents'}
      </div>
    </div>
  );
}

function AnalyticsCharts({ incidents, summary }) {
  const severityData = INCIDENT_SEVERITIES.map((severity) => ({
    name: severity,
    count: incidents.filter((item) => item.severity === severity).length,
    color: SEVERITY_COLORS[severity],
  }));

  const statusData = [
    { name: 'Open', value: summary.openIncidents, color: STATUS_COLORS.Open },
    {
      name: 'Investigating',
      value: summary.investigatingIncidents,
      color: STATUS_COLORS.Investigating,
    },
    { name: 'Resolved', value: summary.resolvedIncidents, color: STATUS_COLORS.Resolved },
    { name: 'Closed', value: summary.closedIncidents, color: STATUS_COLORS.Closed },
  ];

  const isSeveritySampled = summary.totalIncidents > incidents.length;

  return (
    <div className="id-charts-grid">
      <Card>
        <CardHeader
          title="Incidents by Severity"
          subtitle={
            isSeveritySampled
              ? `Distribution across the latest ${incidents.length} incidents`
              : 'Workspace distribution across severity tiers'
          }
        />
        <CardBody>
          <div className="id-chart-wrap" aria-label="Incidents by severity chart">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 480, height: 240 }}
            >
              <BarChart data={severityData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E5EAF2' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(79, 70, 229, 0.05)' }} />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {severityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Incidents by Status"
          subtitle="Live workspace breakdown across lifecycle stages"
        />
        <CardBody>
          <div className="id-donut-layout">
            <div className="id-donut-chart-wrap" aria-label="Incidents by status chart">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 240, height: 220 }}
              >
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={3}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="id-donut-legend">
              {statusData.map((entry) => (
                <div
                  key={entry.name}
                  className="d-flex align-items-center justify-content-between gap-2 px-3 py-2"
                  style={{
                    borderRadius: 'var(--id-radius-md)',
                    background: 'var(--id-surface-subtle)',
                    border: '1px solid var(--id-border-subtle)',
                    fontSize: '0.8125rem',
                  }}
                >
                  <span className="d-inline-flex align-items-center gap-2">
                    <span
                      style={{
                        width: '9px',
                        height: '9px',
                        borderRadius: '50%',
                        background: entry.color,
                        flexShrink: 0,
                      }}
                      aria-hidden="true"
                    />
                    <span style={{ color: 'var(--id-text-primary)', fontWeight: 500 }}>
                      {entry.name}
                    </span>
                  </span>
                  <span
                    className="id-tabular"
                    style={{ fontWeight: 700, color: 'var(--id-text-primary)' }}
                  >
                    {entry.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

export default AnalyticsCharts;
