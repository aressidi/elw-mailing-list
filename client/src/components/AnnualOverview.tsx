import { Fragment, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Inbox,
  TrendingUp,
  TrendingDown,
  Send,
  DollarSign,
  ArrowUpDown,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card.tsx';
import { Badge } from './ui/Badge.tsx';
import {
  useDashboardYearly,
  YearlyTotal,
  YearlyStateBreakdown,
} from '../hooks/use-api.ts';
import { formatNumber, formatCurrency } from '../lib/format.ts';

const EMPTY = '- -';

type YearChoice = 'all' | number;
type StateSortKey = 'year' | 'state' | 'mailingsCount' | 'leadsCount' | 'dealsCount';

// A compact stat tile matching the dashboard's overview cards.
function StatTile({
  label,
  value,
  sub,
  icon: Icon,
  color,
  bgColor,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: typeof Send;
  color: string;
  bgColor: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`p-2 rounded-lg ${bgColor}`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-gray-600 truncate">{label}</p>
          <p className="text-xl font-bold text-gray-900">{value}</p>
          {sub && <p className="text-xs text-gray-400 truncate">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

// A sortable header cell for the state breakdown table.
function SortHeader({
  label,
  columnKey,
  sortKey,
  sortDesc,
  onSort,
  align = 'left',
}: {
  label: string;
  columnKey: StateSortKey;
  sortKey: StateSortKey;
  sortDesc: boolean;
  onSort: (k: StateSortKey) => void;
  align?: 'left' | 'right';
}) {
  const active = sortKey === columnKey;
  return (
    <th
      className={`px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        className={`inline-flex items-center gap-1 hover:text-gray-900 ${active ? 'text-gray-900' : ''}`}
      >
        {label}
        <ArrowUpDown className="w-3 h-3" />
        {active && <span className="sr-only">{sortDesc ? 'descending' : 'ascending'}</span>}
      </button>
    </th>
  );
}

export function AnnualOverview() {
  const { data, isLoading, isError } = useDashboardYearly();
  const [selectedYear, setSelectedYear] = useState<YearChoice>('all');
  const [sortKey, setSortKey] = useState<StateSortKey>('mailingsCount');
  const [sortDesc, setSortDesc] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const overview = data?.data;

  // Years ascending — the x-axis order for every chart and the selector list.
  const yearly = useMemo<YearlyTotal[]>(
    () => [...(overview?.yearlyTotals ?? [])].sort((a, b) => a.year - b.year),
    [overview]
  );
  const years = useMemo(() => yearly.map((y) => y.year), [yearly]);

  // A stale selection (year no longer present) falls back to "Compare All".
  const effectiveYear: YearChoice =
    selectedYear !== 'all' && !years.includes(selectedYear) ? 'all' : selectedYear;

  const scopedYearly = useMemo(
    () => (effectiveYear === 'all' ? yearly : yearly.filter((y) => y.year === effectiveYear)),
    [yearly, effectiveYear]
  );

  // Headline aggregates for the current scope. Offer dollars are reconstructed
  // from avgCostPerMailing * mailingsCount (exact), so a weighted average
  // across years stays correct under "Compare All".
  const totals = useMemo(() => {
    const mailings = scopedYearly.reduce((s, y) => s + y.mailingsCount, 0);
    const leads = scopedYearly.reduce((s, y) => s + y.leadsCount, 0);
    const deals = scopedYearly.reduce((s, y) => s + y.dealsCount, 0);
    const offers = scopedYearly.reduce((s, y) => s + y.avgCostPerMailing * y.mailingsCount, 0);
    return {
      mailings,
      leads,
      deals,
      avgCostPerMailing: mailings > 0 ? offers / mailings : null,
      avgCostPerDeal: deals > 0 ? offers / deals : null,
    };
  }, [scopedYearly]);

  // Year-over-year mailing growth from the two most recent years in the data
  // (independent of the selector, which only scopes the headline/table).
  const yoy = useMemo(() => {
    if (yearly.length < 2) return null;
    const latest = yearly[yearly.length - 1];
    const prev = yearly[yearly.length - 2];
    if (prev.mailingsCount === 0) return null;
    return {
      latestYear: latest.year,
      prevYear: prev.year,
      rate: ((latest.mailingsCount - prev.mailingsCount) / prev.mailingsCount) * 100,
    };
  }, [yearly]);

  const stateRows = useMemo<YearlyStateBreakdown[]>(() => {
    const rows =
      effectiveYear === 'all'
        ? overview?.stateBreakdown ?? []
        : (overview?.stateBreakdown ?? []).filter((r) => r.year === effectiveYear);
    const sorted = [...rows].sort((a, b) => {
      if (sortKey === 'state') return a.state.localeCompare(b.state);
      return (a[sortKey] as number) - (b[sortKey] as number);
    });
    return sortDesc ? sorted.reverse() : sorted;
  }, [overview, effectiveYear, sortKey, sortDesc]);

  const maxStateMailings = useMemo(
    () => Math.max(1, ...stateRows.map((r) => r.mailingsCount)),
    [stateRows]
  );

  const handleSort = (key: StateSortKey) => {
    if (key === sortKey) {
      setSortDesc((v) => !v);
    } else {
      setSortKey(key);
      // Text columns default to ascending, numeric to descending.
      setSortDesc(key !== 'state' && key !== 'year');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16" data-testid="annual-overview-loading">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-center py-16 text-gray-500">
        <p>Failed to load annual overview.</p>
      </div>
    );
  }

  if (yearly.length === 0) {
    return (
      <div className="text-center py-16 text-gray-500" data-testid="annual-overview-empty">
        <Inbox className="w-12 h-12 mx-auto text-gray-300 mb-3" />
        <p>No data</p>
      </div>
    );
  }

  const leadsDealsData = yearly.map((y) => ({
    year: String(y.year),
    Leads: y.leadsCount,
    Deals: y.dealsCount,
  }));
  const trendData = yearly.map((y) => ({
    year: String(y.year),
    Mailings: y.mailingsCount,
    Leads: y.leadsCount,
    Deals: y.dealsCount,
  }));
  const campaignData = yearly.map((y) => ({ year: String(y.year), Campaigns: y.campaignCount }));
  const avgDealValueData = yearly.map((y) => ({ year: String(y.year), avgCostPerDeal: y.avgCostPerDeal }));
  const mailingsPerYearData = yearly.map((y) => ({ year: String(y.year), Mailings: y.mailingsCount }));

  const scopeLabel = effectiveYear === 'all' ? 'All years' : String(effectiveYear);

  return (
    <div className="space-y-6" data-testid="annual-overview">
      {/* Year selector */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-xl font-bold text-gray-900">Annual Overview</h3>
          <p className="text-sm text-gray-500">Year-over-year mailing performance</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium text-gray-700">Year</span>
          <select
            aria-label="Select year"
            value={String(effectiveYear)}
            onChange={(e) => setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="input-field max-w-[12rem]"
          >
            <option value="all">Compare All</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* ── Section 1 — Headline Metrics ── */}
      <section className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatTile
            label="Total Mailings"
            value={formatNumber(totals.mailings)}
            sub={scopeLabel}
            icon={Send}
            color="text-purple-600"
            bgColor="bg-purple-50"
          />
          <StatTile
            label="Total Leads"
            value={formatNumber(totals.leads)}
            sub={scopeLabel}
            icon={TrendingUp}
            color="text-emerald-600"
            bgColor="bg-emerald-50"
          />
          <StatTile
            label="Total Deals"
            value={formatNumber(totals.deals)}
            sub={scopeLabel}
            icon={TrendingUp}
            color="text-orange-600"
            bgColor="bg-orange-50"
          />
          <StatTile
            label="Avg Cost / Mailing"
            value={totals.avgCostPerMailing === null ? EMPTY : formatCurrency(totals.avgCostPerMailing)}
            sub={totals.avgCostPerDeal === null ? `Avg / deal ${EMPTY}` : `Avg / deal ${formatCurrency(totals.avgCostPerDeal)}`}
            icon={DollarSign}
            color="text-blue-600"
            bgColor="bg-blue-50"
          />
        </div>

        {/* YoY growth text */}
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            {yoy === null ? (
              <p className="text-sm text-gray-500" data-testid="yoy-growth">
                Year-over-year growth: {EMPTY} <span className="text-gray-400">(needs two years of data)</span>
              </p>
            ) : (
              <p className="text-sm text-gray-700 flex items-center gap-2" data-testid="yoy-growth">
                {yoy.rate >= 0 ? (
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-red-600" />
                )}
                <span
                  className={`font-bold ${yoy.rate >= 0 ? 'text-emerald-600' : 'text-red-600'}`}
                >
                  {yoy.rate >= 0 ? '+' : ''}
                  {yoy.rate.toFixed(1)}%
                </span>
                mailings YoY ({yoy.prevYear} → {yoy.latestYear})
              </p>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Mailings per Year</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-mailings-by-year">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mailingsPerYearData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: number) => [formatNumber(v), 'Mailings']} />
                    <Bar dataKey="Mailings" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Leads &amp; Deals per Year</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-leads-deals">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={leadsDealsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Leads" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Deals" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ── Section 2 — State Breakdown ── */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle>State Breakdown {effectiveYear !== 'all' && <Badge variant="secondary">{effectiveYear}</Badge>}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {stateRows.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <p>No data</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full" data-testid="state-breakdown-table">
                  <thead className="border-b border-gray-200 bg-gray-50">
                    <tr>
                      <th className="w-8 px-3 py-2" />
                      <SortHeader label="Year" columnKey="year" sortKey={sortKey} sortDesc={sortDesc} onSort={handleSort} />
                      <SortHeader label="State" columnKey="state" sortKey={sortKey} sortDesc={sortDesc} onSort={handleSort} />
                      <SortHeader label="Mailings" columnKey="mailingsCount" sortKey={sortKey} sortDesc={sortDesc} onSort={handleSort} align="right" />
                      <SortHeader label="Leads" columnKey="leadsCount" sortKey={sortKey} sortDesc={sortDesc} onSort={handleSort} align="right" />
                      <SortHeader label="Deals" columnKey="dealsCount" sortKey={sortKey} sortDesc={sortDesc} onSort={handleSort} align="right" />
                    </tr>
                  </thead>
                  <tbody>
                    {stateRows.map((row) => {
                      const key = `${row.year}\u0000${row.state}`;
                      const isOpen = expanded === key;
                      // Heat color: a light-blue wash scaled to the busiest state.
                      const intensity = row.mailingsCount / maxStateMailings;
                      const counties = (overview?.countyBreakdown ?? []).filter(
                        (c) => c.year === row.year && c.state === row.state
                      );
                      return (
                        <Fragment key={key}>
                          <tr
                            onClick={() => setExpanded(isOpen ? null : key)}
                            className="border-b border-gray-100 cursor-pointer hover:bg-gray-50"
                            data-testid={`state-row-${row.year}-${row.state}`}
                          >
                            <td className="px-3 py-2 text-gray-400">
                              {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            </td>
                            <td className="px-3 py-2 text-sm text-gray-700">{row.year}</td>
                            <td className="px-3 py-2 text-sm">
                              <Badge variant="secondary">{row.state}</Badge>
                            </td>
                            <td
                              className="px-3 py-2 text-sm text-right tabular-nums font-medium text-gray-900"
                              style={{ backgroundColor: `rgba(59, 130, 246, ${0.08 + intensity * 0.5})` }}
                            >
                              {formatNumber(row.mailingsCount)}
                            </td>
                            <td className="px-3 py-2 text-sm text-right tabular-nums text-gray-700">
                              {formatNumber(row.leadsCount)}
                            </td>
                            <td className="px-3 py-2 text-sm text-right tabular-nums text-gray-700">
                              {formatNumber(row.dealsCount)}
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-gray-50/70">
                              <td />
                              <td colSpan={5} className="px-3 py-3">
                                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                                  Counties in {row.state} ({row.year})
                                </h4>
                                {counties.length === 0 ? (
                                  <p className="text-sm text-gray-400">No county data</p>
                                ) : (
                                  <ul className="space-y-1" data-testid={`county-detail-${row.year}-${row.state}`}>
                                    {counties.map((c) => (
                                      <li
                                        key={`${c.county}`}
                                        className="flex items-center justify-between text-sm max-w-md"
                                      >
                                        <span className="text-gray-700 truncate">{c.county}</span>
                                        <span className="tabular-nums font-medium text-gray-900">
                                          {formatNumber(c.mailingsCount)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* ── Section 3 — Trend Analysis ── */}
      <section className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Trend Analysis</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72" data-testid="chart-trends">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="Mailings" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Leads" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Deals" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Campaigns per Year</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-campaigns">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={campaignData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: number) => [formatNumber(v), 'Campaigns']} />
                    <Bar dataKey="Campaigns" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Average Deal Value per Year</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-avg-deal-value">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={avgDealValueData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: number) => [formatCurrency(v), 'Avg / deal']} />
                    <Line type="monotone" dataKey="avgCostPerDeal" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
