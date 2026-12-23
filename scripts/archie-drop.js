/**
 * Archie Drop local bridge client (http://127.0.0.1:47391).
 * Works across Service Worker, Popup, and Manager page contexts.
 */
(function (root) {
  const BRIDGE_BASE = 'http://127.0.0.1:47391';
  const NOT_RUNNING_MSG =
    'Archie Drop is not running or not installed. Start Archie Drop on your PC (port 47391) or switch to a Telegram profile.';
  const NOT_SIGNED_IN_MSG =
    'Archie Drop is running, but you are not signed in. Open Archie Drop and sign in with Passport first.';

  async function getStatus(timeoutMs = 1500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${BRIDGE_BASE}/status`, {
        method: 'GET',
        signal: controller.signal
      });
      if (!resp.ok) {
        return {
          ok: false,
          installed: false,
          authenticated: false,
          error: `Archie Drop returned HTTP ${resp.status}.`
        };
      }
      const data = await resp.json().catch(() => ({}));
      const authenticated = Boolean(data.authenticated);
      return {
        ok: Boolean(data.ok),
        installed: true,
        authenticated,
        user: data.user || null,
        category: data.category || 'unsorted',
        window: data.window || null,
        error: authenticated ? '' : NOT_SIGNED_IN_MSG
      };
    } catch {
      return {
        ok: false,
        installed: false,
        authenticated: false,
        user: null,
        category: '',
        window: null,
        error: NOT_RUNNING_MSG
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendUrls(urls, optionsOrCategory = '', timeoutMs = 20000) {
    const list = (Array.isArray(urls) ? urls : [urls])
      .map(u => String(u || '').trim())
      .filter(u => /^https?:\/\//i.test(u));

    if (list.length === 0) {
      return { success: false, error: 'No valid HTTP(S) URLs to send.' };
    }

    const opts = (optionsOrCategory && typeof optionsOrCategory === 'object')
      ? optionsOrCategory
      : { category: optionsOrCategory };

    const payload = {
      urls: list,
      category: String(opts.category || '').trim()
    };

    const creator = String(opts.creator || '').trim();
    const albumName = String(opts.albumName || opts.album || '').trim();
    if (creator) payload.creator = creator;
    if (albumName) payload.album = albumName;

    const effectiveTimeout = Math.min(120000, Math.max(timeoutMs, 30000 + list.length * 250));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);
    try {
      const resp = await fetch(`${BRIDGE_BASE}/drop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        return {
          success: false,
          error: data.message || `Archie Drop failed (HTTP ${resp.status}).`
        };
      }
      return {
        success: true,
        message: data.message || `Queued ${list.length} link(s)`
      };
    } catch {
      return {
        success: false,
        notInstalled: true,
        error: NOT_RUNNING_MSG
      };
    } finally {
      clearTimeout(timer);
    }
  }

  root.ArchieDropService = {
    BRIDGE_BASE,
    NOT_RUNNING_MSG,
    NOT_SIGNED_IN_MSG,
    getStatus,
    sendUrls
  };
})(typeof self !== 'undefined' ? self : window);
