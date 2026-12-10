// Page wiring for the ZIP lookup. All logic is in lookup.js (viewModel). This file only draws.
// Builds the page with textContent and createElement only (no HTML strings). No storage, cookies, or network calls.
(function (root) {
  'use strict';

  var doc = root.document;
  if (!doc) { return; }

  var L = root.FHCLookup;
  var zipCoords = root.FHCZipCoords || {};
  var entries = root.FHCResources || [];
  var zipInput = doc.getElementById('zip-input');
  var zipMessage = doc.getElementById('zip-message');
  var statusMessage = doc.getElementById('lookup-status');
  var list = doc.getElementById('lookup-results');
  var languageSelect = doc.getElementById('language-filter');
  var serviceSelect = doc.getElementById('service-filter');

  if (!L || !zipInput || !list) { return; }

  function addOption(select, value, label) {
    var option = doc.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }

  // Fill the filter choices from verified entries only.
  function fillFilter(select, values, anyLabel) {
    if (!select) { return; }
    addOption(select, '', anyLabel);
    values.forEach(function (value) { addOption(select, value, value); });
  }

  // Dropdowns use the fixed tag lists from lookup.js, not values scraped from entries.
  fillFilter(languageSelect, L.LANGUAGE_TAGS, 'Any language');
  fillFilter(serviceSelect, L.SERVICE_TAGS, 'Any service');

  function labeled(label, value) {
    var p = doc.createElement('p');
    var strong = doc.createElement('strong');
    strong.textContent = label + ': ';
    p.appendChild(strong);
    p.appendChild(doc.createTextNode(value));
    return p;
  }

  // One card per listing. Statewide hotlines get a dashed border and a label.
  function row(item) {
    var li = doc.createElement('li');
    li.className = 'result-card' + (item.statewide ? ' result-statewide' : '');
    if (item.statewide) {
      var badge = doc.createElement('p');
      badge.className = 'statewide-label';
      badge.textContent = 'Statewide: available from any Nevada ZIP code';
      li.appendChild(badge);
    }
    var name = doc.createElement('h3');
    name.textContent = item.name;
    li.appendChild(name);
    if (item.type) { li.appendChild(labeled('Type', item.type)); }
    if (item.phoneHref) {
      var p = doc.createElement('p');
      var strong = doc.createElement('strong');
      strong.textContent = 'Phone: ';
      var link = doc.createElement('a');
      link.href = item.phoneHref;
      link.textContent = item.phone;
      p.appendChild(strong);
      p.appendChild(link);
      li.appendChild(p);
    }
    if (item.address) { li.appendChild(labeled('Address', item.address)); }
    if (item.hours) { li.appendChild(labeled('Hours', item.hours)); }
    if (item.languages) { li.appendChild(labeled('Languages', item.languages)); }
    if (item.offers) { li.appendChild(labeled('Offers', item.offers)); }
    if (item.details) { li.appendChild(labeled('Details', item.details)); }
    if (item.lastVerified) {
      li.appendChild(labeled('Last checked', item.lastVerified));
    }
    if (item.source && /^https:\/\//.test(item.source)) {
      var src = doc.createElement('p');
      var srcLabel = doc.createElement('strong');
      srcLabel.textContent = 'Source: ';
      var srcLink = doc.createElement('a');
      srcLink.href = item.source;
      srcLink.textContent = item.source;
      srcLink.rel = 'noopener noreferrer';
      src.appendChild(srcLabel);
      src.appendChild(srcLink);
      li.appendChild(src);
    }
    return li;
  }

  // Show a message. The RAINN number in it becomes a tel: link, so a phone opens its dialer.
  function setMessage(node, text) {
    node.textContent = '';
    String(text || '').split('800-656-4673').forEach(function (part, i) {
      if (i > 0) {
        var link = doc.createElement('a');
        link.href = 'tel:8006564673';
        link.textContent = '800-656-4673';
        node.appendChild(link);
      }
      if (part) { node.appendChild(doc.createTextNode(part)); }
    });
  }

  function render() {
    var vm = L.viewModel(entries, {
      zip: zipInput.value.trim(),
      language: languageSelect ? languageSelect.value : '',
      service: serviceSelect ? serviceSelect.value : '',
    }, zipCoords);
    if (zipMessage) { setMessage(zipMessage, vm.zipMessage); }
    if (statusMessage) { setMessage(statusMessage, vm.message); }
    list.textContent = '';
    vm.items.forEach(function (item) { list.appendChild(row(item)); });
  }

  zipInput.addEventListener('input', render);
  if (languageSelect) { languageSelect.addEventListener('change', render); }
  if (serviceSelect) { serviceSelect.addEventListener('change', render); }
  render();
})(typeof window !== 'undefined' ? window : globalThis);
