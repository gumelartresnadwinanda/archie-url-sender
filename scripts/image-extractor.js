/**
 * Image URL extractor for Archie URL Sender
 * Self-contained DOM extraction logic for web images, with optional container scoping
 * and excluded-container filtering.
 */

function extractPageImages(rootSelector = null, excludeSelectors = []) {
  const baseUrl = document.baseURI || window.location.href;
  const pageTitle = document.title || window.location.hostname;
  const pageUrl = window.location.href;
  const map = new Map();

  let scope = document;
  let matchedContainer = false;
  const cleanSelector = typeof rootSelector === 'string' ? rootSelector.trim() : '';

  if (cleanSelector) {
    try {
      const el = document.querySelector(cleanSelector);
      if (el) {
        scope = el;
        matchedContainer = true;
      }
    } catch {
      // Invalid selector; fall back to full document
    }
  }

  // Collect all excluded DOM subtrees
  const excludedRoots = [];
  if (Array.isArray(excludeSelectors)) {
    for (const rawSel of excludeSelectors) {
      const sel = typeof rawSel === 'string' ? rawSel.trim() : '';
      if (!sel) continue;
      try {
        document.querySelectorAll(sel).forEach(el => excludedRoots.push(el));
      } catch {
        // Ignore invalid exclude selector
      }
    }
  }

  function isExcluded(el) {
    if (!el || excludedRoots.length === 0) return false;
    for (let i = 0; i < excludedRoots.length; i++) {
      const ex = excludedRoots[i];
      if (ex === el || ex.contains(el)) return true;
    }
    return false;
  }

  const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i;

  function parseSrcset(srcsetStr) {
    if (!srcsetStr) return [];
    const candidates = [];
    const entries = srcsetStr.split(/,\s+/);
    for (const entry of entries) {
      const parts = entry.trim().split(/\s+/);
      if (!parts[0]) continue;
      try {
        const absUrl = new URL(parts[0], baseUrl).href;
        let descriptorVal = 1;
        if (parts[1]) {
          if (parts[1].endsWith('w')) descriptorVal = parseInt(parts[1], 10) || 1;
          else if (parts[1].endsWith('x')) descriptorVal = (parseFloat(parts[1]) || 1) * 1000;
        }
        candidates.push({ url: absUrl, score: descriptorVal });
      } catch {}
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.map(c => c.url);
  }

  function add(url, meta = {}) {
    if (!url || typeof url !== 'string') return;
    let clean = url.trim();
    if (clean.startsWith('//')) clean = window.location.protocol + clean;
    try {
      let absUrl = clean;
      if (!clean.startsWith('data:')) {
        absUrl = new URL(clean, baseUrl).href;
      }

      if (!absUrl.startsWith('http://') && !absUrl.startsWith('https://') && !absUrl.startsWith('data:image/')) {
        return;
      }

      const w = meta.width || 0;
      const h = meta.height || 0;
      if (w === 1 && h === 1) return; // Skip 1x1 tracking pixels

      if (map.has(absUrl)) {
        const ex = map.get(absUrl);
        if (w > ex.width || h > ex.height) {
          ex.width = Math.max(ex.width, w);
          ex.height = Math.max(ex.height, h);
        }
        if (!ex.alt && meta.alt) ex.alt = meta.alt;
        return;
      }

      let format = 'IMG';
      try {
        if (absUrl.startsWith('data:')) {
          const match = absUrl.match(/^data:image\/([a-zA-Z0-9+]+);/);
          format = match ? match[1].toUpperCase() : 'DATA';
        } else {
          const pathname = new URL(absUrl).pathname;
          const ext = pathname.split('.').pop();
          if (ext && ext.length <= 5 && /^[a-zA-Z0-9]+$/.test(ext)) {
            format = ext.toUpperCase();
          }
        }
      } catch {}

      map.set(absUrl, {
        id: 'img_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
        kind: 'image',
        url: absUrl,
        alt: (meta.alt || meta.title || pageTitle || '').trim(),
        width: w,
        height: h,
        format: format,
        pageTitle: pageTitle,
        pageUrl: pageUrl,
        status: 'pending'
      });
    } catch {}
  }

  function queryIncludingSelf(selector) {
    const list = Array.from(scope.querySelectorAll(selector));
    if (scope !== document && typeof scope.matches === 'function' && scope.matches(selector)) {
      list.unshift(scope);
    }
    return list;
  }

  // 1. Scan <img> elements
  try {
    queryIncludingSelf('img').forEach(img => {
      if (isExcluded(img)) return;
      const w = img.naturalWidth || img.clientWidth || 0;
      const h = img.naturalHeight || img.clientHeight || 0;
      const alt = img.alt || img.title || '';

      const parentA = img.closest('a');
      if (parentA && !isExcluded(parentA) && parentA.href && IMAGE_EXT_REGEX.test(parentA.href)) {
        add(parentA.href, { width: Math.max(w, 1000), height: Math.max(h, 1000), alt });
      }

      const srcset = img.getAttribute('srcset');
      if (srcset) {
        const best = parseSrcset(srcset);
        if (best.length > 0) add(best[0], { width: w, height: h, alt });
      }

      const dataSrc = img.dataset.src || img.dataset.original || img.dataset.lazySrc ||
                      img.dataset.zoomSrc || img.dataset.highRes || img.dataset.hiresSrc;
      if (dataSrc) add(dataSrc, { width: w, height: h, alt });

      if (img.currentSrc) add(img.currentSrc, { width: w, height: h, alt });
      else if (img.src) add(img.src, { width: w, height: h, alt });
    });
  } catch {}

  // 2. Picture source elements
  try {
    queryIncludingSelf('picture source[srcset]').forEach(s => {
      if (isExcluded(s)) return;
      const best = parseSrcset(s.getAttribute('srcset'));
      if (best.length > 0) add(best[0]);
    });
  } catch {}

  // 3. Standalone image links
  try {
    queryIncludingSelf('a[href]').forEach(a => {
      if (isExcluded(a)) return;
      const href = a.getAttribute('href');
      if (href && IMAGE_EXT_REGEX.test(href)) {
        add(href, { alt: a.textContent || a.title || 'Linked Image' });
      }
    });
  } catch {}

  // 4. OpenGraph / Twitter meta cards (full-page scans only)
  if (!matchedContainer) {
    try {
      document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(m => {
        const c = m.getAttribute('content');
        if (c) add(c, { width: 1200, height: 630, alt: pageTitle });
      });
    } catch {}
  }

  // 5. Prominent CSS Backgrounds
  try {
    const bgSelector = 'header, section, article, div[class*="hero"], div[class*="banner"], div[class*="thumb"], div[class*="cover"], div[class*="card"], div[class*="item"], figure';
    const bgElements = queryIncludingSelf(bgSelector);
    const limit = Math.min(bgElements.length, 150);
    for (let i = 0; i < limit; i++) {
      const el = bgElements[i];
      if (isExcluded(el)) continue;
      const bg = window.getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none' && bg.includes('url(')) {
        const match = bg.match(/url\(['"]?(.*?)['"]?\)/i);
        if (match && match[1]) {
          const rect = el.getBoundingClientRect();
          add(match[1], { width: Math.round(rect.width) || 0, height: Math.round(rect.height) || 0, alt: 'Background Image' });
        }
      }
    }
  } catch {}

  return {
    images: Array.from(map.values()),
    matchedContainer,
    excludedCount: excludedRoots.length,
    selector: cleanSelector
  };
}

if (typeof globalThis !== 'undefined') {
  globalThis.extractPageImages = extractPageImages;
}
