// ---------------------------------------------------------------------------
// eBay STUB - deliberately separate and switched OFF.
// eBay Browse API production use needs eBay Partner Network (EPN) approval, and
// promoting eBay inside a mobile app needs EPN's written approval. Not applied for yet.
//
// Rules to keep when this is filled in (see research/ebay-parts-2026-12.md):
//  - eBay offers must carry src:"ebay" and seller:"ebay" so the app shows them in
//    their own "eBay" section. Never merge or rank them together with retailers.
//  - Listing data must be refreshed at least every 6 hours, so eBay should NOT be
//    part of this once-a-day job; use a separate cached lookup.
//  - Use itemAffiliateWebUrl from calls that carry our EPN campaign id.
//  - Do not use eBay MPNs to search retailer feeds without eBay's written permission.
//  - Secrets would be EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_EPN_CAMPAIGN_ID.
// ---------------------------------------------------------------------------
export const EBAY_ENABLED = false;

export async function fetchEbayOffers(_env, _query) {
  return []; // stub: no eBay calls are made
}
