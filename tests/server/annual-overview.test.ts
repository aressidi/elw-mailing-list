import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import {
  resetDb,
  loadApp,
  addProperty,
  addOwner,
  addCampaign,
  addMailing,
  addDeal,
} from './helpers.ts';

let app: Express;

beforeAll(async () => {
  app = await loadApp();
});

const get = (query = '') => request(app).get(`/api/dashboard/yearly${query}`);

describe('GET /api/dashboard/yearly', () => {
  it('returns empty collections on an empty database', async () => {
    await resetDb();
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ yearlyTotals: [], stateBreakdown: [], countyBreakdown: [] });
  });

  it('rejects a non-integer year with 400', async () => {
    await resetDb();
    const res = await get('?year=abc');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  describe('with data across 2025 and 2026', () => {
    beforeAll(async () => {
      await resetDb();
      const ncWake = await addProperty({ apn: 'AO-NC-1', state: 'NC', county: 'Wake' });
      const ncWake2 = await addProperty({ apn: 'AO-NC-2', state: 'NC', county: 'Wake' });
      const scYork = await addProperty({ apn: 'AO-SC-1', state: 'SC', county: 'York' });
      const flMiami = await addProperty({ apn: 'AO-FL-1', state: 'FL', county: 'Miami-Dade' });
      // Two spellings of the same county, to prove canonical merging.
      const benton1 = await addProperty({ apn: 'AO-AR-1', state: 'AR', county: 'Benton' });
      const benton2 = await addProperty({ apn: 'AO-AR-2', state: 'AR', county: 'Benton County' });
      const owner = await addOwner({ ownerName: 'Annual Owner' });
      const campA = await addCampaign({ name: 'Campaign A' });
      const campB = await addCampaign({ name: 'Campaign B' });

      // ── 2025: 5 mailings, offers sum 6200, campaigns A+B ──
      await addMailing({ campaignId: campA.id, propertyId: ncWake.id, ownerId: owner.id, mailDate: new Date('2025-03-01T12:00:00Z'), offerPrice: '1000.00' });
      await addMailing({ campaignId: campA.id, propertyId: ncWake2.id, ownerId: owner.id, mailDate: new Date('2025-04-01T12:00:00Z'), offerPrice: '2000.00' });
      await addMailing({ campaignId: campB.id, propertyId: scYork.id, ownerId: owner.id, mailDate: new Date('2025-05-01T12:00:00Z'), offerPrice: '3000.00' });
      await addMailing({ campaignId: campB.id, propertyId: benton1.id, ownerId: owner.id, mailDate: new Date('2025-06-01T12:00:00Z'), offerPrice: '100.00' });
      await addMailing({ campaignId: campB.id, propertyId: benton2.id, ownerId: owner.id, mailDate: new Date('2025-07-01T12:00:00Z'), offerPrice: '100.00' });
      // 2025 deals: 2 total, 1 lead
      await addDeal({ propertyId: ncWake.id, ownerId: owner.id, hitDate: new Date('2025-06-15T12:00:00Z'), isLead: true, isConversion: false });
      await addDeal({ propertyId: scYork.id, ownerId: owner.id, hitDate: new Date('2025-07-15T12:00:00Z'), isLead: false, isConversion: false });

      // ── 2026: 3 mailings (one property-less), offers sum 2000, campaigns A+B ──
      await addMailing({ campaignId: campA.id, propertyId: ncWake.id, ownerId: owner.id, mailDate: new Date('2026-02-01T12:00:00Z'), offerPrice: '500.00' });
      await addMailing({ campaignId: campB.id, propertyId: flMiami.id, ownerId: owner.id, mailDate: new Date('2026-03-01T12:00:00Z'), offerPrice: '1500.00' });
      await addMailing({ campaignId: campA.id, propertyId: null, ownerId: owner.id, mailDate: new Date('2026-05-01T12:00:00Z'), offerPrice: null });
      // 2026 deals: 1 total, 1 lead (also a conversion)
      await addDeal({ propertyId: flMiami.id, ownerId: owner.id, hitDate: new Date('2026-04-10T12:00:00Z'), isLead: true, isConversion: true });
    });

    it('aggregates yearly totals for every year, ascending', async () => {
      const res = await get();
      expect(res.status).toBe(200);
      const { yearlyTotals } = res.body.data;
      expect(yearlyTotals.map((y: any) => y.year)).toEqual([2025, 2026]);

      const [y2025, y2026] = yearlyTotals;
      expect(y2025).toMatchObject({
        year: 2025,
        mailingsCount: 5,
        leadsCount: 1,
        dealsCount: 2,
        campaignCount: 2,
        avgCostPerMailing: 1240, // 6200 / 5
        avgCostPerDeal: 3100, // 6200 / 2
      });
      expect(y2026).toMatchObject({
        year: 2026,
        mailingsCount: 3,
        leadsCount: 1,
        dealsCount: 1,
        campaignCount: 2,
        avgCostPerDeal: 2000, // 2000 / 1
      });
      // 2000 / 3, rounded to 2 decimals
      expect(y2026.avgCostPerMailing).toBeCloseTo(666.67, 2);
    });

    it('breaks mailings/leads/deals down by (year, state), with Unknown for property-less rows', async () => {
      const { stateBreakdown } = (await get()).body.data;
      const find = (year: number, state: string) =>
        stateBreakdown.find((r: any) => r.year === year && r.state === state);

      expect(find(2025, 'NC')).toMatchObject({ mailingsCount: 2, leadsCount: 1, dealsCount: 1 });
      expect(find(2025, 'SC')).toMatchObject({ mailingsCount: 1, leadsCount: 0, dealsCount: 1 });
      expect(find(2025, 'AR')).toMatchObject({ mailingsCount: 2, leadsCount: 0, dealsCount: 0 });

      expect(find(2026, 'NC')).toMatchObject({ mailingsCount: 1, dealsCount: 0 });
      expect(find(2026, 'FL')).toMatchObject({ mailingsCount: 1, leadsCount: 1, dealsCount: 1 });
      expect(find(2026, 'Unknown')).toMatchObject({ mailingsCount: 1 });
    });

    it('merges county spellings and attributes mailings per (year, state, county)', async () => {
      const { countyBreakdown } = (await get()).body.data;
      const find = (year: number, state: string, county: string) =>
        countyBreakdown.find((r: any) => r.year === year && r.state === state && r.county === county);

      // "Benton" and "Benton County" collapse into one row.
      expect(find(2025, 'AR', 'Benton')).toMatchObject({ mailingsCount: 2 });
      expect(find(2025, 'NC', 'Wake')).toMatchObject({ mailingsCount: 2 });
      expect(find(2026, 'FL', 'Miami-Dade')).toMatchObject({ mailingsCount: 1 });
      expect(find(2026, 'Unknown', 'Unknown')).toMatchObject({ mailingsCount: 1 });
    });

    it('filters to a single year with ?year=YYYY', async () => {
      const res = await get('?year=2025');
      expect(res.status).toBe(200);
      const { yearlyTotals, stateBreakdown, countyBreakdown } = res.body.data;
      expect(yearlyTotals.map((y: any) => y.year)).toEqual([2025]);
      expect(stateBreakdown.every((r: any) => r.year === 2025)).toBe(true);
      expect(countyBreakdown.every((r: any) => r.year === 2025)).toBe(true);
    });

    it('treats ?years=all as every year even when a year is also present', async () => {
      const res = await get('?years=all');
      expect(res.body.data.yearlyTotals.map((y: any) => y.year)).toEqual([2025, 2026]);
    });

    it('returns an empty year when ?year matches no data', async () => {
      const res = await get('?year=2099');
      expect(res.status).toBe(200);
      expect(res.body.data.yearlyTotals).toEqual([]);
      expect(res.body.data.stateBreakdown).toEqual([]);
      expect(res.body.data.countyBreakdown).toEqual([]);
    });
  });
});
