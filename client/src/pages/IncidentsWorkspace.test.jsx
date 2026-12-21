import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { INITIAL_MOCK_INCIDENTS, MOCK_USERS } from '../data/mockData';
import { TOKEN_STORAGE_KEY } from '../services/api';
import * as authService from '../services/authService';
import * as incidentService from '../services/incidentService';
import * as userService from '../services/userService';
import App from '../App';

vi.mock('../services/authService');
vi.mock('../services/incidentService');
vi.mock('../services/userService');

const ATHARV = {
  id: MOCK_USERS[0].id,
  name: MOCK_USERS[0].name,
  email: MOCK_USERS[0].email,
};

const PRIYA = {
  id: MOCK_USERS[1].id,
  name: MOCK_USERS[1].name,
  email: MOCK_USERS[1].email,
};

function renderRoute(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

describe('Connected Incidents workspace: live API search, filters, CRUD, lifecycle, and permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-jwt-token');

    authService.fetchCurrentUser.mockResolvedValue({
      success: true,
      data: { user: ATHARV },
    });
    userService.fetchAssignees.mockResolvedValue({
      success: true,
      data: { users: MOCK_USERS },
    });
  });

  it('fetches paginated incidents with server-side search and status filters', async () => {
    const user = userEvent.setup();
    incidentService.fetchIncidents.mockImplementation(async (params = {}) => {
      const filtered = INITIAL_MOCK_INCIDENTS.filter((item) => {
        if (params.status && item.status !== params.status) return false;
        if (
          params.search &&
          !`${item.title} ${item.description} ${item.affectedService}`
            .toLowerCase()
            .includes(params.search.toLowerCase())
        ) {
          return false;
        }
        return true;
      });
      const page = params.page || 1;
      const limit = params.limit || 10;
      const slice = filtered.slice((page - 1) * limit, page * limit);
      return {
        success: true,
        data: {
          incidents: slice,
          pagination: {
            page,
            limit,
            total: filtered.length,
            totalPages: filtered.length === 0 ? 0 : Math.ceil(filtered.length / limit),
          },
        },
      };
    });

    renderRoute('/incidents');

    await waitFor(() => {
      expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => {
      expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search incidents'), { target: { value: 'Payment' } });
    await waitFor(() => {
      expect(screen.getByText(/matching incident/i)).toHaveTextContent(
        'Showing 1 matching incident'
      );
    });

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'Closed');
    await waitFor(() => {
      expect(screen.getByText('No matching incidents found')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    await waitFor(() => {
      expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    });
  });

  it('submits ONLY allowed M4 fields on Create Incident and redirects after server confirmation', async () => {
    const user = userEvent.setup();
    const createdIncident = {
      ...INITIAL_MOCK_INCIDENTS[0],
      id: '6766ca20b3e2a10012349999',
      title: 'Cache cluster failover timeout',
      affectedService: 'Cache Service',
      description: 'Read requests timed out during failover.',
      environment: 'Staging',
      severity: 'High',
      status: 'Open',
      assignedTo: null,
      createdBy: ATHARV,
    };
    incidentService.createIncidentRequest.mockResolvedValue({
      success: true,
      data: { incident: createdIncident },
    });
    incidentService.fetchIncidentById.mockResolvedValue({
      success: true,
      data: { incident: createdIncident },
    });

    renderRoute('/incidents/new');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Report Incident' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/incident title/i), {
      target: { value: 'Cache cluster failover timeout' },
    });
    fireEvent.change(screen.getByLabelText(/affected service/i), {
      target: { value: 'Cache Service' },
    });
    fireEvent.change(screen.getByLabelText(/problem description/i), {
      target: { value: 'Read requests timed out during failover.' },
    });
    await user.selectOptions(screen.getByLabelText(/environment/i), 'Staging');
    await user.selectOptions(screen.getByLabelText(/severity/i), 'High');
    await user.click(screen.getByRole('button', { name: 'Create Incident' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Cache cluster failover timeout' })
      ).toBeInTheDocument();
    });

    const submittedPayload = incidentService.createIncidentRequest.mock.calls[0][0];
    expect(submittedPayload).toEqual({
      title: 'Cache cluster failover timeout',
      description: 'Read requests timed out during failover.',
      affectedService: 'Cache Service',
      environment: 'Staging',
      severity: 'High',
    });
    expect(submittedPayload.createdBy).toBeUndefined();
    expect(submittedPayload.status).toBeUndefined();
    expect(submittedPayload.resolvedAt).toBeUndefined();
    expect(submittedPayload.closedAt).toBeUndefined();
  });

  it('executes full live workflow Open -> Investigating -> Resolved (notes required) -> Closed', async () => {
    const user = userEvent.setup();
    let currentIncident = { ...INITIAL_MOCK_INCIDENTS[0] }; // Open, created by Atharv

    incidentService.fetchIncidentById.mockImplementation(async () => ({
      success: true,
      data: { incident: currentIncident },
    }));
    incidentService.updateIncidentStatusRequest.mockImplementation(async (_id, payload) => {
      currentIncident = {
        ...currentIncident,
        status: payload.status,
        resolutionNotes: payload.resolutionNotes ?? currentIncident.resolutionNotes,
        resolvedAt:
          payload.status === 'Resolved' ? '2026-12-21T15:00:00.000Z' : currentIncident.resolvedAt,
        closedAt: payload.status === 'Closed' ? '2026-12-21T16:00:00.000Z' : null,
      };
      return { success: true, data: { incident: currentIncident } };
    });

    renderRoute(`/incidents/${currentIncident.id}`);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: currentIncident.title })).toBeInTheDocument();
    });

    // Open -> Investigating
    await user.click(screen.getByRole('button', { name: /start investigation/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /resolve incident/i })).toBeInTheDocument();
    });
    expect(incidentService.updateIncidentStatusRequest).toHaveBeenCalledWith(currentIncident.id, {
      status: 'Investigating',
    });

    // Investigating -> Resolved (requires notes; info banner removed)
    await user.click(screen.getByRole('button', { name: /resolve incident/i }));
    const resolveDialog = screen.getByRole('dialog');
    expect(within(resolveDialog).queryByText(/records a server-managed/i)).not.toBeInTheDocument();
    expect(within(resolveDialog).getByText('0/3000 characters')).toBeInTheDocument();
    expect(within(resolveDialog).queryByText(/records a server-managed/i)).not.toBeInTheDocument();
    expect(within(resolveDialog).getByText('0/3000 characters')).toBeInTheDocument();
    await user.click(within(resolveDialog).getByRole('button', { name: 'Mark as Resolved' }));
    expect(within(resolveDialog).getByText(/resolution notes are required/i)).toBeInTheDocument();

    fireEvent.change(within(resolveDialog).getByLabelText(/resolution notes/i), {
      target: { value: 'Rolled back timeout configuration and verified EU captures.' },
    });
    await user.click(within(resolveDialog).getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      screen.getByText('Rolled back timeout configuration and verified EU captures.')
    ).toBeInTheDocument();

    // Resolved -> Closed
    await user.click(screen.getByRole('button', { name: /close incident/i }));
    const closeDialog = screen.getByRole('dialog');
    await user.click(within(closeDialog).getByRole('button', { name: 'Close Incident' }));

    await waitFor(() => {
      expect(
        screen.getByText(/this incident is closed\. reopening is not enabled/i)
      ).toBeInTheDocument();
    });
  });

  it('supports reassigning and deleting an Open incident via live PATCH and DELETE endpoints', async () => {
    const user = userEvent.setup();
    let currentIncident = { ...INITIAL_MOCK_INCIDENTS[0] };

    incidentService.fetchIncidentById.mockImplementation(async () => ({
      success: true,
      data: { incident: currentIncident },
    }));
    incidentService.updateIncidentRequest.mockImplementation(async (_id, payload) => {
      const nextAssignee = MOCK_USERS.find((u) => u.id === payload.assignedTo) || null;
      currentIncident = { ...currentIncident, assignedTo: nextAssignee };
      return { success: true, data: { incident: currentIncident } };
    });
    incidentService.deleteIncidentRequest.mockResolvedValue({
      success: true,
      data: { id: currentIncident.id },
    });
    incidentService.fetchIncidents.mockResolvedValue({
      success: true,
      data: { incidents: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } },
    });

    renderRoute(`/incidents/${currentIncident.id}`);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /reassign/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /reassign/i }));
    const dialog = screen.getByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText(/assigned developer/i),
      MOCK_USERS[2].id
    );
    await user.click(within(dialog).getByRole('button', { name: 'Update Assignee' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(screen.getByRole('main')).getByText(MOCK_USERS[2].name)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    const deleteDialog = screen.getByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete Incident' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
    });
    expect(incidentService.deleteIncidentRequest).toHaveBeenCalledWith(currentIncident.id);
  });

  it('enforces Resolved edit lock and creator-only edit permissions on EditIncidentPage', async () => {
    // 1. Resolved incident is locked
    incidentService.fetchIncidentById.mockResolvedValue({
      success: true,
      data: { incident: INITIAL_MOCK_INCIDENTS[4] }, // Resolved, created by Atharv
    });

    renderRoute(`/incidents/${INITIAL_MOCK_INCIDENTS[4].id}/edit`);
    await waitFor(() => {
      expect(screen.getByText('Editing is locked for Resolved incidents')).toBeInTheDocument();
    });
  });

  it('blocks non-creator edits and allows creator updates through PATCH /api/incidents/:id', async () => {
    const user = userEvent.setup();
    const priyasIncident = { ...INITIAL_MOCK_INCIDENTS[1] }; // Investigating, created by Priya

    incidentService.fetchIncidentById.mockResolvedValue({
      success: true,
      data: { incident: priyasIncident },
    });

    // Logged in as Atharv (assignee, not creator) -> blocked
    const { unmount } = renderRoute(`/incidents/${priyasIncident.id}/edit`);
    await waitFor(() => {
      expect(screen.getByText('Creator permission required')).toBeInTheDocument();
    });
    unmount();

    // Logged in as Priya (creator) -> allowed to save changes
    authService.fetchCurrentUser.mockResolvedValue({
      success: true,
      data: { user: PRIYA },
    });
    const updatedIncident = {
      ...priyasIncident,
      title: 'Primary MongoDB read replica latency > 3.5s',
    };
    incidentService.updateIncidentRequest.mockResolvedValue({
      success: true,
      data: { incident: updatedIncident },
    });
    incidentService.fetchIncidentById
      .mockResolvedValueOnce({ success: true, data: { incident: priyasIncident } })
      .mockResolvedValueOnce({ success: true, data: { incident: updatedIncident } });

    renderRoute(`/incidents/${priyasIncident.id}/edit`);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/incident title/i), {
      target: { value: 'Primary MongoDB read replica latency > 3.5s' },
    });
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Primary MongoDB read replica latency > 3.5s' })
      ).toBeInTheDocument();
    });
    expect(incidentService.updateIncidentRequest).toHaveBeenCalledWith(
      priyasIncident.id,
      expect.objectContaining({
        title: 'Primary MongoDB read replica latency > 3.5s',
      })
    );
  });
});
