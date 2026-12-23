/**
 * Interactive visual container picker for Archie URL Sender.
 * Supports two modes via window.__archiePickerMode:
 *   - 'include': pick the target container to scan
 *   - 'exclude': pick a container to skip/exclude during scanning
 */

(function () {
  const CLEANUP_KEY = '__archieContainerPickerCleanup';

  if (typeof window[CLEANUP_KEY] === 'function') {
    window[CLEANUP_KEY](true);
  }

  const mode = window.__archiePickerMode === 'exclude' ? 'exclude' : 'include';
  const isExclude = mode === 'exclude';

  const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i;
  let currentEl = null;
  let childHistory = [];

  // Overlay elements (fixed, pointer-events: none so page hover stays accurate)
  const overlay = document.createElement('div');
  overlay.id = '__archie-picker-overlay';
  overlay.style.cssText = [
    'position: fixed',
    'z-index: 2147483646',
    'pointer-events: none',
    isExclude ? 'border: 2px dashed #b42318' : 'border: 2px solid #792333',
    isExclude ? 'background: rgba(180, 35, 24, 0.14)' : 'background: rgba(121, 35, 51, 0.14)',
    'border-radius: 4px',
    'box-shadow: 0 0 0 1px rgba(255,255,255,0.65) inset',
    'transition: top 60ms ease, left 60ms ease, width 60ms ease, height 60ms ease',
    'display: none'
  ].join(';');

  const hud = document.createElement('div');
  hud.id = '__archie-picker-hud';
  hud.style.cssText = [
    'position: fixed',
    'z-index: 2147483647',
    'pointer-events: none',
    'top: 10px',
    'left: 50%',
    'transform: translateX(-50%)',
    isExclude ? 'background: #5c1616' : 'background: #2b211c',
    'color: #fffaf4',
    'font: 600 12px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
    'padding: 7px 12px',
    'border-radius: 7px',
    'border: 1px solid rgba(255, 250, 244, 0.22)',
    'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)',
    'max-width: 90vw',
    'white-space: nowrap',
    'overflow: hidden',
    'text-overflow: ellipsis'
  ].join(';');
  hud.textContent = isExclude
    ? 'Exclude mode: hover an area to skip and click · ↑/↓ adjust · Esc cancel'
    : 'Include mode: hover a gallery container and click · ↑/↓ adjust · Esc cancel';

  document.documentElement.appendChild(overlay);
  document.documentElement.appendChild(hud);

  const prevCursor = document.documentElement.style.cursor;
  document.documentElement.style.cursor = 'crosshair';

  function isOwnElement(el) {
    return !el || el === overlay || el === hud;
  }

  function isDynamicToken(str) {
    if (!str) return true;
    if (/^\d+$/.test(str)) return true;
    if (/[0-9a-f]{8}-[0-9a-f]{4}/i.test(str)) return true;
    if (/^(active|hover|focus|selected|open|closed|visible|hidden|show|hide|is-|has-|js-)/i.test(str)) return true;
    if (str.length > 48) return true;
    return false;
  }

  function escapeCssIdent(str) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(str);
    }
    return String(str).replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
  }

  function getStableClasses(el) {
    if (!el || !el.classList || el.classList.length === 0) return [];
    const out = [];
    for (const cls of el.classList) {
      if (!isDynamicToken(cls)) out.push(cls);
      if (out.length >= 2) break;
    }
    return out;
  }

  function getShortLabel(el) {
    if (!el || el.nodeType !== 1) return 'element';
    const tag = el.tagName.toLowerCase();
    if (el.id && !isDynamicToken(el.id)) return `${tag}#${el.id}`;
    const classes = getStableClasses(el);
    if (classes.length > 0) return `${tag}.${classes.join('.')}`;
    return tag;
  }

  function isUnique(selector) {
    try {
      return document.querySelectorAll(selector).length === 1;
    } catch {
      return false;
    }
  }

  function buildSelector(el) {
    if (!el || el === document.body || el === document.documentElement) {
      return 'body';
    }

    if (el.id && !isDynamicToken(el.id)) {
      const idSel = `#${escapeCssIdent(el.id)}`;
      if (isUnique(idSel)) return idSel;
    }

    for (const attr of ['data-testid', 'data-test', 'data-component', 'data-gallery']) {
      const val = el.getAttribute(attr);
      if (val && !isDynamicToken(val)) {
        const attrSel = `${el.tagName.toLowerCase()}[${attr}="${val.replace(/"/g, '\\"')}"]`;
        if (isUnique(attrSel)) return attrSel;
      }
    }

    const tag = el.tagName.toLowerCase();
    const classes = getStableClasses(el);
    if (classes.length > 0) {
      const classSel = `${tag}.${classes.map(escapeCssIdent).join('.')}`;
      if (isUnique(classSel)) return classSel;
    }

    const parts = [];
    let node = el;
    let depth = 0;
    while (node && node.nodeType === 1 && node !== document.documentElement && depth < 5) {
      const nodeTag = node.tagName.toLowerCase();
      if (node.id && !isDynamicToken(node.id)) {
        parts.unshift(`#${escapeCssIdent(node.id)}`);
        const candidate = parts.join(' > ');
        if (isUnique(candidate)) return candidate;
        break;
      }

      const nodeClasses = getStableClasses(node);
      let segment = nodeClasses.length > 0
        ? `${nodeTag}.${nodeClasses.map(escapeCssIdent).join('.')}`
        : nodeTag;

      const parent = node.parentElement;
      if (parent) {
        const sameTagSiblings = Array.from(parent.children).filter(c => c.tagName === node.tagName);
        if (sameTagSiblings.length > 1 && nodeClasses.length === 0) {
          const idx = sameTagSiblings.indexOf(node) + 1;
          segment += `:nth-of-type(${idx})`;
        }
      }

      parts.unshift(segment);
      const candidate = parts.join(' > ');
      if (isUnique(candidate)) return candidate;

      node = parent;
      depth++;
    }

    return parts.join(' > ') || tag;
  }

  function countImagesIn(el) {
    if (!el || el.nodeType !== 1) return 0;
    const urls = new Set();
    try {
      const imgs = el.querySelectorAll('img');
      imgs.forEach(img => {
        const src = img.currentSrc || img.src || img.dataset?.src || img.dataset?.original || img.dataset?.lazySrc;
        if (src) urls.add(src);
      });
      if (el.tagName === 'IMG') {
        const src = el.currentSrc || el.src;
        if (src) urls.add(src);
      }
      el.querySelectorAll('a[href]').forEach(a => {
        const href = a.getAttribute('href');
        if (href && IMAGE_EXT_REGEX.test(href)) urls.add(href);
      });
    } catch {}
    return urls.size;
  }

  function highlightElement(el) {
    if (!el || isOwnElement(el) || el.nodeType !== 1) return;
    currentEl = el;
    const rect = el.getBoundingClientRect();
    overlay.style.display = 'block';
    overlay.style.top = `${Math.max(0, rect.top)}px`;
    overlay.style.left = `${Math.max(0, rect.left)}px`;
    overlay.style.width = `${Math.max(0, rect.width)}px`;
    overlay.style.height = `${Math.max(0, rect.height)}px`;

    const label = getShortLabel(el);
    const count = countImagesIn(el);
    const countLabel = `${count} image${count === 1 ? '' : 's'}`;
    hud.textContent = isExclude
      ? `Exclude ${label} (${countLabel} skipped) · Click to exclude · ↑/↓ adjust · Esc cancel`
      : `Include ${label} (${countLabel}) · Click to scan · ↑/↓ adjust · Esc cancel`;
  }

  function onMouseMove(e) {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || isOwnElement(target) || target === currentEl) return;
    childHistory = [];
    highlightElement(target);
  }

  function stepParent() {
    if (!currentEl || !currentEl.parentElement || currentEl.parentElement === document.documentElement) return;
    childHistory.push(currentEl);
    highlightElement(currentEl.parentElement);
  }

  function stepChild() {
    if (childHistory.length > 0) {
      const prev = childHistory.pop();
      highlightElement(prev);
      return;
    }
    if (currentEl && currentEl.firstElementChild) {
      highlightElement(currentEl.firstElementChild);
    }
  }

  function confirmSelection() {
    if (!currentEl) {
      cleanup(false);
      return;
    }
    const selector = buildSelector(currentEl);
    const label = getShortLabel(currentEl);
    const imageCount = countImagesIn(currentEl);
    const hostname = window.location.hostname.replace(/^www\./, '').toLowerCase();

    cleanup(true);
    try {
      chrome.runtime.sendMessage({
        type: 'CONTAINER_PICKED',
        mode,
        selector,
        label,
        hostname,
        imageCount
      });
    } catch {}
  }

  function onClick(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    confirmSelection();
  }

  function onContextMenu(e) {
    e.preventDefault();
    e.stopPropagation();
    cleanup(false);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup(false);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      stepParent();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      stepChild();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      confirmSelection();
    }
  }

  function onWheel(e) {
    if (!e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.deltaY < 0) stepParent();
    else stepChild();
  }

  function onReposition() {
    if (currentEl) highlightElement(currentEl);
  }

  function cleanup(silent = false) {
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('wheel', onWheel, true);
    window.removeEventListener('scroll', onReposition, true);
    window.removeEventListener('resize', onReposition, true);

    overlay.remove();
    hud.remove();
    document.documentElement.style.cursor = prevCursor || '';
    delete window[CLEANUP_KEY];
    delete window.__archiePickerMode;

    if (!silent) {
      try {
        chrome.runtime.sendMessage({ type: 'CONTAINER_PICK_CANCELLED' });
      } catch {}
    }
  }

  window[CLEANUP_KEY] = cleanup;

  document.addEventListener('mousemove', onMouseMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('wheel', onWheel, true);
  window.addEventListener('scroll', onReposition, true);
  window.addEventListener('resize', onReposition, true);
})();
