'use strict';

/**
 * No project decision was available, so these rules apply:
 *  - An ad is "resolved" when verified === true and openings is a finite,
 *    non-negative integer. Its openings count toward confirmedOpenings.
 *  - Every other ad is unresolved. Its adId is listed in unresolvedAdIds,
 *    in input order.
 *  - totalOpenings is the sum of openings across all ads, verified or not.
 *    It is null if any ad has a missing or invalid openings value, because
 *    the total cannot then be known. An empty input gives 0.
 *  - The input is never mutated.
 */
module.exports = function summarize(ads) {
  const list = Array.isArray(ads) ? ads : [];

  const isValidCount = (n) =>
    typeof n === 'number' && Number.isFinite(n) && Number.isInteger(n) && n >= 0;

  let confirmedOpenings = 0;
  let total = 0;
  let totalKnown = true;
  const unresolvedAdIds = [];

  for (let i = 0; i < list.length; i++) {
    const ad = list[i];
    if (ad === null || typeof ad !== 'object') continue;

    const openings = ad.openings;
    const validCount = isValidCount(openings);

    if (validCount) {
      total += openings;
    } else {
      totalKnown = false;
    }

    if (ad.verified === true && validCount) {
      confirmedOpenings += openings;
    } else {
      unresolvedAdIds.push(ad.adId);
    }
  }

  return {
    confirmedOpenings,
    unresolvedAdIds,
    totalOpenings: totalKnown ? total : null,
  };
};
