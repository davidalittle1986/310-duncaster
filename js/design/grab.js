// "Send to Duncaster" bookmark: run on a store's product page, it reads the sizes the page lists and opens the
// design page's Add piece form with them as buttons.  tools/bookmarklet.py turns this file into the bookmark.
(function () {
  var SITE = 'https://davidalittle1986.github.io/310-duncaster/design.html';
  var num = '(\\d+(?:\\.\\d+)?)(?:\\s*(?:-|\\s)\\s*(\\d)\\/(\\d))?';          // 84, 84.5, 84 1/2
  var IN = '\\s*(?:"|\u201d|\u2033|\'\'|in\\.?|inches)';
  var val = function (m, i) { return +m[i] + (m[i + 1] ? m[i + 1] / m[i + 2] : 0); };
  // the page as text, scripts out, hidden panels (collapsed Dimensions) in; stop before other products
  var b = document.body.cloneNode(true);
  [].forEach.call(b.querySelectorAll('script,style,noscript,svg'), function (n) { n.remove(); });
  var text = (b.textContent || '').replace(/\s+/g, ' ');
  var cut = text.search(/Also In This Collection|Shop the Collection|You May Also Like|Customers Also|Recently Viewed|Complete the Look|Similar Items|More from this collection/i);
  if (cut > 2000) text = text.slice(0, cut);
  var skip = /(base|top|seat|arm|leg|clearance|shade|cushion|back|drawer|shelf|interior|opening|frame|cord|box|package|carton)[^.;]{0,16}$/i;
  var sizes = [], heights = [];
  var add = function (w, d, h, round, label) {
    if (!(w >= 6 && w <= 300 && d >= 4 && d <= 300)) return;
    for (var i = 0; i < sizes.length; i++) if (Math.abs(sizes[i].w - w) < 0.3 && Math.abs(sizes[i].d - d) < 0.3) {
      if (h && !sizes[i].h) sizes[i].h = h; return; }
    sizes.push({ w: w, d: d, h: h || 0, round: !!round, label: label });
  };
  var re, m;
  // 84" w x 40" d x 34" h   (any order of letters, optional quotes)
  re = new RegExp(num + IN + '?\\s*w(?:ide|idth)?\\.?\\s*[x\u00d7,]\\s*' + num + IN + '?\\s*d(?:eep|epth)?\\.?\\s*[x\u00d7,]\\s*' + num + IN + '?\\s*h', 'gi');
  while ((m = re.exec(text))) if (!skip.test(text.slice(Math.max(0, m.index - 30), m.index)))
    add(val(m, 1), val(m, 4), val(m, 7), false, val(m, 1) + '" w \u00d7 ' + val(m, 4) + '" d');
  // Width: 84"  Depth: 40"  Height: 34"
  re = new RegExp('width:?\\s*' + num + IN + '[^a-z]{0,6}depth:?\\s*' + num + IN + '(?:[^a-z]{0,6}height:?\\s*' + num + IN + ')?', 'gi');
  while ((m = re.exec(text))) add(val(m, 1), val(m, 4), m[7] ? val(m, 7) : 0, false, val(m, 1) + '" w \u00d7 ' + val(m, 4) + '" d');
  // 51" diam(eter), optional height after it
  re = new RegExp(num + IN + '\\s*(?:diam(?:eter)?\\.?|dia\\.|round)(?:[ ,x\u00d7]{1,4}' + num + IN + '\\s*(?:h|high|tall)\\b)?', 'gi');
  while ((m = re.exec(text))) if (!skip.test(text.slice(Math.max(0, m.index - 30), m.index))) {
    var dm = val(m, 1); add(dm, dm, m[4] ? val(m, 4) : 0, true, dm + '" round'); }
  // overall height for sizes that didn't carry one ("Overall: 51" diam, 30" h", "Height: 30"")
  re = new RegExp('overall[^:]{0,20}:[^;]{0,40}?' + num + IN + '\\s*(?:h|high|tall)\\b', 'gi');
  while ((m = re.exec(text))) heights.push(val(m, 1));
  re = new RegExp('(?:overall\\s*)?height:?\\s*' + num + IN, 'gi');
  while ((m = re.exec(text))) if (!skip.test(text.slice(Math.max(0, m.index - 30), m.index))) heights.push(val(m, 1));
  var hmax = heights.filter(function (h) { return h > 8 && h < 120; })[0] || 0;
  sizes.forEach(function (s) { if (!s.h) s.h = hmax; });
  sizes.sort(function (a, b) { return a.w * a.d - b.w * b.d; });
  sizes = sizes.slice(0, 8);
  var meta = function (p) { var e = document.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]'); return e ? e.content : ''; };
  var dec = function (s) { var t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  var h1 = document.querySelector('h1');
  var name = dec((h1 && h1.textContent.trim()) || meta('og:title') || document.title)
    .replace(/\s*\([^)]*\d[^)]*\)\s*$/, '').replace(/\s*[|\u2013-]\s*[^|\u2013-]*$/, function (x) { return /pottery barn|west elm|\\brh\\b|crate|wayfair|serena|mcgee|amazon|target|cb2|arhaus|anthropologie|ikea/i.test(x) ? '' : x; }).trim();
  var photo = meta('og:image');
  if (photo && photo.indexOf('//') === 0) photo = 'https:' + photo;
  var data = { name: name.slice(0, 80), url: location.href.split('?')[0], photo: photo, sizes: sizes };
  var u = SITE + '#add=' + encodeURIComponent(JSON.stringify(data));
  if (!window.open(u, '_blank')) location.href = u;
})();
