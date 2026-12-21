import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { INITIAL_MOCK_INCIDENTS, MOCK_USERS } from './data/mockData';
import { TOKEN_STORAGE_KEY } from './services/api';
import * as authService from './services/authService';
import * as dashboardService from './services/dashboardService';
import * as incidentService from './services/incidentService';
import * as userService from './services/userService';
import { computeDashboardSummary } from './utils/formatters';
import App from './App';

vi.mock('./services/authService');
vi.mock('./services/dashboardService');
vi.mock('./services/incidentService');
vi.mock('./services/userService');

const ACTIVE_USER = {
  id: MOCK_USERS[0].id,
  name: MOCK_USERS[0].name,
  email: MOCK_USERS[0].email,
};

function LocationProbe() {
  const { pathname } = useLocation();
  return <div data-testid="current-pathname">{pathname}</div>;
}

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LocationProbe />
      <App />
    </MemoryRouter>
  );
}

describe('App routing, protected routes, profile management, sidebar UX, and dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();

    authService.fetchCurrentUser.mockResolvedValue({
      success: true,
      data: { user: ACTIVE_USER },
    });
    authService.updateCurrentUserProfileRequest.mockImplementation(async ({ name }) => ({
      success: true,
      message: 'Profile updated successfully',
      data: { user: { ...ACTIVE_USER, name } },
    }));
    dashboardService.fetchDashboardSummary.mockResolvedValue({
      success: true,
      data: { summary: computeDashboardSummary(INITIAL_MOCK_INCIDENTS) },
    });
    incidentService.fetchIncidents.mockResolvedValue({
      success: true,
      data: {
        incidents: INITIAL_MOCK_INCIDENTS.slice(0, 10),
        pagination: {
          page: 1,
          limit: 10,
          total: INITIAL_MOCK_INCIDENTS.length,
          totalPages: 2,
        },
      },
    });
    userService.fetchAssignees.mockResolvedValue({
      success: true,
      data: { users: MOCK_USERS },
    });
  });

  it('renders login directly on / when unauthenticated and redirects protected routes to /', async () => {
    const { unmount } = renderApp('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(dashboardService.fetchDashboardSummary).not.toHaveBeenCalled();

    unmount();

    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('current-pathname')).toHaveTextContent('/');
    expect(dashboardService.fetchDashboardSummary).not.toHaveBeenCalled();
  });

  it('renders live dashboard with single page-level Report Incident button, full user name in Header, and zero preview badges', async () => {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-session-jwt');
    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText('Total Incidents')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(authService.fetchCurrentUser).toHaveBeenCalledTimes(1);
    expect(dashboardService.fetchDashboardSummary).toHaveBeenCalledTimes(1);

    // Header has NO duplicate Report Incident button — only main page header + sidebar nav item
    const header = screen.getByRole('banner');
    expect(
      within(header).queryByRole('link', { name: /report incident/i })
    ).not.toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getAllByRole('link', { name: /report incident/i })).toHaveLength(1);

    // Full name visible in header profile trigger
    expect(within(header).getByText(ACTIVE_USER.name)).toBeInTheDocument();

    // Confirm no sample/preview labels exist
    expect(screen.queryByText(/m5 preview/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/preview member/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /preview empty state/i })).not.toBeInTheDocument();

    const logoImages = screen.getAllByAltText('IncidentDesk');
    expect(logoImages.length).toBeGreaterThan(0);
    expect(logoImages[0].tagName).toBe('IMG');
  });

  it('opens profile dropdown, edits user name via PATCH /api/auth/me, updates Header & Sidebar, and signs out cleanly', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-session-jwt');
    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Total Incidents')).toBeInTheDocument();
    });

    const header = screen.getByRole('banner');
    await user.click(
      within(header).getByRole('button', { name: `Profile menu for ${ACTIVE_USER.name}` })
    );

    const menu = screen.getByRole('menu', { name: 'Account menu' });
    expect(within(menu).getByText(ACTIVE_USER.email)).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Edit Profile' }));
    const dialog = screen.getByRole('dialog');

    const nameInput = within(dialog).getByLabelText(/full name/i);
    fireEvent.change(nameInput, { target: { value: 'A' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));
    expect(
      within(dialog).getByText('Full name must be between 2 and 80 characters')
    ).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Atharv S. Harde' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(authService.updateCurrentUserProfileRequest).toHaveBeenCalledWith({
      name: 'Atharv S. Harde',
    });

    // Both Header and Sidebar immediately reflect the updated name
    expect(within(header).getByText('Atharv S. Harde')).toBeInTheDocument();
    expect(screen.getAllByText('Atharv S. Harde').length).toBeGreaterThanOrEqual(2);

    // Sign Out from profile dropdown clears sessionStorage and navigates to /login
    await user.click(
      within(header).getByRole('button', { name: 'Profile menu for Atharv S. Harde' })
    );
    await user.click(screen.getByRole('menuitem', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('expands a collapsed sidebar when any navigation link is clicked and keeps mobile drawer working', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-session-jwt');
    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Total Incidents')).toBeInTheDocument();
    });

    // Collapse desktop sidebar
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();

    // Clicking Incidents while collapsed navigates AND expands the sidebar
    const primaryNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    await user.click(within(primaryNav).getByRole('link', { name: 'Incidents' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();

    // Mobile drawer still opens and closes properly
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const mobileDrawer = screen.getByLabelText('Mobile navigation');
    expect(mobileDrawer).toBeInTheDocument();
    await user.click(within(mobileDrawer).getByRole('button', { name: 'Close navigation menu' }));
    await waitFor(() => {
      expect(screen.queryByLabelText('Mobile navigation')).not.toBeInTheDocument();
    });
  });

  it('renders live empty workspace state when /api/dashboard/summary reports zero incidents', async () => {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-session-jwt');
    dashboardService.fetchDashboardSummary.mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalIncidents: 0,
          openIncidents: 0,
          investigatingIncidents: 0,
          criticalIncidents: 0,
          resolvedIncidents: 0,
          closedIncidents: 0,
        },
      },
    });
    incidentService.fetchIncidents.mockResolvedValue({
      success: true,
      data: {
        incidents: [],
        pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
      },
    });

    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('No incidents in this workspace yet')).toBeInTheDocument();
    });
  });

  it('renders a long full profile name in Header and dropdown without truncation classes', async () => {
    const user = userEvent.setup();
    const longUser = {
      id: ACTIVE_USER.id,
      name: 'Alexander Bartholomew Kensington',
      email: 'alexander.bartholomew.kensington@example.com',
    };
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'valid-session-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      success: true,
      data: { user: longUser },
    });

    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Total Incidents')).toBeInTheDocument();
    });

    const header = screen.getByRole('banner');
    const nameEl = within(header).getByText(longUser.name);
    expect(nameEl).toBeInTheDocument();
    expect(nameEl.className).not.toContain('id-truncate');

    await user.click(
      within(header).getByRole('button', { name: `Profile menu for ${longUser.name}` })
    );
    const menu = screen.getByRole('menu', { name: 'Account menu' });
    expect(within(menu).getByText(longUser.name).className).not.toContain('id-truncate');
    expect(within(menu).getByText(longUser.email).className).not.toContain('id-truncate');
  });

  it('renders the 404 NotFoundPage for unknown routes', () => {
    renderApp('/unknown-route-xyz');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toBeInTheDocument();
  });
});
