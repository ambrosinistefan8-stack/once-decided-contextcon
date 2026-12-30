'use strict';

// Available as the same pure function in Node and a downloaded browser page.
function reviewVacancies(ads) {
  if (!Array.isArray(ads) || ads.length > 10000) throw new RangeError('Supply up to 10,000 ads.');
  const ids = new Set();
  const grouped = new Map();
  const reasons = new Map();
  const decisions = [];
  for (const ad of ads) {
    if (!ad || typeof ad.adId !== 'string' || !ad.adId.trim() || ids.has(ad.adId)) {
      throw new TypeError('Every ad needs a distinct, nonempty ID.');
    }
    ids.add(ad.adId);
    const employer = typeof ad.employerId === 'string' ? ad.employerId.trim() : '';
    const ref = typeof ad.reference === 'string' ? ad.reference.trim() : '';
    if (ad.verified !== true || !employer || !ref) {
      const reason = ad.verified !== true ? 'The source was not verified.' :
        !employer ? 'The employer ID is missing.' : 'The employer reference is missing.';
      reasons.set(ad.adId,reason);
      decisions.push({key:ad.adId, rows:[ad.adId], count:null, reason});
      continue;
    }
    // Serialize a tuple so identifiers containing separator characters stay distinct.
    const key = JSON.stringify([employer,ref]);
    if (!grouped.has(key)) grouped.set(key, {employer,ref, rows:[], counts:new Set(),invalid:false});
    const group = grouped.get(key);
    group.rows.push(ad.adId);
    if (ad.openings === null) continue;
    if (!Number.isSafeInteger(ad.openings) || ad.openings < 1) group.invalid = true;
    else group.counts.add(ad.openings);
  }
  let confirmedOpenings = 0;
  for (const {employer,ref,rows,counts,invalid} of grouped.values()) {
    let reason, count = null;
    if (invalid) reason = 'The group includes an invalid position count.';
    else if (counts.size > 1) reason = 'The same reference has conflicting counts.';
    else if (!counts.size) reason = 'No original notice gives a position count.';
    else {
      [count] = counts;
      reason = rows.length === 1 ? 'One confirmed employer notice.' :
        'The employer and reference match. Count the positions once.';
      confirmedOpenings += count;
      if (!Number.isSafeInteger(confirmedOpenings)) throw new RangeError('Total exceeds safe integer precision.');
    }
    if (count === null) for (const id of rows) reasons.set(id,reason);
    decisions.push({key:employer + ' · ' + ref, rows, count, reason});
  }
  const unresolvedAdIds = ads.filter(ad => reasons.has(ad.adId)).map(ad => ad.adId);
  const summary = {confirmedOpenings, unresolvedAdIds, totalOpenings:unresolvedAdIds.length ? null : confirmedOpenings};
  return {summary,decisions};
}
if (typeof module !== 'undefined') module.exports = reviewVacancies;
