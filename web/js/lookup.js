// Lookup: filter and order verified resource entries by ZIP, language, and service.
// Pure functions only. No storage, no cookies, no network calls. ZIP is typed, never geolocated.
// Order: free and low-cost help first, then private attorneys. Neutral order is alphabetical by name.
// With a visitor's ZIP, entries in the same group are ordered by distance instead.
(function (root) {
  'use strict';

  var DEFAULT_RADIUS_MILES = 30;

  // Nevada ZIP codes all start with 8. Other 8xxxx ZIPs (for example, New Mexico) pass this
  // check and then get the not-in-table message, so the table check still applies.
  function normalizeZip(input) {
    if (typeof input !== 'string') { return null; }
    var trimmed = input.trim();
    return /^8\d{4}$/.test(trimmed) ? trimmed : null;
  }

  var HOTLINE = 'Call RAINN (Rape, Abuse & Incest National Network) at 800-656-4673 to speak or chat with an advocate.';
  // Nevada ZIP codes fall in this range. Used only to check digits as they are typed.
  var NV_ZIP_MIN = 88901;
  var NV_ZIP_MAX = 89883;
  var MESSAGES = {
    invalid_prefix: 'That doesn\'t match a Nevada ZIP code. Check the digits you typed.',
    invalid_zip: 'Enter a 5-digit Nevada ZIP code.',
    zip_not_in_table: 'We don\'t have an exact map location for ZIP %s. Distances use the nearest mapped ZIP, ' +
      'so they are approximate. ' + HOTLINE,
  };

  function fill(template, value) {
    return template.replace('%s', String(value));
  }

  function distanceMiles(a, b) {
    var R = 3958.8;
    var toRad = function (deg) { return deg * Math.PI / 180; };
    var dLat = toRad(b.lat - a.lat);
    var dLon = toRad(b.lon - a.lon);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // 0 = free, 1 = low-cost, 2 = anything else (including unknown).
  function costTier(cost) {
    var text = String(cost || '').toLowerCase();
    if (/\bfree\b|no cost|no charge/.test(text)) { return 0; }
    if (/low[- ]cost|sliding|reduced|income[- ]based/.test(text)) { return 1; }
    return 2;
  }

  function isAttorney(entry) {
    return entry.type === 'attorney';
  }

  function hasValue(list, wanted) {
    var needle = String(wanted).toLowerCase();
    return (list || []).some(function (item) { return String(item).toLowerCase() === needle; });
  }

  function requireZip(zip) {
    var normalized = normalizeZip(zip);
    if (normalized === null) { throw new TypeError('ZIP must be 5 digits'); }
    return normalized;
  }

  // The mapped ZIP numerically closest to the given ZIP. Las Vegas ZIPs are numbered roughly by area,
  // so this is an approximation for ZIPs without a map location.
  function nearestMappedZip(zip, table) {
    var target = parseInt(zip, 10);
    var best = null;
    var bestGap = Infinity;
    Object.keys(table).forEach(function (key) {
      var gap = Math.abs(parseInt(key, 10) - target);
      if (gap < bestGap) { bestGap = gap; best = key; }
    });
    return best;
  }

  // Map point for a ZIP: its own location, or the nearest mapped ZIP's location if it has none.
  function originFor(zip, table) {
    if (!zip) { return null; }
    if (table[zip]) { return table[zip]; }
    var near = nearestMappedZip(zip, table);
    return near !== null ? table[near] : null;
  }

  // Statewide entries (flag "statewide": true) are included in every ZIP search, regardless of distance.
  function filterEntries(entries, query, zipCoords) {
    var q = query || {};
    var table = zipCoords || {};
    var zip = q.zip !== undefined && q.zip !== null && q.zip !== '' ? requireZip(q.zip) : null;
    var radius = typeof q.radiusMiles === 'number' ? q.radiusMiles : DEFAULT_RADIUS_MILES;
    var origin = zip !== null ? originFor(zip, table) : null;

    return entries.filter(function (entry) {
      if (zip !== null && !entry.statewide) {
        if (origin) {
          var entryPoint = originFor(entry.zip, table);
          if (!entryPoint) { return false; }
          if (distanceMiles(origin, entryPoint) > radius) { return false; }
        } else if (entry.zip !== zip) {
          return false;
        }
      }
      if (q.language && !hasValue(entry.languages, q.language)) { return false; }
      if (q.service && !hasValue(entry.offers, q.service)) { return false; }
      return true;
    });
  }

  function sortEntries(entries, options) {
    var opts = options || {};
    var table = opts.zipCoords || {};
    var origin = opts.origin || null;

    function distanceFrom(entry) {
      var point = originFor(entry.zip, table);
      if (!origin || !point) { return Infinity; }
      return distanceMiles(origin, point);
    }

    // Order of groups: local free/low-cost and other help, then private attorneys, then statewide hotlines last.
    function groupOf(entry) {
      if (entry.statewide) { return 2; }
      return isAttorney(entry) ? 1 : 0;
    }

    return entries.slice().sort(function (x, y) {
      var groupX = groupOf(x);
      var groupY = groupOf(y);
      if (groupX !== groupY) { return groupX - groupY; }
      var tierX = costTier(x.cost);
      var tierY = costTier(y.cost);
      if (tierX !== tierY) { return tierX - tierY; }
      if (origin) {
        var dX = distanceFrom(x);
        var dY = distanceFrom(y);
        if (dX !== dY) { return dX < dY ? -1 : 1; }
      }
      return String(x.name).localeCompare(String(y.name));
    });
  }

  function search(entries, query, zipCoords) {
    var q = query || {};
    var origin = null;
    if (q.zip !== undefined && q.zip !== null && q.zip !== '') {
      origin = originFor(requireZip(q.zip), zipCoords || {});
    }
    return sortEntries(filterEntries(entries, q, zipCoords), { origin: origin, zipCoords: zipCoords });
  }

  // Checks digits as they are typed. A prefix is valid if some ZIP in the Nevada range starts with it.
  // Empty input is valid (nothing typed yet). Non-digits are invalid.
  function checkZipPrefix(input) {
    var text = input === undefined || input === null ? '' : String(input);
    if (text === '') { return { valid: true, message: '' }; }
    if (!/^\d+$/.test(text) || text.length > 5) {
      return { valid: false, message: MESSAGES.invalid_prefix };
    }
    var low = parseInt(text + '00000'.slice(text.length), 10);
    var high = parseInt(text + '99999'.slice(text.length), 10);
    var possible = low <= NV_ZIP_MAX && high >= NV_ZIP_MIN;
    return possible ? { valid: true, message: '' } : { valid: false, message: MESSAGES.invalid_prefix };
  }

  // Returns { status, results, message }. Status is one of:
  //   ok               results found (or no ZIP entered); message is ''
  //   invalid_zip      ZIP is not 5 digits starting with 8; results are []
  //   zip_not_in_table ZIP is valid but has no map location; exact-ZIP results only
  //   no_results       search ran and found nothing; message gives the hotline
  function lookupStatus(entries, query, zipCoords) {
    var q = query || {};
    var table = zipCoords || {};
    var hasZip = q.zip !== undefined && q.zip !== null && q.zip !== '';
    if (hasZip && normalizeZip(q.zip) === null) {
      return { status: 'invalid_zip', results: [], message: MESSAGES.invalid_zip };
    }
    var zip = hasZip ? normalizeZip(q.zip) : null;
    var results = search(entries, q, zipCoords);
    if (zip !== null && !table[zip]) {
      return { status: 'zip_not_in_table', results: results,
        message: fill(MESSAGES.zip_not_in_table, zip) };
    }
    if (results.length === 0) {
      var message = zip !== null
        ? 'No verified listings match this search within ' + (q.radiusMiles || DEFAULT_RADIUS_MILES) +
          ' miles. ' + HOTLINE
        : 'No verified listings match these filters. ' + HOTLINE;
      return { status: 'no_results', results: results, message: message };
    }
    return { status: 'ok', results: results, message: '' };
  }

  // Fixed tags. Every entry's offers and languages must use these values (src/validate_data.py checks).
  // The dropdowns show exactly these lists. Free-text detail goes in services_note.
  var SERVICE_TAGS = ['Hotline', 'Advocacy', 'Shelter', 'Counseling', 'Legal help', 'Compensation', 'Medical exam', 'Transportation'];
  var LANGUAGE_TAGS = ['English', 'Spanish', 'Other on request'];
  var NOT_STATED = 'Not stated: call to confirm';

  // Only entries with a last_verified date are shown. Unverified data never reaches the page.
  function verifiedOnly(entries) {
    return entries.filter(function (e) { return !!e.last_verified; });
  }

  function joinList(list) {
    return (list || []).join(', ');
  }

  // Display fields for one entry. phoneHref is a tel: link with digits only, or '' if no phone.
  function summarize(entry) {
    var phone = entry.phone || '';
    return {
      name: entry.name || '',
      type: entry.type || '',
      phone: phone,
      phoneHref: phone ? 'tel:' + phone.replace(/\D/g, '') : '',
      address: entry.address || '',
      hours: entry.hours || '',
      cost: entry.cost || '',
      languages: joinList(entry.languages),
      offers: joinList(entry.offers),
      details: entry.services_note || '',
      source: entry.source || '',
      lastVerified: entry.last_verified || '',
      statewide: !!entry.statewide,
      confirmedHow: entry.confirmed_how || '',
    };
  }

  // Everything the page needs to draw the lookup. Pure function: no DOM, no storage.
  // Returns { status, zipMessage, message, items }.
  //   incomplete       nothing to search yet (ZIP not fully typed)
  //   invalid_zip      the typed digits cannot start a Nevada ZIP (zipMessage is set)
  //   ok / zip_not_in_table / no_results   from lookupStatus, verified entries only
  function viewModel(entries, query, zipCoords) {
    var q = query || {};
    var typed = q.zip === undefined || q.zip === null ? '' : String(q.zip);
    var blank = { zipMessage: '', message: '', items: [] };

    if (typed === '') {
      return Object.assign({ status: 'incomplete' }, blank);
    }
    var prefix = checkZipPrefix(typed);
    if (!prefix.valid) {
      return { status: 'invalid_zip', zipMessage: prefix.message, message: '', items: [] };
    }
    if (typed.length < 5) {
      return Object.assign({ status: 'incomplete' }, blank);
    }
    var result = lookupStatus(verifiedOnly(entries), q, zipCoords);
    return {
      status: result.status,
      zipMessage: '',
      message: result.message,
      items: result.results.map(summarize),
    };
  }

  var api = {
    verifiedOnly: verifiedOnly,
    summarize: summarize,
    viewModel: viewModel,
    checkZipPrefix: checkZipPrefix,
    lookupStatus: lookupStatus,
    normalizeZip: normalizeZip,
    distanceMiles: distanceMiles,
    costTier: costTier,
    filterEntries: filterEntries,
    sortEntries: sortEntries,
    search: search,
    DEFAULT_RADIUS_MILES: DEFAULT_RADIUS_MILES,
    SERVICE_TAGS: SERVICE_TAGS,
    LANGUAGE_TAGS: LANGUAGE_TAGS,
    NOT_STATED: NOT_STATED,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.FHCLookup = api;
})(typeof window !== 'undefined' ? window : globalThis);
