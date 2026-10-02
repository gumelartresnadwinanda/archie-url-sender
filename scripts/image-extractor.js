/**
 * Image Extractor for Bulk Image Sender
 * Self-contained DOM extraction logic.
 */

function extractPageImages() {
  const baseUrl = document.baseURI || window.location.href;
  const pageTitle = document.title || window.location.hostname;
  const pageUrl = window.location.href;
  const map = new Map();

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
      const absUrl = new URL(clean, baseUrl).href;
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
        if (absUrl.startsWith('data:image/')) {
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

  // 1. Scan <img> elements
  try {
    const imgElements = document.querySelectorAll('img');
    imgElements.forEach(img => {
      const w = img.naturalWidth || img.clientWidth || (img.getBoundingClientRect ? Math.round(img.getBoundingClientRect().width) : 0);
      const h = img.naturalHeight || img.clientHeight || (img.getBoundingClientRect ? Math.round(img.getBoundingClientRect().height) : 0);
      const alt = img.alt || img.title || '';

      // Parent link
      try {
        const parentAnchor = img.closest('a');
        if (parentAnchor && parentAnchor.href && /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i.test(parentAnchor.href)) {
          add(parentAnchor.href, { width: Math.max(w, 1000), height: Math.max(h, 1000), alt });
        }
      } catch {}

      // Srcset
      try {
        const srcset = img.getAttribute('srcset');
        if (srcset) {
          const best = parseSrcset(srcset);
          if (best.length > 0) add(best[0], { width: w, height: h, alt });
        }
      } catch {}

      // Data attributes
      const dataSrc = img.dataset.src || img.dataset.original || img.dataset.lazySrc ||
                      img.dataset.zoomSrc || img.dataset.highRes || img.dataset.hiresSrc;
      if (dataSrc) add(dataSrc, { width: w, height: h, alt });

      if (img.currentSrc) add(img.currentSrc, { width: w, height: h, alt });
      else if (img.src) add(img.src, { width: w, height: h, alt });
    });
  } catch {}

  // 2. Picture source elements
  try {
    document.querySelectorAll('picture source[srcset]').forEach(s => {
      const best = parseSrcset(s.getAttribute('srcset'));
      if (best.length > 0) add(best[0]);
    });
  } catch {}

  // 3. Standalone image links
  try {
    document.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (href && /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i.test(href)) {
        add(href, { alt: a.textContent || a.title || 'Linked Image' });
      }
    });
  } catch {}

  // 4. OpenGraph / Twitter meta images
  try {
    document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(m => {
      const c = m.getAttribute('content');
      if (c) add(c, { width: 1200, height: 630, alt: pageTitle });
    });
  } catch {}

  // 5. Prominent CSS Backgrounds
  try {
    const bgElements = document.querySelectorAll('header, section, article, div[class*="hero"], div[class*="banner"], div[class*="thumb"], div[class*="cover"], figure');
    const limit = Math.min(bgElements.length, 100);
    for (let i = 0; i < limit; i++) {
      const el = bgElements[i];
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

  return Array.from(map.values());
}

if (typeof globalThis !== 'undefined') {
  globalThis.extractPageImages = extractPageImages;
}
