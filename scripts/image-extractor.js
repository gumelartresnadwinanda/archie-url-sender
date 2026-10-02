/**
 * Image Extractor for Bulk Image Sender
 * Discovers and extracts all images from a web page (img tags, srcset, picture, backgrounds, links, metadata).
 */

(function (root) {
  function parseSrcset(srcsetStr, baseUrl) {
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
          if (parts[1].endsWith('w')) {
            descriptorVal = parseInt(parts[1], 10) || 1;
          } else if (parts[1].endsWith('x')) {
            descriptorVal = (parseFloat(parts[1]) || 1) * 1000;
          }
        }
        candidates.push({ url: absUrl, score: descriptorVal });
      } catch {}
    }
    // Return highest resolution candidate first
    candidates.sort((a, b) => b.score - a.score);
    return candidates.map(c => c.url);
  }

  function getFileFormat(url) {
    if (!url) return 'IMAGE';
    try {
      if (url.startsWith('data:image/')) {
        const match = url.match(/^data:image\/([a-zA-Z0-9+]+);/);
        return match ? match[1].toUpperCase() : 'DATA-IMG';
      }
      const pathname = new URL(url).pathname;
      const ext = pathname.split('.').pop();
      if (ext && ext.length <= 5 && /^[a-zA-Z0-9]+$/.test(ext)) {
        return ext.toUpperCase();
      }
    } catch {}
    return 'IMG';
  }

  function isLikelyTrackingPixel(width, height) {
    return (width === 1 && height === 1) || (width <= 2 && height <= 2);
  }

  function extractAllImagesFromDOM() {
    const baseUrl = document.baseURI || window.location.href;
    const pageTitle = document.title || window.location.hostname;
    const pageUrl = window.location.href;
    const imageMap = new Map(); // url -> metadata

    function addImage(rawUrl, metadata = {}) {
      if (!rawUrl || typeof rawUrl !== 'string') return;
      let cleanUrl = rawUrl.trim();
      if (cleanUrl.startsWith('//')) {
        cleanUrl = window.location.protocol + cleanUrl;
      }
      try {
        const absUrl = new URL(cleanUrl, baseUrl).href;
        if (!absUrl.startsWith('http://') && !absUrl.startsWith('https://') && !absUrl.startsWith('data:image/')) {
          return;
        }

        const width = metadata.width || 0;
        const height = metadata.height || 0;

        if (isLikelyTrackingPixel(width, height)) {
          return; // Skip 1x1 tracking pixels
        }

        if (imageMap.has(absUrl)) {
          // If we already have this image but found higher dimensions, update dimensions
          const existing = imageMap.get(absUrl);
          if ((width > existing.width || height > existing.height) && width > 0 && height > 0) {
            existing.width = Math.max(existing.width, width);
            existing.height = Math.max(existing.height, height);
            existing.aspectRatio = existing.height > 0 ? (existing.width / existing.height) : 1;
          }
          if (!existing.alt && metadata.alt) {
            existing.alt = metadata.alt;
          }
          return;
        }

        const format = metadata.format || getFileFormat(absUrl);
        const altText = (metadata.alt || '').trim() || (metadata.title || '').trim() || pageTitle;

        imageMap.set(absUrl, {
          id: 'img_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
          url: absUrl,
          alt: altText,
          width: width,
          height: height,
          aspectRatio: height > 0 ? (width / height) : 1,
          format: format,
          pageTitle: pageTitle,
          pageUrl: pageUrl,
          sourceType: metadata.sourceType || 'img'
        });
      } catch (err) {
        // invalid url ignored
      }
    }

    // 1. Scan <img> elements
    const imgElements = document.querySelectorAll('img');
    imgElements.forEach(img => {
      const naturalW = img.naturalWidth || 0;
      const naturalH = img.naturalHeight || 0;
      const clientW = img.clientWidth || (img.getBoundingClientRect ? Math.round(img.getBoundingClientRect().width) : 0);
      const clientH = img.clientHeight || (img.getBoundingClientRect ? Math.round(img.getBoundingClientRect().height) : 0);
      const width = naturalW || clientW || 0;
      const height = naturalH || clientH || 0;
      const alt = img.alt || img.title || '';

      // Check parent <a> tag for full-res image link
      let parentLinkHref = null;
      const parentAnchor = img.closest('a');
      if (parentAnchor && parentAnchor.href) {
        if (/\.(jpe?g|png|webp|gif|svg|avif|bmp|tiff?)(\?.*)?$/i.test(parentAnchor.href)) {
          parentLinkHref = parentAnchor.href;
        }
      }

      // Check high-res dataset attributes (lazy loading)
      const dataSrc = img.dataset.src || img.dataset.original || img.dataset.lazySrc ||
                      img.dataset.zoomSrc || img.dataset.highRes || img.dataset.hiresSrc ||
                      img.dataset.fullUrl || img.dataset.full;

      // Check srcset
      const srcset = img.getAttribute('srcset');
      if (srcset) {
        const bestSrcs = parseSrcset(srcset, baseUrl);
        if (bestSrcs.length > 0) {
          addImage(bestSrcs[0], { width, height, alt, sourceType: 'srcset' });
        }
      }

      // Check parent <picture> sources
      const parentPic = img.closest('picture');
      if (parentPic) {
        const sources = parentPic.querySelectorAll('source');
        sources.forEach(srcEl => {
          const sSrcset = srcEl.getAttribute('srcset');
          if (sSrcset) {
            const bestSrcs = parseSrcset(sSrcset, baseUrl);
            if (bestSrcs.length > 0) {
              addImage(bestSrcs[0], { width, height, alt, sourceType: 'picture' });
            }
          }
        });
      }

      if (parentLinkHref) {
        addImage(parentLinkHref, { width: Math.max(width, 1000), height: Math.max(height, 1000), alt, sourceType: 'linked-hd' });
      }

      if (dataSrc) {
        addImage(dataSrc, { width, height, alt, sourceType: 'lazy' });
      }

      if (img.currentSrc) {
        addImage(img.currentSrc, { width, height, alt, sourceType: 'img' });
      } else if (img.src) {
        addImage(img.src, { width, height, alt, sourceType: 'img' });
      }
    });

    // 2. Scan standalone <a> links pointing directly to images
    const anchorElements = document.querySelectorAll('a[href]');
    anchorElements.forEach(a => {
      const href = a.getAttribute('href');
      if (href && /\.(jpe?g|png|webp|gif|svg|avif|bmp|tiff?)(\?.*)?$/i.test(href)) {
        addImage(href, { width: 0, height: 0, alt: a.textContent || a.title || 'Linked Image', sourceType: 'link' });
      }
    });

    // 3. Scan SVG <image> elements
    const svgImages = document.querySelectorAll('image');
    svgImages.forEach(sImg => {
      const href = sImg.getAttribute('href') || sImg.getAttribute('xlink:href');
      if (href) {
        const w = parseInt(sImg.getAttribute('width'), 10) || 0;
        const h = parseInt(sImg.getAttribute('height'), 10) || 0;
        addImage(href, { width: w, height: h, alt: 'SVG Embedded Image', sourceType: 'svg' });
      }
    });

    // 4. Scan meta open-graph & twitter cards
    const metaImages = document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"], meta[property="twitter:image"]');
    metaImages.forEach(meta => {
      const content = meta.getAttribute('content');
      if (content) {
        addImage(content, { width: 1200, height: 630, alt: pageTitle, sourceType: 'meta' });
      }
    });

    // 5. Scan CSS background images on prominent elements (div, section, header, article, a, span)
    const elementsToCheck = document.querySelectorAll('header, section, article, div[class*="bg"], div[class*="banner"], div[class*="hero"], div[class*="thumb"], div[class*="image"], div[class*="photo"], div[class*="cover"], figure, .carousel-item');
    const checkedCount = Math.min(elementsToCheck.length, 250); // limit for perf
    for (let i = 0; i < checkedCount; i++) {
      const el = elementsToCheck[i];
      try {
        const bgImg = window.getComputedStyle(el).backgroundImage;
        if (bgImg && bgImg !== 'none' && bgImg.includes('url(')) {
          const match = bgImg.match(/url\(['"]?(.*?)['"]?\)/i);
          if (match && match[1]) {
            const rect = el.getBoundingClientRect();
            const w = Math.round(rect.width) || 0;
            const h = Math.round(rect.height) || 0;
            addImage(match[1], { width: w, height: h, alt: 'Background Image', sourceType: 'background' });
          }
        }
      } catch {}
    }

    return Array.from(imageMap.values());
  }

  // Export to global context or return
  if (typeof root !== 'undefined') {
    root.ImageExtractor = {
      extractAllImagesFromDOM,
      getFileFormat,
      isLikelyTrackingPixel
    };
  }

  return extractAllImagesFromDOM();
})(typeof globalThis !== 'undefined' ? globalThis : this);
