'use strict';

module.exports = function summarize(ads) {
  const list = Array.isArray(ads) ? ads : [];

  const normId = (v) => {
    if (typeof v !== 'string') return null;
    const t = v.trim();
    return t.length > 0 ? t : null;
  };

  const isValidCount = (n) =>
    typeof n === 'number' && Number.isFinite(n) && Number.isInteger(n) && n > 0;

  const unresolved = new Set();
  const groups = new Map();

  for (let i = 0; i < list.length; i++) {
    const ad = list[i];
    if (ad === null || typeof ad !== 'object') continue;

    const adId = ad.adId;
    const employerId = normId(ad.employerId);
    const reference = normId(ad.reference);

    if (ad.verified !== true || employerId === null || reference === null) {
      unresolved.add(adId);
      continue;
    }

    const key = JSON.stringify([employerId, reference]);
    let g = groups.get(key);
    if (!g) {
      g = { adIds: [], counts: new Set(), invalid: false };
      groups.set(key, g);
    }
    g.adIds.push(adId);

    const n = ad.openings;
    if (n === null) continue;
    if (isValidCount(n)) {
      g.counts.add(n);
    } else {
      g.invalid = true;
    }
  }

  let confirmedOpenings = 0;
  for (const g of groups.values()) {
    if (!g.invalid && g.counts.size === 1) {
      confirmedOpenings += g.counts.values().next().value;
    } else {
      for (const id of g.adIds) unresolved.add(id);
    }
  }

  const unresolvedAdIds = [];
  for (let i = 0; i < list.length; i++) {
    const ad = list[i];
    if (ad === null || typeof ad !== 'object') continue;
    if (unresolved.has(ad.adId)) unresolvedAdIds.push(ad.adId);
  }

  return {
    confirmedOpenings,
    unresolvedAdIds,
    totalOpenings: unresolvedAdIds.length > 0 ? null : confirmedOpenings,
  };
};
