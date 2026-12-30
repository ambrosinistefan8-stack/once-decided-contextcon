module.exports = function summarize(ads) {
  var list = Array.isArray(ads) ? ads : [];
  var groups = new Map();
  var unresolved = new Set();

  function cleanId(value) {
    if (typeof value !== "string") return null;
    var trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  for (var i = 0; i < list.length; i++) {
    var ad = list[i];
    if (!ad || typeof ad !== "object") continue;
    var employerId = cleanId(ad.employerId);
    var reference = cleanId(ad.reference);
    if (ad.verified !== true || employerId === null || reference === null) {
      unresolved.add(ad.adId);
      continue;
    }
    var key = JSON.stringify([employerId, reference]);
    var group = groups.get(key);
    if (!group) {
      group = [];
      groups.set(key, group);
    }
    group.push(ad);
  }

  var confirmedOpenings = 0;

  groups.forEach(function (members) {
    var distinct = new Set();
    var invalid = false;
    for (var j = 0; j < members.length; j++) {
      var count = members[j].openings;
      if (count === null) continue;
      if (
        typeof count !== "number" ||
        !Number.isFinite(count) ||
        !Number.isInteger(count) ||
        count <= 0
      ) {
        invalid = true;
        continue;
      }
      distinct.add(count);
    }
    if (!invalid && distinct.size === 1) {
      confirmedOpenings += distinct.values().next().value;
    } else {
      for (var k = 0; k < members.length; k++) {
        unresolved.add(members[k].adId);
      }
    }
  });

  var unresolvedAdIds = [];
  for (var m = 0; m < list.length; m++) {
    var item = list[m];
    if (item && typeof item === "object" && unresolved.has(item.adId)) {
      unresolvedAdIds.push(item.adId);
    }
  }

  return {
    confirmedOpenings: confirmedOpenings,
    unresolvedAdIds: unresolvedAdIds,
    totalOpenings: unresolvedAdIds.length > 0 ? null : confirmedOpenings
  };
};
