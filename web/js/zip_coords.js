// Bundled ZIP-to-coordinates table for lookup.js. No geocoding service, no GPS.
// Sources (see content/claims.json, DATA-ZIP-001 and DATA-ZIP-002):
//   - Unlabeled rows: U.S. Census Bureau 2020 Gazetteer ZCTA internal points, Clark County (GEOID 32003).
//   - Rows marked "zip-codes.com": the Coordinates field on zip-codes.com's ZIP detail page, for
//     standard residential ZIPs the Census file does not have a point for.
// Checked against the zip-codes.com Clark County list (Nov 1, 2026). 89026 was removed (not on that list).
// Not included: PO Box and Unique ZIPs (no residential area; placeholder coordinates), and 89070 (a
// correctional facility). Those ZIPs match exact ZIP only, with no radius.
// Coordinates are ZIP-area centers, not addresses.
(function (root) {
  'use strict';

  var ZIP_COORDS = {
    '89002': { lat: 35.9986, lon: -114.9617 },
    '89004': { lat: 36.1004, lon: -115.4902 },
    '89005': { lat: 35.9853, lon: -114.8115 },
    '89007': { lat: 36.6667, lon: -114.2267 },
    '89011': { lat: 36.0833, lon: -114.9721 },
    '89012': { lat: 36.0119, lon: -115.0439 },
    '89014': { lat: 36.0617, lon: -115.0581 },
    '89015': { lat: 36.0392, lon: -114.9282 },
    '89018': { lat: 36.5114, lon: -115.6451 },
    '89019': { lat: 35.7664, lon: -115.7352 },
    '89021': { lat: 36.6402, lon: -114.4710 },
    '89025': { lat: 36.6166, lon: -114.8970 },
    '89027': { lat: 36.8111, lon: -114.1257 },
    '89029': { lat: 35.1297, lon: -114.6557 },
    '89030': { lat: 36.2115, lon: -115.1241 },
    '89031': { lat: 36.2589, lon: -115.1718 },
    '89032': { lat: 36.2232, lon: -115.1727 },
    '89033': { lat: 36.3212, lon: -115.1435 },  // zip-codes.com
    '89034': { lat: 36.8746, lon: -114.1253 },  // zip-codes.com
    '89039': { lat: 35.2880, lon: -114.8798 },
    '89040': { lat: 36.3491, lon: -114.5223 },
    '89044': { lat: 35.9024, lon: -115.1790 },
    '89046': { lat: 35.4980, lon: -114.8903 },
    '89052': { lat: 35.9551, lon: -115.0567 },
    '89054': { lat: 35.9272, lon: -115.2083 },
    '89074': { lat: 36.0366, lon: -115.0809 },
    '89081': { lat: 36.2585, lon: -115.1075 },
    '89084': { lat: 36.2969, lon: -115.1741 },
    '89085': { lat: 36.3096, lon: -115.1982 },
    '89086': { lat: 36.2923, lon: -115.1085 },
    '89087': { lat: 36.2000, lon: -115.1200 },  // zip-codes.com
    '89101': { lat: 36.1725, lon: -115.1222 },
    '89102': { lat: 36.1454, lon: -115.1868 },
    '89103': { lat: 36.1118, lon: -115.2117 },
    '89104': { lat: 36.1514, lon: -115.1086 },
    '89106': { lat: 36.1817, lon: -115.1632 },
    '89107': { lat: 36.1712, lon: -115.2093 },
    '89108': { lat: 36.2053, lon: -115.2236 },
    '89109': { lat: 36.1317, lon: -115.1684 },
    '89110': { lat: 36.1714, lon: -115.0477 },
    '89113': { lat: 36.0612, lon: -115.2635 },
    '89115': { lat: 36.2537, lon: -115.0411 },
    '89117': { lat: 36.1410, lon: -115.2811 },
    '89118': { lat: 36.0774, lon: -115.2140 },
    '89119': { lat: 36.0847, lon: -115.1461 },
    '89120': { lat: 36.0813, lon: -115.0955 },
    '89121': { lat: 36.1215, lon: -115.0913 },
    '89122': { lat: 36.1064, lon: -115.0403 },
    '89123': { lat: 36.0352, lon: -115.1488 },
    '89124': { lat: 36.1013, lon: -115.6608 },
    '89128': { lat: 36.1968, lon: -115.2644 },
    '89129': { lat: 36.2333, lon: -115.2902 },
    '89130': { lat: 36.2540, lon: -115.2271 },
    '89131': { lat: 36.3061, lon: -115.2430 },
    '89134': { lat: 36.2027, lon: -115.3077 },
    '89135': { lat: 36.1010, lon: -115.3759 },
    '89138': { lat: 36.1668, lon: -115.3614 },
    '89139': { lat: 36.0347, lon: -115.2116 },
    '89141': { lat: 35.9884, lon: -115.2071 },
    '89142': { lat: 36.1479, lon: -115.0364 },
    '89143': { lat: 36.3223, lon: -115.2932 },
    '89144': { lat: 36.1789, lon: -115.3208 },
    '89145': { lat: 36.1677, lon: -115.2779 },
    '89146': { lat: 36.1432, lon: -115.2269 },
    '89147': { lat: 36.1128, lon: -115.2801 },
    '89148': { lat: 36.0802, lon: -115.2970 },
    '89149': { lat: 36.2723, lon: -115.2925 },
    '89156': { lat: 36.1634, lon: -114.9882 },
    '89158': { lat: 36.1080, lon: -115.1768 },  // zip-codes.com
    '89161': { lat: 36.0004, lon: -115.3639 },
    '89166': { lat: 36.3806, lon: -115.5069 },
    '89169': { lat: 36.1241, lon: -115.1413 },
    '89178': { lat: 35.9976, lon: -115.2861 },
    '89179': { lat: 35.8946, lon: -115.3319 },
    '89183': { lat: 35.9958, lon: -115.1576 },
    '89191': { lat: 36.2396, lon: -115.0257 },
    '89199': { lat: 36.1743, lon: -115.1391 },  // zip-codes.com
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ZIP_COORDS;
  }
  root.FHCZipCoords = ZIP_COORDS;
})(typeof window !== 'undefined' ? window : globalThis);
