/* Shared EN/中文 switch for the Mel Robbins static clone. */
(function () {
  var DICT = window.MR_I18N_DICT || {};
  // Page-scoped long-text translations are inlined per page as MR_PAGE_DICT
  // (keeps the shared i18n-dict.js small). Merge them over the global dict.
  if (window.MR_PAGE_DICT) {
    DICT = Object.assign({}, DICT, window.MR_PAGE_DICT);
  }
  var EXISTING = {};
  (window.MR_EXISTING_PATHS || []).forEach(function (p) { EXISTING[p] = 1; });
  var origText = new WeakMap();
  var origAttr = new WeakMap();
  var ATTRS = ['aria-label', 'placeholder', 'alt', 'title', 'content'];
  var lang = 'en';
  try { lang = localStorage.getItem('mr_lang') || 'en'; } catch (e) {}

  // Episode-number labels on podcast cards come in several formats
  // ("Episode #463", "Episode: 462", "Episode 235") and the translation cache
  // has missing and even misaligned entries for them (e.g. "Episode #138" ->
  // "第19集"). Normalize every *pure* episode-number label to one form: 第N集.
  // Titles carrying a guest ("Episode #275 | Dr. ...") won't match and keep
  // their full dictionary translation.
  var EPISODE_NUM_RE = /^episode\s*[:#]?\s*(\d{1,4})\s*$/i;
  function tr(s) {
    var em = s.match(EPISODE_NUM_RE);
    if (em) return '\u7b2c' + parseInt(em[1], 10) + '\u96c6';
    if (Object.prototype.hasOwnProperty.call(DICT, s)) return DICT[s];
    // Algolia injects titles with long whitespace runs, e.g.
    // "Episode #468        |      David Kessler" -- collapse spaces so the
    // normalized key matches the dictionary entry.
    var collapsed = s.replace(/\s+/g, ' ').trim();
    if (collapsed !== s && Object.prototype.hasOwnProperty.call(DICT, collapsed)) return DICT[collapsed];
    return null;
  }

  function walkText(root, cb) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        var t = p.tagName;
        if (t === 'SCRIPT' || t === 'STYLE' || t === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
        if (p.closest && p.closest('#mr-lang-switch')) return NodeFilter.FILTER_REJECT;
        // transcript blocks handle their own EN/ZH switch via display, skip dict replacement
        if (p.closest && p.closest('[data-mr-transcript]')) return NodeFilter.FILTER_REJECT;
        if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n;
    while ((n = w.nextNode())) cb(n);
  }

  function apply() {
    walkText(document.body, function (n) {
      if (!origText.has(n)) origText.set(n, n.nodeValue);
      var orig = origText.get(n);
      var key = orig.trim();
      var val = orig;
      if (lang === 'zh') {
        var zh = tr(key);
        if (zh !== null) {
          var lead = (orig.match(/^\s*/) || [''])[0];
          var trail = (orig.match(/\s*$/) || [''])[0];
          val = lead + zh + trail;
        }
      }
      if (n.nodeValue !== val) n.nodeValue = val;
    });
    var els = document.querySelectorAll('body *');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest && el.closest('#mr-lang-switch')) continue;
      if (!origAttr.has(el)) origAttr.set(el, {});
      var store = origAttr.get(el);
      for (var j = 0; j < ATTRS.length; j++) {
        var a = ATTRS[j];
        if (!el.hasAttribute(a)) continue;
        if (!(a in store)) store[a] = el.getAttribute(a);
        var origin = store[a];
        if (lang === 'zh') {
          var z = tr(origin.trim());
          if (z !== null && el.getAttribute(a) !== z) el.setAttribute(a, z);
        } else if (el.getAttribute(a) !== origin) {
          el.setAttribute(a, origin);
        }
      }
    }
    document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'en');
    // translate document title with a small, safe phrase map only
    if (!window.__mrOrigTitle) window.__mrOrigTitle = document.title;
    if (lang === 'zh') {
      var t = window.__mrOrigTitle;
      // brand + book title only; keep episode/article titles in original language
      t = t.split('The Let Them Theory').join('\u300a\u968f\u5b83\u53bb\u5427\u300b\u7406\u8bba')
           .split('Mel Robbins').join('\u6885\u5c14\u00b7\u7f57\u5bbe\u65af');
      // short topic pages: "Anxiety - 梅尔·罗宾斯" -> translate the leading topic word
      var topicWords = { 'Anxiety': '\u7126\u8651', 'Confidence': '\u81ea\u4fe1', 'Habits': '\u4e60\u60ef',
        'Health': '\u5065\u5eb7', 'Happiness': '\u5e78\u798f', 'Motivation': '\u52a8\u529b',
        'Relationships': '\u4eba\u9645\u5173\u7cfb' };
      var first = t.split(' ')[0];
      if (topicWords[first]) t = topicWords[first] + t.slice(first.length);
      document.title = t;
    } else {
      document.title = window.__mrOrigTitle;
    }
    // transcript blocks: show the matching language version, hide the other.
    // Keep the reader on the SAME transcript line across EN/ZH switches:
    // remember the line at the top of the visible body's viewport and the
    // pixel offset inside that line, then restore it in the other language.
    var trBlocks = document.querySelectorAll('[data-mr-transcript]');
    var trSync = [];
    for (var si = 0; si < trBlocks.length; si++) {
      var bodies = trBlocks[si].querySelectorAll('.mr-tr-body');
      var from = null, to = null;
      for (var bi = 0; bi < bodies.length; bi++) {
        var bl = bodies[bi].getAttribute('data-mr-lang');
        if (bl === lang) to = bodies[bi];
        else if (bodies[bi].style.display !== 'none') from = bodies[bi];
      }
      if (from && to && from !== to) {
        var fl = from.querySelectorAll('.mr-tr-line');
        var idx = 0, lineTop = 0;
        var fTop = from.getBoundingClientRect().top;
        for (var li = 0; li < fl.length; li++) {
          var y = fl[li].getBoundingClientRect().top - fTop + from.scrollTop;
          if (y <= from.scrollTop + 4) { idx = li; lineTop = y; } else break;
        }
        trSync.push({ to: to, idx: idx, delta: from.scrollTop - lineTop });
      }
    }
    for (var ti = 0; ti < trBlocks.length; ti++) {
      var parts = trBlocks[ti].querySelectorAll('[data-mr-lang]');
      for (var pi = 0; pi < parts.length; pi++) {
        var partLang = parts[pi].getAttribute('data-mr-lang');
        parts[pi].style.display = (partLang === lang) ? '' : 'none';
      }
    }
    for (var sj = 0; sj < trSync.length; sj++) {
      var s = trSync[sj];
      var lines = s.to.querySelectorAll('.mr-tr-line');
      var target = lines[Math.min(s.idx, lines.length - 1)];
      if (!target) continue;
      var tTop = target.getBoundingClientRect().top - s.to.getBoundingClientRect().top + s.to.scrollTop;
      s.to.scrollTop = Math.max(0, tTop + s.delta);
    }
    try { localStorage.setItem('mr_lang', lang); } catch (e) {}
    var btns = document.querySelectorAll('#mr-lang-switch button');
    for (var k = 0; k < btns.length; k++) {
      btns[k].classList.toggle('active', btns[k].getAttribute('data-lang') === lang);
    }
  }

  // This clone includes the crawled pages. Only intercept internal links whose
  // target page was NOT crawled, so real navigation works and dead links don't 404.
  // Algolia cards can carry absolute official URLs like
  // https://www.melrobbins.com/episode/episode-469/ -- turn those into站内
  // relative links so navigation never leaves the clone.
  function localEpisodeHref(href) {
    if (!href) return null;
    var m = href.match(/^https?:\/\/(?:www\.)?melrobbins\.com(\/episode\/[^?#]*(?:[?#].*)?)$/i);
    if (!m) return null;
    var base = window.MR_BASE || '/';
    return base + m[1].replace(/^\/+/, '');
  }
  function fixRuntimeLinks() {
    var as = document.querySelectorAll('a[href]');
    for (var i = 0; i < as.length; i++) {
      var h = as[i].getAttribute('href');
      var local = localEpisodeHref(h);
      if (local && local !== h) as[i].setAttribute('href', local);
    }
  }
  function guardLinks() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href) return;
      var local = localEpisodeHref(href);
      if (local) { a.setAttribute('href', local); href = local; }
      if (/^(https?:)?\/\//.test(href) || href.charAt(0) === '#') return;
      // Never intercept file downloads or non-navigational schemes (blob:/data:/mailto:/tel:).
      // Previously a[download] with a blob: href got preventDefault()'d here, which
      // silently cancelled the browser download for transcript .md export.
      if (a.hasAttribute('download')) return;
      if (/^(blob|data|mailto|tel|javascript):/i.test(href)) return;
      // resolve href to an absolute path
      var tmp = document.createElement('a');
      tmp.href = href;
      var path = tmp.pathname;
      if (!path.endsWith('/')) path += '/';
      if (EXISTING[path]) return; // real page exists -> allow navigation
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, true);
  }

  // Some images are injected at runtime by the theme JS as absolute URLs
  // pointing to the origin (often http://, which the static crawler missed).
  // Rewrite them to local relative paths so they load from the clone.
  // Map a single asset path to its hosted URL: uploads images -> Supabase,
  // other assets -> local relative path from MR_BASE.
  function mapAsset(p) {
    var m = p.match(/(?:https?:\/\/www\.melrobbins\.com\/|\/|\.\.\/)*?(wp-content\/uploads\/[^\s]+)$/);
    if (m && window.MR_IMG_BASE) return window.MR_IMG_BASE + m[1].slice('wp-content/uploads/'.length);
    // strip origin / leading slashes for non-upload assets
    var base = window.MR_BASE || '';
    return p.replace(/^(?:https?:\/\/www\.melrobbins\.com\/|\/+|\.\.\/)+/, base);
  }
  function rewriteSrcset(v) {
    // srcset entries: "url 300w, url2 600w" -- rewrite each URL, keep descriptors
    return v.split(',').map(function (part) {
      var mm = part.match(/^(\s*)(\S+)(.*)$/);
      if (!mm) return part;
      return mm[1] + mapAsset(mm[2]) + mm[3];
    }).join(',');
  }
  function fixRuntimeImages() {
    var imgs = document.querySelectorAll('img[src], img[srcset], source[srcset]');
    for (var i = 0; i < imgs.length; i++) {
      var el = imgs[i];
      var v = el.getAttribute('src');
      if (v) { var nv = mapAsset(v); if (nv !== v) el.setAttribute('src', nv); }
      var ss = el.getAttribute('srcset');
      if (ss) { var ns = rewriteSrcset(ss); if (ns !== ss) el.setAttribute('srcset', ns); }
    }
  }

  // Translate text injected AFTER load (Algolia InstantSearch podcast cards).
  // apply() only walks the DOM once; cards fetched from Algolia appear later.
  var translating = false;
  function translateNewNode(node) {
    if (lang !== 'zh' || translating) return;
    if (!node || !node.nodeType) return;
    var texts = [];
    if (node.nodeType === 3) texts.push(node);
    else if (node.querySelectorAll) {
      var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var p = n.parentElement;
          if (!p || !n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (p.closest && (p.closest('#mr-lang-switch') || p.closest('[data-mr-transcript]'))) return NodeFilter.FILTER_REJECT;
          if (['SCRIPT', 'STYLE', 'NOSCRIPT'].indexOf(p.tagName) >= 0) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      var n; while ((n = w.nextNode())) texts.push(n);
    }
    if (!texts.length) return;
    translating = true;
    for (var i = 0; i < texts.length; i++) {
      var tn = texts[i];
      if (!origText.has(tn)) origText.set(tn, tn.nodeValue);
      var orig = origText.get(tn);
      var zh = tr(orig.trim());
      if (zh !== null) {
        var lead = (orig.match(/^\s*/) || [''])[0], trail = (orig.match(/\s*$/) || [''])[0];
        var val = lead + zh + trail;
        if (tn.nodeValue !== val) tn.nodeValue = val;
      }
    }
    translating = false;
  }
  function observeDynamic() {
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(function (muts) {
      // Algolia cards may arrive later than the startup timers; rewrite their
      // absolute official links/images as soon as they are inserted into the DOM.
      fixRuntimeLinks();
      fixRuntimeImages();
      if (lang !== 'zh' || translating) return;
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) translateNewNode(added[j]);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    var sw = document.getElementById('mr-lang-switch');
    if (sw) {
      var btns = sw.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          lang = this.getAttribute('data-lang');
          apply();
        });
      }
    }
    guardLinks();
    fixRuntimeImages();
    fixRuntimeLinks();
    observeDynamic();
    apply();
    setTimeout(function () { fixRuntimeImages(); fixRuntimeLinks(); apply(); }, 400);
    setTimeout(function () { fixRuntimeImages(); fixRuntimeLinks(); apply(); }, 1500);
    setTimeout(function () { fixRuntimeImages(); fixRuntimeLinks(); }, 3000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
