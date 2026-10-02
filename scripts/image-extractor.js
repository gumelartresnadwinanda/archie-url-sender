/**
 * Media Extractor for Bulk Image & Video Sender
 * Self-contained DOM extraction logic for images and video streams.
 */

function extractPageImages() {
  const baseUrl = document.baseURI || window.location.href;
  const pageTitle = document.title || window.location.hostname;
  const pageUrl = window.location.href;
  const map = new Map();

  const VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|mkv|ogv|avi)(\?.*)?$/i;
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
      if (!clean.startsWith('blob:') && !clean.startsWith('data:')) {
        absUrl = new URL(clean, baseUrl).href;
      }

      const isHttp = absUrl.startsWith('http://') || absUrl.startsWith('https://');
      const isData = absUrl.startsWith('data:image/') || absUrl.startsWith('data:video/');
      const isBlob = absUrl.startsWith('blob:');

      if (!isHttp && !isData && !isBlob) {
        return;
      }
      const w = meta.width || 0;
      const h = meta.height || 0;
      if (w === 1 && h === 1) return; // Skip 1x1 tracking pixels

      const isVideo = meta.type === 'video' || isBlob || VIDEO_EXT_REGEX.test(absUrl);

      if (map.has(absUrl)) {
        const ex = map.get(absUrl);
        if (w > ex.width || h > ex.height) {
          ex.width = Math.max(ex.width, w);
          ex.height = Math.max(ex.height, h);
        }
        if (!ex.alt && meta.alt) ex.alt = meta.alt;
        if (!ex.poster && meta.poster) ex.poster = meta.poster;
        return;
      }

      let format = isVideo ? 'VIDEO' : 'IMG';
      try {
        if (isBlob) {
          format = 'BLOB/VID';
        } else if (absUrl.startsWith('data:')) {
          const match = absUrl.match(/^data:(?:image|video)\/([a-zA-Z0-9+]+);/);
          format = match ? match[1].toUpperCase() : (isVideo ? 'VIDEO' : 'DATA');
        } else {
          const pathname = new URL(absUrl).pathname;
          const ext = pathname.split('.').pop();
          if (ext && ext.length <= 5 && /^[a-zA-Z0-9]+$/.test(ext)) {
            format = ext.toUpperCase();
          }
        }
      } catch {}

      map.set(absUrl, {
        id: (isVideo ? 'vid_' : 'img_') + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
        url: absUrl,
        poster: meta.poster || null,
        type: isVideo ? 'video' : 'image',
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
    document.querySelectorAll('img').forEach(img => {
      const w = img.naturalWidth || img.clientWidth || 0;
      const h = img.naturalHeight || img.clientHeight || 0;
      const alt = img.alt || img.title || '';

      const parentA = img.closest('a');
      if (parentA && parentA.href) {
        if (VIDEO_EXT_REGEX.test(parentA.href)) {
          add(parentA.href, { width: Math.max(w, 1280), height: Math.max(h, 720), alt, type: 'video', poster: img.src || img.currentSrc });
        } else if (IMAGE_EXT_REGEX.test(parentA.href)) {
          add(parentA.href, { width: Math.max(w, 1000), height: Math.max(h, 1000), alt });
        }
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

  // 2. Scan <video> and <source> elements (including Video.js .vjs-tech, Plyr, JWPlayer, DPlayer, etc.)
  try {
    document.querySelectorAll('video, .vjs-tech, [data-vjs-player] video').forEach(vid => {
      const w = vid.videoWidth || vid.clientWidth || parseInt(vid.getAttribute('width'), 10) || 0;
      const h = vid.videoHeight || vid.clientHeight || parseInt(vid.getAttribute('height'), 10) || 0;
      
      // Find poster (on video tag or parent player container like Video.js .vjs-poster)
      let poster = vid.poster || vid.getAttribute('poster') || '';
      if (!poster) {
        const playerContainer = vid.closest('.video-js, .plyr, .dplayer, [class*="player"]');
        if (playerContainer) {
          const posterDiv = playerContainer.querySelector('.vjs-poster, [class*="poster"]');
          if (posterDiv) {
            const bg = posterDiv.style?.backgroundImage || window.getComputedStyle(posterDiv).backgroundImage;
            if (bg && bg !== 'none' && bg.includes('url(')) {
              const match = bg.match(/url\(['"]?(.*?)['"]?\)/i);
              if (match && match[1]) poster = match[1];
            }
          }
        }
      }

      const alt = vid.title || vid.getAttribute('aria-label') || pageTitle || 'Video Clip';

      if (poster) {
        add(poster, { width: w, height: h, alt: `${alt} (Poster)` });
      }

      // Check all possible video URL sources on the element
      const sources = [
        vid.currentSrc,
        vid.src,
        vid.getAttribute('src'),
        vid.dataset?.src,
        vid.dataset?.url,
        vid.dataset?.original,
        vid.dataset?.mp4,
        vid.dataset?.hls
      ];

      for (const s of sources) {
        if (s) add(s, { width: w, height: h, alt, type: 'video', poster });
      }

      vid.querySelectorAll('source').forEach(s => {
        const src = s.getAttribute('src') || s.src || s.dataset?.src;
        if (src) {
          add(src, { width: w, height: h, alt, type: 'video', poster });
        }
      });
    });
  } catch {}

  // 3. Picture source elements
  try {
    document.querySelectorAll('picture source[srcset]').forEach(s => {
      const best = parseSrcset(s.getAttribute('srcset'));
      if (best.length > 0) add(best[0]);
    });
  } catch {}

  // 4. Standalone media links
  try {
    document.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (href) {
        if (VIDEO_EXT_REGEX.test(href)) {
          add(href, { alt: a.textContent || a.title || 'Linked Video', type: 'video' });
        } else if (IMAGE_EXT_REGEX.test(href)) {
          add(href, { alt: a.textContent || a.title || 'Linked Image' });
        }
      }
    });
  } catch {}

  // 5. OpenGraph / Twitter meta cards (Images and Videos)
  try {
    document.querySelectorAll('meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"], meta[name="twitter:player:stream"]').forEach(m => {
      const c = m.getAttribute('content');
      if (c) add(c, { width: 1920, height: 1080, alt: pageTitle, type: 'video' });
    });

    document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(m => {
      const c = m.getAttribute('content');
      if (c) add(c, { width: 1200, height: 630, alt: pageTitle });
    });
  } catch {}

  // 6. Prominent CSS Backgrounds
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
