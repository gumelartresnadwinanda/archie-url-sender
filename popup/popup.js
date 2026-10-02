/**
 * Bulk Image Sender - Popup Script
 * User-triggered scanning, persistent image list across tab switches,
 * and reliable background dispatch via Service Worker.
 */

document.addEventListener('DOMContentLoaded', () => {
  // ─── State ─────────────────────────────────────────────────────────────────
  let tabImages = [];
  let selectedIds = new Set();
  let currentFilter = 'all'; // 'all' | 'pending' | 'sent'
  let viewMode = 'grid'; // 'grid' (3 columns) | 'large' (1 column)
  let searchQuery = '';
  let minWidth = 0;
  let minHeight = 0;
  let activeTab = null;
  let activeProfile = null;
  let profiles = [];
  let editingProfileId = null;

  // ─── DOM Elements ──────────────────────────────────────────────────────────
  const tabDomainBadge = document.getElementById('tabDomainBadge');
  const unsentBadgeText = document.getElementById('unsentBadgeText');
  const alertBanner = document.getElementById('alertBanner');
  const btnScanTab = document.getElementById('btnScanTab');
  const scanBtnLabel = document.getElementById('scanBtnLabel');

  // Sliders
  const widthSlider = document.getElementById('widthSlider');
  const heightSlider = document.getElementById('heightSlider');
  const widthValueBadge = document.getElementById('widthValueBadge');
  const heightValueBadge = document.getElementById('heightValueBadge');
  const showingCountText = document.getElementById('showingCountText');

  // Selection & Filters
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const btnSelectAllFiltered = document.getElementById('btnSelectAllFiltered');
  const btnDeselectAll = document.getElementById('btnDeselectAll');
  const filterTabs = document.querySelectorAll('.mini-tab');
  const searchInput = document.getElementById('searchInput');
  const btnViewGrid = document.getElementById('btnViewGrid');
  const btnViewLarge = document.getElementById('btnViewLarge');

  // Floating Selection Bar
  const selectionBar = document.getElementById('selectionBar');
  const selectedCountText = document.getElementById('selectedCountText');
  const btnSendSelected = document.getElementById('btnSendSelected');
  const btnDeleteSelected = document.getElementById('btnDeleteSelected');

  // Gallery Area
  const imageGrid = document.getElementById('imageGrid');
  const emptyState = document.getElementById('emptyState');
  const noMatchState = document.getElementById('noMatchState');

  // Footer Actions
  const activeProfileSelect = document.getElementById('activeProfileSelect');
  const btnSendAllUnsent = document.getElementById('btnSendAllUnsent');
  const sendAllBtnText = document.getElementById('sendAllBtnText');
  const btnClearSent = document.getElementById('btnClearSent');
  const btnClearAll = document.getElementById('btnClearAll');

  // Settings / Profiles Drawer
  const btnToggleSettings = document.getElementById('btnToggleSettings');
  const settingsDrawer = document.getElementById('settingsDrawer');
  const btnCloseSettings = document.getElementById('btnCloseSettings');
  const profileListSection = document.getElementById('profileListSection');
  const profileListContainer = document.getElementById('profileListContainer');
  const btnAddProfile = document.getElementById('btnAddProfile');
  const profileEditForm = document.getElementById('profileEditForm');
  const profileEditTitle = document.getElementById('profileEditTitle');
  const btnCancelProfileEdit = document.getElementById('btnCancelProfileEdit');
  const editProfileName = document.getElementById('editProfileName');
  const editBotToken = document.getElementById('editBotToken');
  const btnToggleEditTokenVisibility = document.getElementById('btnToggleEditTokenVisibility');
  const editChatId = document.getElementById('editChatId');
  const editTopicId = document.getElementById('editTopicId');
  const editSendMode = document.getElementById('editSendMode');
  const editDelay = document.getElementById('editDelay');
  const editFormat = document.getElementById('editFormat');
  const editSilentNotification = document.getElementById('editSilentNotification');
  const editSendAsDocument = document.getElementById('editSendAsDocument');
  const editSendOnlyUrl = document.getElementById('editSendOnlyUrl');
  const editDisableLinkPreview = document.getElementById('editDisableLinkPreview');
  const btnTestProfileConnection = document.getElementById('btnTestProfileConnection');
  const testProfileSpinner = document.getElementById('testProfileSpinner');
  const btnSaveProfileEdit = document.getElementById('btnSaveProfileEdit');
  const profileTestResult = document.getElementById('profileTestResult');

  // Progress Overlay
  const progressOverlay = document.getElementById('progressOverlay');
  const progressTitle = document.getElementById('progressTitle');
  const progressStep = document.getElementById('progressStep');
  const progressBarFill = document.getElementById('progressBarFill');
  const progressCurrentUrl = document.getElementById('progressCurrentUrl');
  const btnCancelSend = document.getElementById('btnCancelSend');

  // Lightbox Modal
  const lightboxModal = document.getElementById('lightboxModal');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxVideo = document.getElementById('lightboxVideo');
  const lightboxDims = document.getElementById('lightboxDims');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const btnCloseLightbox = document.getElementById('btnCloseLightbox');

  // ─── Attach Event Listeners ────────────────────────────────────────────────
  bindEventListeners();

  // ─── Initialize Async Data ─────────────────────────────────────────────────
  startApp();

  function bindEventListeners() {
    // 1. Dimension Sliders
    if (widthSlider) widthSlider.addEventListener('input', onSliderInput);
    if (heightSlider) heightSlider.addEventListener('input', onSliderInput);

    // 2. Selection Actions
    if (selectAllCheckbox) {
      selectAllCheckbox.addEventListener('change', () => {
        const filtered = getFilteredImages();
        if (selectAllCheckbox.checked) {
          filtered.forEach(img => selectedIds.add(img.id));
        } else {
          filtered.forEach(img => selectedIds.delete(img.id));
        }
        render();
      });
    }

    if (btnSelectAllFiltered) {
      btnSelectAllFiltered.addEventListener('click', () => {
        const filtered = getFilteredImages();
        filtered.forEach(img => selectedIds.add(img.id));
        render();
      });
    }

    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => {
        selectedIds.clear();
        render();
      });
    }

    if (btnDeleteSelected) {
      btnDeleteSelected.addEventListener('click', async () => {
        if (selectedIds.size === 0) return;
        tabImages = tabImages.filter(img => !selectedIds.has(img.id));
        selectedIds.clear();
        await ImageStorage.saveImages(tabImages);
        render();
      });
    }

    // 3. Status Tabs & Search
    filterTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        filterTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        render();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim();
        render();
      });
    }

    // View Mode Toggle (3 Grid vs 1 Large)
    if (btnViewGrid) {
      btnViewGrid.addEventListener('click', () => {
        viewMode = 'grid';
        btnViewGrid.classList.add('active');
        if (btnViewLarge) btnViewLarge.classList.remove('active');
        if (imageGrid) imageGrid.classList.remove('view-large');
      });
    }

    if (btnViewLarge) {
      btnViewLarge.addEventListener('click', () => {
        viewMode = 'large';
        btnViewLarge.classList.add('active');
        if (btnViewGrid) btnViewGrid.classList.remove('active');
        if (imageGrid) imageGrid.classList.add('view-large');
      });
    }

    // 4. Scan Button (Manual trigger only)
    if (btnScanTab) btnScanTab.addEventListener('click', scanCurrentTab);

    // 5. Send Buttons (Background dispatch)
    if (btnSendAllUnsent) btnSendAllUnsent.addEventListener('click', handleSendTrigger);
    if (btnSendSelected) btnSendSelected.addEventListener('click', handleSendTrigger);

    // 6. Profile Selector
    if (activeProfileSelect) {
      activeProfileSelect.addEventListener('change', async (e) => {
        const id = e.target.value;
        await ImageStorage.setActiveProfileId(id);
        activeProfile = profiles.find(p => p.id === id) || null;
        showAlert(`Active profile: "${activeProfile?.name || 'Default'}"`, 'info');
      });
    }

    // 7. Settings Drawer
    if (btnToggleSettings) {
      btnToggleSettings.addEventListener('click', () => {
        if (settingsDrawer) {
          if (settingsDrawer.classList.contains('hidden')) {
            settingsDrawer.classList.remove('hidden');
          } else {
            settingsDrawer.classList.add('hidden');
          }
        }
      });
    }

    if (btnCloseSettings) {
      btnCloseSettings.addEventListener('click', () => {
        if (settingsDrawer) settingsDrawer.classList.add('hidden');
      });
    }

    // 8. Profile Edit & Test Actions
    if (btnAddProfile) btnAddProfile.addEventListener('click', () => openProfileEdit(null));
    if (btnCancelProfileEdit) btnCancelProfileEdit.addEventListener('click', closeProfileEdit);
    if (btnSaveProfileEdit) btnSaveProfileEdit.addEventListener('click', handleSaveProfile);
    if (btnTestProfileConnection) btnTestProfileConnection.addEventListener('click', handleTestProfileConnection);
    if (btnToggleEditTokenVisibility) {
      btnToggleEditTokenVisibility.addEventListener('click', () => {
        if (editBotToken) editBotToken.type = editBotToken.type === 'password' ? 'text' : 'password';
      });
    }

    // 9. Lightbox
    function closeLightboxModal() {
      if (!lightboxModal) return;
      lightboxModal.classList.add('hidden');
      if (lightboxVideo) {
        lightboxVideo.pause();
        lightboxVideo.src = '';
        lightboxVideo.classList.add('hidden');
      }
      if (lightboxImg) {
        lightboxImg.src = '';
        lightboxImg.classList.remove('hidden');
      }
    }

    if (btnCloseLightbox) btnCloseLightbox.addEventListener('click', closeLightboxModal);
    lightboxModal?.querySelector('.lightbox-backdrop')?.addEventListener('click', closeLightboxModal);

    // 10. Clear Actions
    if (btnClearSent) {
      btnClearSent.addEventListener('click', async () => {
        tabImages = tabImages.filter(img => img.status !== 'sent');
        await ImageStorage.saveImages(tabImages);
        render();
      });
    }

    if (btnClearAll) {
      btnClearAll.addEventListener('click', async () => {
        tabImages = [];
        selectedIds.clear();
        await ImageStorage.saveImages([]);
        render();
      });
    }

    // 11. Cancel Background Send Button
    if (btnCancelSend) {
      btnCancelSend.addEventListener('click', () => {
        btnCancelSend.disabled = true;
        btnCancelSend.textContent = 'Stopping...';
        chrome.runtime.sendMessage({ type: 'STOP_BULK_SEND' });
      });
    }

    // 12. Keyboard Shortcuts (Escape to close modals)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (lightboxModal && !lightboxModal.classList.contains('hidden')) {
          closeLightboxModal();
        } else if (settingsDrawer && !settingsDrawer.classList.contains('hidden')) {
          if (profileEditForm && !profileEditForm.classList.contains('hidden')) {
            closeProfileEdit();
          } else {
            settingsDrawer.classList.add('hidden');
          }
        }
      }
    });

    // 13. Background Dispatch Progress Listener
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === 'BULK_SEND_PROGRESS' && message.status) {
        updateProgressUI(message.status);
      } else if (message.type === 'BULK_SEND_FINISHED') {
        hideProgressUI();
        if (message.aborted) {
          showAlert(`Sending stopped (${message.status?.successCount || 0} sent, ${message.status?.failCount || 0} failed).`, 'info');
        } else {
          showAlert(`Complete: ${message.status?.successCount || 0} sent, ${message.status?.failCount || 0} failed.`, 'success');
        }
        ImageStorage.getImages().then(imgs => {
          tabImages = imgs;
          render();
        });
      }
    });

    // 14. Live Storage Sync
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.bis_images) {
        tabImages = changes.bis_images.newValue || [];
        render();
      }
    });
  }

  // ─── Slider Handlers ───────────────────────────────────────────────────────
  function onSliderInput() {
    minWidth = parseInt(widthSlider?.value || 0, 10) || 0;
    minHeight = parseInt(heightSlider?.value || 0, 10) || 0;
    updateSliderLabels();
    render();
  }

  function updateSliderLabels() {
    if (widthValueBadge) widthValueBadge.textContent = minWidth > 0 ? `≥ ${minWidth} px` : 'All';
    if (heightValueBadge) heightValueBadge.textContent = minHeight > 0 ? `≥ ${minHeight} px` : 'All';
  }

  // ─── Async App Init ────────────────────────────────────────────────────────
  async function startApp() {
    try {
      // 1. Get active tab info for header badge
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;

      if (activeTab?.url) {
        try {
          if (tabDomainBadge) tabDomainBadge.textContent = new URL(activeTab.url).hostname.replace(/^www\./, '');
        } catch {
          if (tabDomainBadge) tabDomainBadge.textContent = 'Active Tab';
        }
      }

      // 2. Load Profiles
      await loadProfiles();

      // 3. Load Persistent Image List (Does NOT auto-scan, preserves current list)
      tabImages = await ImageStorage.getImages();

      // 4. Check if a background dispatch is currently active
      chrome.runtime.sendMessage({ type: 'GET_SEND_STATUS' }, (resp) => {
        if (resp && resp.status && resp.status.active) {
          updateProgressUI(resp.status);
        }
      });

      render();
    } catch (err) {
      console.warn('Init error:', err);
      render();
    }
  }

  // ─── Manual Tab Scanning Logic ─────────────────────────────────────────────
  async function scanCurrentTab() {
    // Refresh current active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;

    if (!activeTab || !activeTab.id || !/^https?:\/\//i.test(activeTab.url)) {
      showAlert('Open a standard webpage to scan images.', 'info');
      return;
    }

    if (scanBtnLabel) scanBtnLabel.textContent = 'Scanning...';
    if (btnScanTab) btnScanTab.disabled = true;

    try {
      if (tabDomainBadge) {
        try {
          tabDomainBadge.textContent = new URL(activeTab.url).hostname.replace(/^www\./, '');
        } catch {
          tabDomainBadge.textContent = 'Active Tab';
        }
      }

      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: () => {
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
      });

      if (results && results[0] && Array.isArray(results[0].result)) {
        tabImages = results[0].result;
        selectedIds.clear();
        await ImageStorage.saveImages(tabImages);
        showAlert(`Found ${tabImages.length} images on this page.`, 'success');
      } else {
        tabImages = [];
        await ImageStorage.saveImages([]);
        showAlert('No images found on this page.', 'info');
      }
    } catch (err) {
      console.warn('Scan error:', err);
      showAlert(`Could not scan page: ${err.message || 'Permission denied'}`, 'error');
    } finally {
      if (scanBtnLabel) scanBtnLabel.textContent = 'Scan Tab';
      if (btnScanTab) btnScanTab.disabled = false;
      render();
    }
  }

  // ─── Filter Computation ────────────────────────────────────────────────────
  function getFilteredImages() {
    return tabImages.filter(img => {
      // 1. Status Filter
      if (currentFilter === 'pending' && img.status === 'sent') return false;
      if (currentFilter === 'sent' && img.status !== 'sent') return false;

      // 2. Dimension Sliders Filter
      if (minWidth > 0) {
        if (img.width > 0 && img.width < minWidth) return false;
      }
      if (minHeight > 0) {
        if (img.height > 0 && img.height < minHeight) return false;
      }

      // 3. Search Query
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const mAlt = (img.alt || '').toLowerCase().includes(q);
        const mUrl = (img.url || '').toLowerCase().includes(q);
        const mFmt = (img.format || '').toLowerCase().includes(q);
        if (!mAlt && !mUrl && !mFmt) return false;
      }

      return true;
    });
  }

  // ─── Render UI ─────────────────────────────────────────────────────────────
  function render() {
    try {
      const filtered = getFilteredImages();
      const totalCount = tabImages.length;
      const pendingCount = tabImages.filter(img => img.status === 'pending' || img.status === 'failed').length;

      // Counters
      if (unsentBadgeText) unsentBadgeText.textContent = `${totalCount} images (${pendingCount} unsent)`;
      if (showingCountText) showingCountText.textContent = `${filtered.length} / ${totalCount} images`;

      // Select All checkbox
      const visibleSelectedCount = filtered.filter(img => selectedIds.has(img.id)).length;
      if (selectAllCheckbox) {
        selectAllCheckbox.checked = filtered.length > 0 && visibleSelectedCount === filtered.length;
        selectAllCheckbox.indeterminate = visibleSelectedCount > 0 && visibleSelectedCount < filtered.length;
      }

      // Send Button Text
      const selectedCount = selectedIds.size;
      if (selectedCount > 0) {
        if (sendAllBtnText) sendAllBtnText.textContent = `Send Selected (${selectedCount})`;
        if (selectionBar) selectionBar.classList.remove('hidden');
        if (selectedCountText) selectedCountText.textContent = `${selectedCount} selected`;
      } else {
        if (sendAllBtnText) sendAllBtnText.textContent = `Send Filtered (${filtered.length})`;
        if (selectionBar) selectionBar.classList.add('hidden');
      }

      // Grid rendering
      if (!imageGrid) return;
      imageGrid.innerHTML = '';

      if (totalCount === 0) {
        if (emptyState) emptyState.classList.remove('hidden');
        if (noMatchState) noMatchState.classList.add('hidden');
        imageGrid.classList.add('hidden');
        return;
      }

      if (filtered.length === 0) {
        if (emptyState) emptyState.classList.add('hidden');
        if (noMatchState) noMatchState.classList.remove('hidden');
        imageGrid.classList.add('hidden');
        return;
      }

      if (emptyState) emptyState.classList.add('hidden');
      if (noMatchState) noMatchState.classList.add('hidden');
      imageGrid.classList.remove('hidden');
      if (viewMode === 'large') {
        imageGrid.classList.add('view-large');
      } else {
        imageGrid.classList.remove('view-large');
      }

      const fragment = document.createDocumentFragment();

      filtered.forEach(img => {
        const card = document.createElement('div');
        card.className = `image-card ${selectedIds.has(img.id) ? 'selected' : ''}`;
        card.dataset.id = img.id;

        const isVideo = img.type === 'video';
        const isHd = (img.width >= 1080 || img.height >= 1080);
        const dimsLabel = (img.width && img.height) ? `${img.width} × ${img.height}` : (isVideo ? (img.format || 'VIDEO') : (img.format || 'IMAGE'));

        let thumbHtml = '';
        if (isVideo) {
          if (img.poster) {
            thumbHtml = `<img src="${escapeHtml(img.poster)}" alt="${escapeHtml(img.alt || 'Video Poster')}" class="image-card-thumb" loading="lazy">`;
          } else {
            thumbHtml = `<video src="${escapeHtml(img.url)}#t=0.001" preload="metadata" muted playsinline class="image-card-thumb" style="object-fit:cover; pointer-events:none;"></video>`;
          }
        } else {
          thumbHtml = `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || 'Image')}" class="image-card-thumb" loading="lazy">`;
        }

        card.innerHTML = `
          <div class="image-card-checkbox-wrap">
            <input type="checkbox" class="image-card-checkbox" ${selectedIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
          </div>
          <span class="image-badge-dims ${isHd ? 'hd' : ''}">${isVideo ? '▶ ' : ''}${dimsLabel}</span>
          <div class="image-card-thumb-wrap">
            ${thumbHtml}
          </div>
          <div class="image-card-actions">
            <button class="card-action-btn btn-preview" title="Zoom Preview" data-id="${img.id}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              <span>Preview</span>
            </button>
            <button class="card-action-btn btn-send-single" title="Send this media" data-id="${img.id}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 3.4a1.8 1.8 0 0 0-1.9-.3L2.8 10.4c-.9.4-1 1.6-.2 2.1l4.8 2.5 1.9 5.8c.2.6.9 1 1.5.8.5-.1.8-.4 1-.8l2.6-3.2 4.9 3.6c.7.5 1.7.2 2-.6l3.5-15.6c.2-.8-.2-1.4-.7-1.6z"/></svg>
              <span>Send</span>
            </button>
          </div>
          <div class="image-card-footer">
            <div class="image-card-title" title="${escapeHtml(img.alt || img.url)}">${escapeHtml(img.alt || img.url)}</div>
            <div class="image-card-meta">
              <span>${escapeHtml(img.format || (isVideo ? 'VIDEO' : 'IMG'))}</span>
              <span class="status-pill ${img.status || 'pending'}">${img.status || 'pending'}</span>
            </div>
          </div>
        `;

        // When thumbnail or video loads, update dimensions if natural dimensions available
        const imgEl = card.querySelector('img.image-card-thumb');
        if (imgEl) {
          imgEl.addEventListener('load', () => {
            if ((!img.width || !img.height) && imgEl.naturalWidth && imgEl.naturalHeight) {
              img.width = imgEl.naturalWidth;
              img.height = imgEl.naturalHeight;
              const badge = card.querySelector('.image-badge-dims');
              if (badge) {
                badge.textContent = `${isVideo ? '▶ ' : ''}${img.width} × ${img.height}`;
                if (img.width >= 1080 || img.height >= 1080) badge.classList.add('hd');
              }
            }
          });
        }

        const vidEl = card.querySelector('video.image-card-thumb');
        if (vidEl) {
          vidEl.addEventListener('loadedmetadata', () => {
            if ((!img.width || !img.height) && vidEl.videoWidth && vidEl.videoHeight) {
              img.width = vidEl.videoWidth;
              img.height = vidEl.videoHeight;
              const badge = card.querySelector('.image-badge-dims');
              if (badge) {
                badge.textContent = `▶ ${img.width} × ${img.height}`;
                if (img.width >= 1080 || img.height >= 1080) badge.classList.add('hd');
              }
            }
          });
        }

        // Card click
        card.addEventListener('click', (e) => {
          if (e.target.closest('.card-action-btn') || e.target.closest('.image-card-checkbox')) return;
          toggleSelection(img.id);
        });

        // Checkbox
        const cb = card.querySelector('.image-card-checkbox');
        cb.addEventListener('change', (e) => {
          e.stopPropagation();
          toggleSelection(img.id, cb.checked);
        });

        // Zoom preview
        card.querySelector('.btn-preview').addEventListener('click', (e) => {
          e.stopPropagation();
          openLightbox(img);
        });

        // Single send (via background worker)
        card.querySelector('.btn-send-single').addEventListener('click', async (e) => {
          e.stopPropagation();
          await startBackgroundDispatch([img.id], `Sending ${img.alt || 'image'}`);
        });

        fragment.appendChild(card);
      });

      imageGrid.appendChild(fragment);
    } catch (err) {
      console.error('Render error:', err);
    }
  }

  function toggleSelection(id, explicit) {
    if (explicit !== undefined) {
      if (explicit) selectedIds.add(id);
      else selectedIds.delete(id);
    } else {
      if (selectedIds.has(id)) selectedIds.delete(id);
      else selectedIds.add(id);
    }
    render();
  }

  // ─── Telegram Background Dispatch ──────────────────────────────────────────
  async function handleSendTrigger() {
    const filtered = getFilteredImages();
    let targetImages = [];

    if (selectedIds.size > 0) {
      targetImages = tabImages.filter(img => selectedIds.has(img.id));
    } else {
      targetImages = filtered;
    }

    if (targetImages.length === 0) {
      showAlert('No images selected or visible to send.', 'info');
      return;
    }

    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram Bot Token & Chat ID in settings first!', 'error');
      settingsDrawer?.classList.remove('hidden');
      return;
    }

    const ids = targetImages.map(img => img.id);
    await startBackgroundDispatch(ids, `Sending ${ids.length} image(s)`);
  }

  async function startBackgroundDispatch(targetIds, title) {
    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram profile first.', 'error');
      settingsDrawer?.classList.remove('hidden');
      return;
    }

    updateProgressUI({
      title: title || `Sending ${targetIds.length} image(s)...`,
      currentIdx: 0,
      total: targetIds.length,
      currentUrl: 'Starting background dispatch...'
    });

    chrome.runtime.sendMessage({
      type: 'START_BULK_SEND',
      targetIds,
      title
    }, (resp) => {
      if (!resp || !resp.success) {
        hideProgressUI();
        showAlert(resp?.error || 'Could not start background sending.', 'error');
      }
    });
  }

  function updateProgressUI(status) {
    if (!progressOverlay) return;
    progressOverlay.classList.remove('hidden');
    if (progressTitle && status.title) progressTitle.textContent = status.title;
    if (progressStep && status.total) progressStep.textContent = `${status.currentIdx || 0} / ${status.total}`;
    if (progressBarFill && status.total) {
      const pct = Math.round(((status.currentIdx || 0) / status.total) * 100);
      progressBarFill.style.width = `${pct}%`;
    }
    if (progressCurrentUrl && status.currentUrl) progressCurrentUrl.textContent = status.currentUrl;
    if (btnCancelSend) {
      btnCancelSend.disabled = false;
      btnCancelSend.textContent = 'Stop Sending';
    }
  }

  function hideProgressUI() {
    if (progressOverlay) progressOverlay.classList.add('hidden');
  }

  // ─── Profiles Logic ────────────────────────────────────────────────────────
  async function loadProfiles() {
    profiles = await ImageStorage.getProfiles();
    const activeId = await ImageStorage.getActiveProfileId();
    activeProfile = profiles.find(p => p.id === activeId) || profiles[0] || null;

    if (activeProfileSelect) {
      activeProfileSelect.innerHTML = '';
      profiles.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name || 'Default';
        if (p.id === activeProfile?.id) opt.selected = true;
        activeProfileSelect.appendChild(opt);
      });
    }

    renderProfileList();
  }

  function renderProfileList() {
    if (!profileListContainer) return;
    profileListContainer.innerHTML = '';
    profiles.forEach(p => {
      const row = document.createElement('div');
      row.className = 'profile-item-row';
      const isAct = p.id === activeProfile?.id;

      row.innerHTML = `
        <div class="profile-item-info">
          <div class="profile-name-line">
            <span class="profile-item-name">${escapeHtml(p.name)}</span>
            ${isAct ? '<span class="active-badge">Active</span>' : ''}
          </div>
          <span class="profile-item-detail">${p.chatId ? `Chat: ${escapeHtml(p.chatId)}` : 'No Chat ID'}</span>
        </div>
        <div class="profile-item-actions">
          <button class="btn btn-secondary btn-sm btn-edit-p" data-id="${p.id}">Edit</button>
          <button class="btn btn-secondary btn-sm btn-dup-p" data-id="${p.id}" title="Duplicate profile">Duplicate</button>
          ${profiles.length > 1 ? `<button class="btn btn-danger btn-sm btn-del-p" data-id="${p.id}">Delete</button>` : ''}
        </div>
      `;

      row.querySelector('.btn-edit-p').addEventListener('click', () => openProfileEdit(p.id));
      row.querySelector('.btn-dup-p').addEventListener('click', async () => {
        const dup = await ImageStorage.duplicateProfile(p.id);
        await loadProfiles();
        showAlert(`Duplicated profile as "${dup.name}"`, 'success');
      });

      if (profiles.length > 1) {
        row.querySelector('.btn-del-p').addEventListener('click', async () => {
          if (confirm(`Delete profile "${p.name}"?`)) {
            await ImageStorage.deleteProfile(p.id);
            await loadProfiles();
          }
        });
      }

      profileListContainer.appendChild(row);
    });
  }

  function openProfileEdit(profileId) {
    editingProfileId = profileId;
    const p = profileId ? profiles.find(item => item.id === profileId) : null;

    if (profileEditTitle) profileEditTitle.textContent = p ? `Edit Profile (${p.name})` : 'New Profile';
    if (editProfileName) editProfileName.value = p ? p.name : 'New Profile';
    if (editBotToken) editBotToken.value = p ? p.botToken : '';
    if (editChatId) editChatId.value = p ? p.chatId : '';
    if (editTopicId) editTopicId.value = p ? (p.topicId || '') : '';
    if (editSendMode) editSendMode.value = p ? (p.sendMode || 'individual') : 'individual';
    if (editDelay) editDelay.value = p ? (p.delayMs || 600) : 600;
    if (editFormat) editFormat.value = p ? (p.captionFormat || 'title_and_url') : 'title_and_url';
    if (editSilentNotification) editSilentNotification.checked = p ? Boolean(p.silentNotification) : false;
    if (editSendAsDocument) editSendAsDocument.checked = p ? Boolean(p.sendAsDocument) : false;
    if (editSendOnlyUrl) editSendOnlyUrl.checked = p ? Boolean(p.sendOnlyUrl) : false;
    if (editDisableLinkPreview) editDisableLinkPreview.checked = p ? Boolean(p.disableLinkPreview) : false;

    if (profileTestResult) profileTestResult.className = 'test-result hidden';
    if (profileListSection) profileListSection.classList.add('hidden');
    if (profileEditForm) profileEditForm.classList.remove('hidden');
  }

  function closeProfileEdit() {
    if (profileEditForm) profileEditForm.classList.add('hidden');
    if (profileListSection) profileListSection.classList.remove('hidden');
    editingProfileId = null;
  }

  async function handleTestProfileConnection() {
    const token = editBotToken?.value?.trim() || '';
    const chatId = editChatId?.value?.trim() || '';
    const topicId = editTopicId?.value?.trim() || null;

    if (testProfileSpinner) testProfileSpinner.classList.remove('hidden');
    if (btnTestProfileConnection) btnTestProfileConnection.disabled = true;
    if (profileTestResult) profileTestResult.className = 'test-result hidden';

    const result = await TelegramService.testConnection(token, chatId, topicId);
    if (testProfileSpinner) testProfileSpinner.classList.add('hidden');
    if (btnTestProfileConnection) btnTestProfileConnection.disabled = false;

    if (profileTestResult) {
      profileTestResult.classList.remove('hidden');
      if (result.success) {
        profileTestResult.className = 'test-result success';
        profileTestResult.textContent = `Connected! Bot: @${result.botUsername || result.botName}`;
      } else {
        profileTestResult.className = 'test-result error';
        profileTestResult.textContent = `Failed: ${result.error}`;
      }
    }
  }

  async function handleSaveProfile() {
    const profileData = {
      name: editProfileName?.value?.trim() || 'Untitled Profile',
      botToken: editBotToken?.value?.trim() || '',
      chatId: editChatId?.value?.trim() || '',
      topicId: editTopicId?.value?.trim() || '',
      sendMode: editSendMode?.value || 'individual',
      delayMs: parseInt(editDelay?.value || 600, 10) || 600,
      captionFormat: editFormat?.value || 'title_and_url',
      silentNotification: editSilentNotification?.checked || false,
      sendAsDocument: editSendAsDocument?.checked || false,
      sendOnlyUrl: editSendOnlyUrl?.checked || false,
      disableLinkPreview: editDisableLinkPreview?.checked || false
    };

    if (editingProfileId) {
      await ImageStorage.updateProfile(editingProfileId, profileData);
    } else {
      const newP = await ImageStorage.addProfile(profileData);
      await ImageStorage.setActiveProfileId(newP.id);
    }

    await loadProfiles();
    closeProfileEdit();
    showAlert('Profile saved successfully!', 'success');
  }

  // ─── Lightbox Modal ────────────────────────────────────────────────────────
  function openLightbox(img) {
    const isVideo = img.type === 'video';

    if (isVideo) {
      if (lightboxImg) lightboxImg.classList.add('hidden');
      if (lightboxVideo) {
        lightboxVideo.classList.remove('hidden');
        lightboxVideo.src = img.url;
        lightboxVideo.play().catch(() => {});
      }
    } else {
      if (lightboxVideo) {
        lightboxVideo.pause();
        lightboxVideo.src = '';
        lightboxVideo.classList.add('hidden');
      }
      if (lightboxImg) {
        lightboxImg.classList.remove('hidden');
        lightboxImg.src = img.url;
      }
    }

    if (lightboxDims) lightboxDims.textContent = (img.width && img.height) ? `${img.width} × ${img.height} px` : (img.format || (isVideo ? 'VIDEO' : 'IMAGE'));
    if (lightboxTitle) lightboxTitle.textContent = img.alt || img.url;
    if (lightboxModal) lightboxModal.classList.remove('hidden');
  }

  // ─── Alert Helper ──────────────────────────────────────────────────────────
  let alertTimer = null;
  function showAlert(msg, type = 'info') {
    if (alertTimer) clearTimeout(alertTimer);
    if (!alertBanner) return;
    alertBanner.className = `alert-banner ${type}`;
    alertBanner.textContent = msg;
    alertBanner.classList.remove('hidden');

    alertTimer = setTimeout(() => {
      alertBanner.classList.add('hidden');
    }, 4000);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
});
