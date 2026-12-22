// Bundle tiers by store-local date (America/Los_Angeles). Key = minimum quantity.
// The latest entry whose start date has arrived wins; before any of them, DEFAULT_TIERS.
// To change or end a sale: add an entry here, run the tests, then `shopify app deploy`.
export const DEFAULT_TIERS = { 2: 15, 3: 20, 4: 25 };

export const TIER_SCHEDULE = [
  // New Year Sale: 1 = 10%, 2 = 15%, 3 = 25%, 4+ = 30%
  { start: '2026-12-22', tiers: { 1: 10, 2: 15, 3: 25, 4: 30 } },
];

export function run(input) {
  const lines = input.cart?.lines ?? [];
  const discountClasses = input.discount?.discountClasses ?? [];

  if (!discountClasses.includes('PRODUCT')) {
    return { operations: [] };
  }

  const tiers = resolveTiers(input.shop?.localTime?.date);

  // Group bundle lines by their bundle ID
  const bundleGroups = new Map();

  for (const line of lines) {
    const isBundleItem = line.bundleItem?.value === 'true';
    const bundleId = line.bundleId?.value;

    if (!isBundleItem || !bundleId) continue;

    if (!bundleGroups.has(bundleId)) {
      bundleGroups.set(bundleId, { lines: [], totalQty: 0 });
    }

    const group = bundleGroups.get(bundleId);
    group.lines.push(line);
    group.totalQty += line.quantity ?? 1;
  }

  // Build discount candidates per bundle group
  const candidates = [];

  for (const [, group] of bundleGroups) {
    const pct = resolveTier(tiers, group.totalQty);
    if (pct <= 0) continue;

    for (const line of group.lines) {
      candidates.push({
        message: 'Bundle ' + pct + '% off',
        targets: [{ cartLine: { id: line.id } }],
        value: { percentage: { value: pct } },
      });
    }
  }

  if (!candidates.length) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          selectionStrategy: 'ALL',
          candidates: candidates,
        },
      },
    ],
  };
}

export function resolveTiers(today) {
  let current = { start: '', tiers: DEFAULT_TIERS };
  if (typeof today === 'string') {
    for (const entry of TIER_SCHEDULE) {
      if (today >= entry.start && entry.start > current.start) current = entry;
    }
  }
  return current.tiers;
}

export function resolveTier(tiers, totalQty) {
  let bestQty = 0;
  for (const qty of Object.keys(tiers).map(Number)) {
    if (qty <= totalQty && qty > bestQty) bestQty = qty;
  }
  return bestQty ? tiers[bestQty] : 0;
}
