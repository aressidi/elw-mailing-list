import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnnualOverview } from '../../client/src/components/AnnualOverview.tsx';
import { mockFetch, requestedUrls, createWrapper } from './utils.tsx';

const YEARLY_DATA = {
  yearlyTotals: [
    { year: 2025, mailingsCount: 500, leadsCount: 20, dealsCount: 40, avgCostPerMailing: 1240, avgCostPerDeal: 3100, campaignCount: 2 },
    { year: 2026, mailingsCount: 800, leadsCount: 35, dealsCount: 60, avgCostPerMailing: 1000, avgCostPerDeal: 2000, campaignCount: 3 },
  ],
  stateBreakdown: [
    { year: 2025, state: 'NC', mailingsCount: 300, leadsCount: 12, dealsCount: 25 },
    { year: 2025, state: 'SC', mailingsCount: 200, leadsCount: 8, dealsCount: 15 },
    { year: 2026, state: 'FL', mailingsCount: 800, leadsCount: 35, dealsCount: 60 },
  ],
  countyBreakdown: [
    { year: 2025, state: 'NC', county: 'Wake', mailingsCount: 180 },
    { year: 2025, state: 'NC', county: 'Durham', mailingsCount: 120 },
    { year: 2026, state: 'FL', county: 'Miami-Dade', mailingsCount: 800 },
  ],
};

function renderView(data: unknown = YEARLY_DATA) {
  const fetchMock = mockFetch({
    '/api/dashboard/yearly': () => ({ body: { success: true, data } }),
  });
  const { Wrapper } = createWrapper();
  render(<AnnualOverview />, { wrapper: Wrapper });
  return fetchMock;
}

describe('AnnualOverview', () => {
  it('requests the all-years endpoint and renders the three analytics sections', async () => {
    const fetchMock = renderView();
    await screen.findByTestId('annual-overview');

    // The component scopes to "all years" by default.
    expect(requestedUrls(fetchMock)).toContain('/api/dashboard/yearly?years=all');

    // Section headers present.
    expect(screen.getByText('Total Mailings per Year')).toBeInTheDocument();
    expect(screen.getByText('State Breakdown')).toBeInTheDocument();
    expect(screen.getByText('Trend Analysis')).toBeInTheDocument();
  });

  it('renders every chart container', async () => {
    renderView();
    await screen.findByTestId('annual-overview');
    for (const id of [
      'chart-mailings-by-year',
      'chart-leads-deals',
      'chart-trends',
      'chart-campaigns',
      'chart-avg-deal-value',
    ]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });

  it('shows headline totals aggregated across all years by default', async () => {
    renderView();
    await screen.findByTestId('annual-overview');
    // Total mailings = 500 + 800 = 1,300
    expect(screen.getByText('1,300')).toBeInTheDocument();
    // YoY growth from 500 → 800 = +60.0%
    expect(within(screen.getByTestId('yoy-growth')).getByText(/\+60\.0%/)).toBeInTheDocument();
  });

  it('scopes the headline and state table when a year is selected', async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByTestId('annual-overview');

    // Both years' state rows are present under "Compare All".
    expect(screen.getByTestId('state-row-2025-NC')).toBeInTheDocument();
    expect(screen.getByTestId('state-row-2026-FL')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Select year'), '2025');

    // 2026 rows drop out; 2025 rows remain.
    await waitFor(() => expect(screen.queryByTestId('state-row-2026-FL')).not.toBeInTheDocument());
    expect(screen.getByTestId('state-row-2025-NC')).toBeInTheDocument();
    // Headline total mailings now reflects 2025 only (500).
    expect(screen.getByText('500')).toBeInTheDocument();
  });

  it('expands a state row to reveal its county drill-down, and collapses again', async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByTestId('annual-overview');

    // County detail hidden until the row is clicked.
    expect(screen.queryByTestId('county-detail-2025-NC')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('state-row-2025-NC'));

    const detail = await screen.findByTestId('county-detail-2025-NC');
    expect(within(detail).getByText('Wake')).toBeInTheDocument();
    expect(within(detail).getByText('Durham')).toBeInTheDocument();

    // Clicking again collapses it.
    await user.click(screen.getByTestId('state-row-2025-NC'));
    await waitFor(() => expect(screen.queryByTestId('county-detail-2025-NC')).not.toBeInTheDocument());
  });

  it('sorts the state table when a column header is clicked', async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByTestId('annual-overview');

    const bodyRows = () =>
      within(screen.getByTestId('state-breakdown-table'))
        .getAllByTestId(/^state-row-/)
        .map((r) => r.getAttribute('data-testid'));

    // Default sort: mailings descending → FL (800), NC (300), SC (200).
    expect(bodyRows()).toEqual(['state-row-2026-FL', 'state-row-2025-NC', 'state-row-2025-SC']);

    // Clicking the active "Mailings" header toggles to ascending → SC, NC, FL.
    await user.click(screen.getByRole('button', { name: /Mailings/i }));
    expect(bodyRows()).toEqual(['state-row-2025-SC', 'state-row-2025-NC', 'state-row-2026-FL']);
  });

  it('shows an empty state when there is no yearly data', async () => {
    renderView({ yearlyTotals: [], stateBreakdown: [], countyBreakdown: [] });
    expect(await screen.findByTestId('annual-overview-empty')).toBeInTheDocument();
    expect(screen.getByText('No data')).toBeInTheDocument();
  });
});
