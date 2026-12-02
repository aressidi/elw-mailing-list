// Shared normalization helpers for campaign names/links coming from the
// Consolidated Master Google Sheet. Column F ("Sheet Name") and column G
// ("Sheet Link") contain a per-row auto-incremented counter/suffix (e.g.
// " 12/30/800", " - 020976", "-2") and a per-row `#gid=...` link fragment.
// Verbatim matching on these columns previously produced ~1 campaign per
// mailing/owner instead of the true ~15-20 campaigns.
//
// KEEP IN SYNC with the Python port normalize_campaign_name() in
// elw-rocketmail-importer/scripts/import_rocketmail.py -- the two MUST stay
// behaviorally identical. See normalizeCampaignName() below.

export const UNASSIGNED_CAMPAIGN_NAME = 'Unassigned / No Sheet';

/**
 * Strips the per-row auto-incremented suffix off a raw sheet-name value so
 * that every row belonging to the same real-world campaign collapses to one
 * canonical name.
 *
 * A trailing 4-digit YEAR (19xx/20xx) is NEVER stripped: real campaign names
 * routinely end in a mail month+year (e.g. "... - September 2026"), and an
 * earlier bare "trailing number" rule shaved those years off. The bare
 * numeric-counter rule now only fires on runs that can't be a year: >=5
 * digits, any run with a leading zero, or a 1-2 digit small counter ("-2").
 *
 * KEEP IN SYNC with normalize_campaign_name() in
 * elw-rocketmail-importer/scripts/import_rocketmail.py.
 */
export function normalizeCampaignName(rawName: string | null | undefined): string {
  let name = (rawName ?? '').toString().trim();
  if (!name) return UNASSIGNED_CAMPAIGN_NAME;

  name = name.replace(/\s+/g, ' ').trim();

  // ISO date suffix, e.g. "- 2026-08-26" (the whole date tail is a per-row
  // counter here, not a campaign year, so strip it in full).
  name = name.replace(/[\s,-]+\d{4}-\d{2}-\d{2}\s*$/, '');
  // Dotted date suffix, e.g. "- 8.26.26"
  name = name.replace(/[\s,-]+\d{1,2}\.\d{1,2}\.\d{2,4}\s*$/, '');
  // "MM/DD/NNN"-style incrementing counter, e.g. " 12/30/800"
  name = name.replace(/\s+\d{1,2}\/\d{1,2}\/\d+\s*$/, '');
  // Trailing incrementing numeric counter, e.g. " - 020976", "-2". The
  // negative lookahead guarantees a 19xx/20xx year is never matched, and the
  // alternation only accepts runs that can't be a bare 4-digit year: >=5
  // digits, a leading-zero run, or a 1-2 digit small counter.
  name = name.replace(/[\s,-]+(?!(?:19|20)\d{2}\s*$)(?:0\d+|\d{5,}|\d{1,2})\s*$/, '');

  // Drop any separator characters left dangling at the end after stripping
  name = name.replace(/[\s,\-–—]+$/, '').trim();

  return name || UNASSIGNED_CAMPAIGN_NAME;
}

/**
 * Canonicalizes a Google Sheets link. The doc id and the `?gid=` query
 * param are stable per source tab, but the `#gid=` hash fragment increments
 * per row in the source data. Rebuild the link from the query-string gid so
 * every row of the same campaign produces an identical link.
 */
export function cleanSheetLink(rawLink: string | null | undefined): string | null {
  if (!rawLink) return null;
  const trimmed = rawLink.toString().trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(https:\/\/docs\.google\.com\/spreadsheets\/d\/[^/]+\/edit)(?:\?gid=(\d+))?/);
  if (match) {
    const [, base, gid] = match;
    return gid ? `${base}?gid=${gid}#gid=${gid}` : base;
  }
  return trimmed;
}
