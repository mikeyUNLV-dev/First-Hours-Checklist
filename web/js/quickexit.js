// Quick exit: sends the visitor to a neutral site, replacing this page in history.
// Stores nothing, sets no cookies, makes no network calls.
(function (root) {
  'use strict';

  // Neutral destination, chosen by the project owner (Nov 2, 2026).
  var EXIT_URL = 'https://weather.com/';

  function isQuickExitKey(event) {
    return !!event && (event.key === 'Escape' || event.key === 'Esc');
  }

  function quickExit(loc) {
    loc.replace(EXIT_URL);
  }

  var api = { EXIT_URL: EXIT_URL, isQuickExitKey: isQuickExitKey, quickExit: quickExit };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document !== 'undefined' && root.location) {
    var button = document.getElementById('quick-exit');
    if (button) {
      button.addEventListener('click', function () { quickExit(root.location); });
    }
    document.addEventListener('keydown', function (event) {
      if (isQuickExitKey(event)) { quickExit(root.location); }
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
