(() => {
  const HOST = location.hostname.replace(/^www\./, "").replace(/^m\./, "");
  const INJECTED_ATTR = "data-archie-injected";

  const ICON_DROP = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
  const ICON_CHECK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  const ICON_ORB = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;

  let toastEl = null;
  let toastTimer = null;

  function showToast(message, ok = true) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "archie-page-toast";
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.className = `archie-page-toast ${ok ? "is-ok" : "is-err"} is-visible`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove("is-visible");
    }, 2400);
  }

  function computeTargetPoint(boxWin) {
    if (boxWin && boxWin.visible && typeof boxWin.x === "number") {
      const topChrome = Math.max(0, window.outerHeight - window.innerHeight);
      const rawX = boxWin.x + (boxWin.width || 324) / 2 - window.screenX;
      const rawY = boxWin.y + (boxWin.height || 224) / 2 - (window.screenY + topChrome);
      return {
        x: Math.min(Math.max(rawX, 24), window.innerWidth - 24),
        y: Math.min(Math.max(rawY, 24), window.innerHeight - 24),
      };
    }
    return {
      x: window.innerWidth - 36,
      y: window.innerHeight - 36,
    };
  }

  function animateFlyToBox(buttonEl, boxWin) {
    const rect = buttonEl.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    const target = computeTargetPoint(boxWin);

    // Launch ripple at button
    const ripple = document.createElement("div");
    ripple.className = "archie-fly-ripple";
    ripple.style.left = `${startX - 17}px`;
    ripple.style.top = `${startY - 17}px`;
    document.documentElement.appendChild(ripple);
    const rippleAnim = ripple.animate(
      [
        { transform: "scale(0.65)", opacity: 0.9 },
        { transform: "scale(1.85)", opacity: 0 },
      ],
      { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );
    rippleAnim.onfinish = () => ripple.remove();

    // Arced flying orb toward Archie Drop box
    const dx = target.x - startX;
    const dy = target.y - startY;
    const midX = dx * 0.45;
    const midY = dy * 0.45 - Math.min(90, Math.max(36, Math.hypot(dx, dy) * 0.16));

    const orb = document.createElement("div");
    orb.className = "archie-fly-orb";
    orb.innerHTML = ICON_ORB;
    orb.style.left = `${startX - 15}px`;
    orb.style.top = `${startY - 15}px`;
    document.documentElement.appendChild(orb);

    const orbAnim = orb.animate(
      [
        { transform: "translate(0px, 0px) scale(0.75)", opacity: 0.95 },
        {
          transform: `translate(${midX}px, ${midY}px) scale(1.12)`,
          opacity: 1,
          offset: 0.45,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(0.32)`, opacity: 0.15 },
      ],
      { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );
    orbAnim.onfinish = () => orb.remove();
  }

  async function sendMessageSafe(payload) {
    try {
      return await chrome.runtime.sendMessage(payload);
    } catch {
      return { ok: false, message: "Extension reloaded — refresh page" };
    }
  }

  function createDropButton(variantClass, getUrl, labelText = "") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `archie-drop-btn ${variantClass}`;
    btn.title = "Send to Archie Drop";
    btn.setAttribute("aria-label", "Send to Archie Drop");
    btn.innerHTML = labelText ? `${ICON_DROP}<span>${labelText}</span>` : ICON_DROP;

    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (btn.classList.contains("is-sending")) return;

      const url = getUrl();
      if (!url) {
        showToast("Could not find post URL", false);
        return;
      }

      btn.classList.add("is-sending");
      btn.classList.remove("is-ok", "is-err");

      // Fetch box status/position first so we show a clear error if Archie Drop isn't installed/running.
      const status = await sendMessageSafe({ type: "ARCHIE_DROP_STATUS" });
      if (!status || !status.installed) {
        btn.classList.remove("is-sending");
        btn.classList.add("is-err");
        showToast(
          (status && status.error) || "Archie Drop is not running or not installed",
          false
        );
        setTimeout(() => btn.classList.remove("is-err"), 2200);
        return;
      }

      if (!status.authenticated) {
        btn.classList.remove("is-sending");
        btn.classList.add("is-err");
        showToast(
          status.error || "Sign in to Archie Drop first",
          false
        );
        setTimeout(() => btn.classList.remove("is-err"), 2200);
        return;
      }

      animateFlyToBox(btn, status.window || null);

      const res = await sendMessageSafe({ type: "ARCHIE_DROP_SEND", url });
      btn.classList.remove("is-sending");

      if (res && res.ok) {
        btn.classList.add("is-ok");
        btn.innerHTML = labelText ? `${ICON_CHECK}<span>Sent</span>` : ICON_CHECK;
        showToast(res.message || "Queued in Archie Drop", true);
        setTimeout(() => {
          btn.classList.remove("is-ok");
          btn.innerHTML = labelText ? `${ICON_DROP}<span>${labelText}</span>` : ICON_DROP;
        }, 1600);
      } else {
        btn.classList.add("is-err");
        showToast((res && res.message) || "Archie Drop is not running or not installed", false);
        setTimeout(() => btn.classList.remove("is-err"), 2200);
      }
    });

    return btn;
  }

  /* ---------- Platform-specific injectors ---------- */

  function extractXUrl(article) {
    const timeLink = article.querySelector('a[href*="/status/"] time')?.closest("a");
    const statusLink = timeLink || article.querySelector('a[href*="/status/"]');
    if (statusLink) {
      const href = statusLink.getAttribute("href") || "";
      const match = href.match(/^\/([^/]+)\/status\/(\d+)/);
      if (match) return `https://x.com/${match[1]}/status/${match[2]}`;
    }
    if (/\/status\/\d+/.test(location.pathname)) {
      return `https://x.com${location.pathname.split("?")[0]}`;
    }
    return location.href;
  }

  function scanX() {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (const article of articles) {
      const bar = article.querySelector('div[role="group"]');
      if (!bar || bar.hasAttribute(INJECTED_ATTR)) continue;
      bar.setAttribute(INJECTED_ATTR, "1");
      const btn = createDropButton("archie-drop-btn--x", () => extractXUrl(article));
      bar.appendChild(btn);
    }
  }

  function extractTikTokUrl(container) {
    const link =
      container.querySelector('a[href*="/video/"]') ||
      container.querySelector('a[href*="/photo/"]');
    if (link && link.href) return link.href.split("?")[0];
    if (/\/(video|photo)\/\d+/.test(location.pathname)) {
      return `https://www.tiktok.com${location.pathname}`;
    }
    return location.href;
  }

  function scanTikTok() {
    const bars = document.querySelectorAll(
      'section[class*="ActionBar"], div[class*="DivActionItemContainer"]'
    );
    for (const bar of bars) {
      if (bar.hasAttribute(INJECTED_ATTR)) continue;
      // Only inject into bars that actually have a like/share action icon.
      if (!bar.querySelector('[data-e2e*="like"], [data-e2e*="share"], [data-e2e*="comment"]')) {
        continue;
      }
      bar.setAttribute(INJECTED_ATTR, "1");
      const container = bar.closest("article, [data-e2e='recommend-list-item-container'], div[class*='DivItemContainer']") || document;
      const wrap = document.createElement("div");
      wrap.className = "archie-drop-wrap--tiktok";
      const btn = createDropButton("archie-drop-btn--tiktok", () => extractTikTokUrl(container));
      const lbl = document.createElement("span");
      lbl.className = "archie-drop-label--tiktok";
      lbl.textContent = "Archie";
      wrap.append(btn, lbl);
      bar.appendChild(wrap);
    }
  }

  function extractInstagramUrl(scope) {
    const timeLink =
      scope.querySelector('a[href*="/p/"] time, a[href*="/reel/"] time, a[href*="/reels/"] time')?.closest("a");
    const link =
      timeLink ||
      scope.querySelector('a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"]');
    if (link) {
      const href = link.getAttribute("href") || "";
      if (href.startsWith("/")) return `https://www.instagram.com${href.split("?")[0]}`;
      if (/^https?:\/\//i.test(href)) return href.split("?")[0];
    }
    return location.href.split("?")[0];
  }

  function scanInstagram() {
    // Feed posts & post modals
    const articles = document.querySelectorAll("article");
    for (const article of articles) {
      const sections = article.querySelectorAll("section");
      for (const section of sections) {
        if (section.hasAttribute(INJECTED_ATTR)) continue;
        const hasActions = section.querySelector(
          'svg[aria-label="Like"], svg[aria-label="Unlike"], svg[aria-label="Save"], svg[aria-label="Remove"]'
        );
        if (!hasActions) continue;
        section.setAttribute(INJECTED_ATTR, "1");
        const btn = createDropButton("archie-drop-btn--ig", () => extractInstagramUrl(article));
        section.appendChild(btn);
        break;
      }
    }

    // Reels full-screen viewer (vertical action column)
    if (location.pathname.startsWith("/reel")) {
      const likeIcons = document.querySelectorAll(
        'svg[aria-label="Like"], svg[aria-label="Unlike"]'
      );
      for (const icon of likeIcons) {
        if (icon.closest("article")) continue;
        const btnContainer = icon.closest('div[role="button"]')?.parentElement?.parentElement;
        if (!btnContainer || btnContainer.hasAttribute(INJECTED_ATTR)) continue;
        btnContainer.setAttribute(INJECTED_ATTR, "1");
        const btn = createDropButton("archie-drop-btn--ig", () => extractInstagramUrl(document));
        btnContainer.appendChild(btn);
      }
    }
  }

  function extractThreadsUrl(container) {
    const timeLink = container.querySelector('a[href*="/post/"] time')?.closest("a");
    const link = timeLink || container.querySelector('a[href*="/post/"]');
    if (link) {
      const href = link.getAttribute("href") || "";
      if (href.startsWith("/")) return `${location.origin}${href.split("?")[0]}`;
      if (/^https?:\/\//i.test(href)) return href.split("?")[0];
    }
    return location.href.split("?")[0];
  }

  function scanThreads() {
    const shareIcons = document.querySelectorAll(
      'svg[aria-label="Share"], svg[aria-label="Send"]'
    );
    for (const icon of shareIcons) {
      const shareBtn = icon.closest('div[role="button"], button');
      const bar = shareBtn?.parentElement;
      if (!bar || bar.hasAttribute(INJECTED_ATTR)) continue;
      // Ensure this is a post action bar (has a nearby post link or like icon)
      const post =
        bar.closest('[data-pressable-container="true"]') ||
        bar.closest("article") ||
        bar.parentElement?.parentElement;
      if (!post) continue;
      if (!post.querySelector('a[href*="/post/"]') && !location.pathname.includes("/post/")) {
        continue;
      }
      bar.setAttribute(INJECTED_ATTR, "1");
      const btn = createDropButton("archie-drop-btn--threads", () => extractThreadsUrl(post));
      bar.appendChild(btn);
    }
  }

  function extractYouTubeUrl(shortRenderer = null) {
    if (location.pathname.startsWith("/shorts/")) {
      const id = location.pathname.split("/")[2];
      return id ? `https://www.youtube.com/shorts/${id}` : location.href;
    }
    if (shortRenderer) {
      const link = shortRenderer.querySelector('a[href*="/shorts/"]');
      if (link && link.href) return link.href.split("?")[0];
    }
    const params = new URLSearchParams(location.search);
    const v = params.get("v");
    if (v) return `https://www.youtube.com/watch?v=${v}`;
    return location.href;
  }

  function scanYouTube() {
    // Watch page action bar
    if (location.pathname === "/watch") {
      const bar =
        document.querySelector("ytd-watch-metadata #actions #top-level-buttons-computed") ||
        document.querySelector("#actions-inner #top-level-buttons-computed");
      if (bar && !bar.hasAttribute(INJECTED_ATTR)) {
        bar.setAttribute(INJECTED_ATTR, "1");
        const btn = createDropButton("archie-drop-btn--yt", () => extractYouTubeUrl(), "Archie");
        bar.appendChild(btn);
      }
    }

    // Shorts vertical action bar
    const shortRenderers = document.querySelectorAll("ytd-reel-video-renderer");
    for (const renderer of shortRenderers) {
      const bar = renderer.querySelector("#actions");
      if (!bar || bar.hasAttribute(INJECTED_ATTR)) continue;
      bar.setAttribute(INJECTED_ATTR, "1");
      const wrap = document.createElement("div");
      wrap.className = "archie-drop-wrap--yt-short";
      const btn = createDropButton("archie-drop-btn--yt-short", () => extractYouTubeUrl(renderer));
      const lbl = document.createElement("span");
      lbl.className = "archie-drop-label--yt-short";
      lbl.textContent = "Archie";
      wrap.append(btn, lbl);
      bar.appendChild(wrap);
    }
  }

  function extract9gagUrl(article) {
    if (article) {
      const link = article.querySelector('a[href*="/gag/"]');
      if (link) {
        const href = link.getAttribute("href") || "";
        const m = href.match(/\/gag\/([A-Za-z0-9]+)/);
        if (m) return `https://9gag.com/gag/${m[1]}`;
      }
      const idAttr = article.getAttribute("id") || "";
      const idMatch = idAttr.match(/^jsid-post-([A-Za-z0-9]+)/);
      if (idMatch) return `https://9gag.com/gag/${idMatch[1]}`;
    }
    const locMatch = location.pathname.match(/\/gag\/([A-Za-z0-9]+)/);
    if (locMatch) return `https://9gag.com/gag/${locMatch[1]}`;
    return location.href.split("?")[0];
  }

  function find9gagActionBar(scope) {
    const direct =
      scope.querySelector(".post-afterbar-a .btn-vote")?.parentElement ||
      scope.querySelector(".post-afterbar-a") ||
      scope.querySelector(".post-afterbar") ||
      scope.querySelector(".post-action") ||
      scope.querySelector(".post-meta-container");
    if (direct) return direct;

    const actionEl = scope.querySelector(
      'a[href*="#comment"], button[class*="upvote"], a[class*="upvote"], [class*="comment-btn"], [class*="share-btn"], [aria-label*="Comment" i], [aria-label*="Share" i], [aria-label*="Upvote" i]'
    );
    if (actionEl) {
      let node = actionEl.parentElement;
      // Walk up one level if wrapped in a single-button container
      if (node && node.children.length === 1 && node.parentElement && node.parentElement !== scope) {
        node = node.parentElement;
      }
      if (node) return node;
    }

    return scope.querySelector("header, .post-header");
  }

  function scan9gag() {
    let injectedAny = false;
    const articles = document.querySelectorAll("article");
    for (const article of articles) {
      const bar = find9gagActionBar(article);
      if (!bar) continue;
      if (bar.hasAttribute(INJECTED_ATTR)) {
        injectedAny = true;
        continue;
      }
      bar.setAttribute(INJECTED_ATTR, "1");
      injectedAny = true;
      const btn = createDropButton(
        "archie-drop-btn--9gag",
        () => extract9gagUrl(article),
        "Archie"
      );
      bar.appendChild(btn);
    }

    // Fallback for /gag/<id> detail pages where the action bar sits outside <article>
    if (!injectedAny && /^\/gag\/[A-Za-z0-9]+/.test(location.pathname)) {
      const pageBar =
        find9gagActionBar(document.querySelector(".post-view, main, #container") || document);
      if (pageBar && !pageBar.hasAttribute(INJECTED_ATTR)) {
        pageBar.setAttribute(INJECTED_ATTR, "1");
        const btn = createDropButton(
          "archie-drop-btn--9gag",
          () => extract9gagUrl(null),
          "Archie"
        );
        pageBar.appendChild(btn);
      }
    }
  }

  function scan() {
    if (HOST === "x.com" || HOST === "twitter.com") {
      scanX();
    } else if (HOST === "tiktok.com") {
      scanTikTok();
    } else if (HOST === "instagram.com") {
      scanInstagram();
    } else if (HOST === "threads.net" || HOST === "threads.com") {
      scanThreads();
    } else if (HOST === "youtube.com") {
      scanYouTube();
    } else if (HOST === "9gag.com") {
      scan9gag();
    }
  }

  let rafScheduled = false;
  function scheduleScan() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      scan();
    });
  }

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener("yt-navigate-finish", scheduleScan);
  window.addEventListener("popstate", scheduleScan);
  scheduleScan();

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "ARCHIE_TOAST") {
      showToast(message.message || "Done", !!message.ok);
    }
  });
})();
