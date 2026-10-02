/**
 * Bulk Image Sender - Popup Script
 * Single-tab scoped image extraction, live dimension sliders, instant filtering, and Telegram dispatch.
 */

document.addEventListener('DOMContentLoaded', () => {
  // ─── State (Scoped to current active tab session) ──────────────────────────
  let tabImages = [];
  let selectedIds = new Set();
  let currentFilter = 'all'; // 'all' | 'pending' | 'sent'
  let searchQuery = '';
  let minWidth = 0;
  let minHeight = 0;
  let activeTab = null;
  let activeProfile = null;
  let profiles = [];
  let editingProfileId = null;

  // ─── DOM Elements ──────────────────────────────────────────────────────────
  const activeTabTitle = document.getElementById('activeTabTitle');
  const activeTabUrl = document.getElementById('activeTabUrl');
  const btnScanTab = document.getElementById('btnScanTab');
  const scanBtnLabel = document.getElementById('scanBtnLabel');
  const unsentBadgeText = document.getElementById('unsentBadgeText');
  const alertBanner = document.getElementById('alertBanner');

  // Sliders & Filter Bar
  const widthSlider = document.getElementById('widthSlider');
  const heightSlider = document.getElementById('heightSlider');
  const widthValueBadge = document.getElementById('widthValueBadge');
  const heightValueBadge = document.getElementById('heightValueBadge');
  const btnResetSliders = document.getElementById('btnResetSliders');
  const presetButtons = document.querySelectorAll('.preset-btn[data-preset]');
  const showingCountText = document.getElementById('showingCountText');

  // Selection & Toolbar
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const btnSelectAllFiltered = document.getElementById('btnSelectAllFiltered');
  const btnDeselectAll = document.getElementById('btnDeselectAll');
  const activeProfileSelect = document.getElementById('activeProfileSelect');
  const btnSendAllUnsent = document.getElementById('btnSendAllUnsent');
  const sendAllBtnText = document.getElementById('sendAllBtnText');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const searchInput = document.getElementById('searchInput');

  // Floating Selection Bar
  const selectionBar = document.getElementById('selectionBar');
  const selectedCountText = document.getElementById('selectedCountText');
  const btnSendSelected = document.getElementById('btnSendSelected');
  const btnDeleteSelected = document.getElementById('btnDeleteSelected');

  // Gallery Grid Area
  const imageGrid = document.getElementById('imageGrid');
  const emptyState = document.getElementById('emptyState');
  const noMatchState = document.getElementById('noMatchState');
  const totalCounter = document.getElementById('totalCounter');
  const countAll = document.getElementById('countAll');
  const countPending = document.getElementById('countPending');
  const countSent = document.getElementById('countSent');

  // Footer Actions
  const btnClearSent = document.getElementById('btnClearSent');
  const btnClearAll = document.getElementById('btnClearAll');
  const btnOpenManager = document.getElementById('btnOpenManager');

  // Manual Add Drawer
  const btnToggleManualAdd = document.getElementById('btnToggleManualAdd');
  const manualAddDrawer = document.getElementById('manualAddDrawer');
  const btnCloseManualAdd = document.getElementById('btnCloseManualAdd');
  const manualInputUrls = document.getElementById('manualInputUrls');
  const btnAddManualLink = document.getElementById('btnAddManualLink');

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
  const lightboxDims = document.getElementById('lightboxDims');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const btnCloseLightbox = document.getElementById('btnCloseLightbox');

  // ─── Attach All Event Listeners Synchronously First ─────────────────────────
  bindEventListeners();

  // ─── Initialize Async Data ─────────────────────────────────────────────────
  startApp();

  function bindEventListeners() {
    // 1. Sliders
    widthSlider.addEventListener('input', onSliderInput);
    heightSlider.addEventListener('input', onSliderInput);

    // 2. Preset Buttons
    presetButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        presetButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const preset = btn.dataset.preset;

        if (preset === 'all') {
          minWidth = 0;
          minHeight = 0;
        } else if (preset === 'icons-excluded') {
          minWidth = 100;
          minHeight = 100;
        } else if (preset === 'medium') {
          minWidth = 400;
          minHeight = 300;
        } else if (preset === 'hd') {
          minWidth = 1080;
          minHeight = 720;
        }

        widthSlider.value = minWidth;
        heightSlider.value = minHeight;
        updateSliderLabels();
        render();
      });
    });

    btnResetSliders.addEventListener('click', () => {
      minWidth = 0;
      minHeight = 0;
      widthSlider.value = 0;
      heightSlider.value = 0;
      updateSliderLabels();
      presetButtons.forEach(b => b.classList.remove('active'));
      document.querySelector('.preset-btn[data-preset="all"]')?.classList.add('active');
      render();
    });

    // 3. Selection Actions
    selectAllCheckbox.addEventListener('change', () => {
      const filtered = getFilteredImages();
      if (selectAllCheckbox.checked) {
        filtered.forEach(img => selectedIds.add(img.id));
      } else {
        filtered.forEach(img => selectedIds.delete(img.id));
      }
      render();
    });

    btnSelectAllFiltered.addEventListener('click', () => {
      const filtered = getFilteredImages();
      filtered.forEach(img => selectedIds.add(img.id));
      render();
    });

    btnDeselectAll.addEventListener('click', () => {
      selectedIds.clear();
      render();
    });

    btnDeleteSelected.addEventListener('click', () => {
      if (selectedIds.size === 0) return;
      tabImages = tabImages.filter(img => !selectedIds.has(img.id));
      selectedIds.clear();
      render();
    });

    // 4. Filter Tabs & Search
    filterTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        filterTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        render();
      });
    });

    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      render();
    });

    // 5. Scan Tab Button
    btnScanTab.addEventListener('click', scanCurrentTab);

    // 6. Send Buttons
    btnSendAllUnsent.addEventListener('click', handleSendTrigger);
    btnSendSelected.addEventListener('click', handleSendTrigger);

    // 7. Profile Selector
    activeProfileSelect.addEventListener('change', async (e) => {
      const id = e.target.value;
      await ImageStorage.setActiveProfileId(id);
      activeProfile = profiles.find(p => p.id === id) || null;
      showAlert(`Active profile: "${activeProfile?.name || 'Default'}"`, 'info');
    });

    // 8. Drawer Controls
    btnToggleSettings.addEventListener('click', () => {
      if (settingsDrawer.classList.contains('hidden')) {
        settingsDrawer.classList.remove('hidden');
        manualAddDrawer.classList.add('hidden');
      } else {
        settingsDrawer.classList.add('hidden');
      }
    });

    btnCloseSettings.addEventListener('click', () => settingsDrawer.classList.add('hidden'));

    btnToggleManualAdd.addEventListener('click', () => {
      if (manualAddDrawer.classList.contains('hidden')) {
        manualAddDrawer.classList.remove('hidden');
        settingsDrawer.classList.add('hidden');
        manualInputUrls.focus();
      } else {
        manualAddDrawer.classList.add('hidden');
      }
    });

    btnCloseManualAdd.addEventListener('click', () => manualAddDrawer.classList.add('hidden'));

    btnAddManualLink.addEventListener('click', handleManualAddImages);

    // 9. Profile Edit & Test Actions
    btnAddProfile.addEventListener('click', () => openProfileEdit(null));
    btnCancelProfileEdit.addEventListener('click', closeProfileEdit);
    btnSaveProfileEdit.addEventListener('click', handleSaveProfile);
    btnTestProfileConnection.addEventListener('click', handleTestProfileConnection);
    btnToggleEditTokenVisibility.addEventListener('click', () => {
      editBotToken.type = editBotToken.type === 'password' ? 'text' : 'password';
    });

    // 10. Lightbox
    btnCloseLightbox.addEventListener('click', () => lightboxModal.classList.add('hidden'));
    lightboxModal.querySelector('.lightbox-backdrop').addEventListener('click', () => lightboxModal.classList.add('hidden'));

    // 11. Clear / Navigation
    btnClearSent.addEventListener('click', () => {
      tabImages = tabImages.filter(img => img.status !== 'sent');
      render();
    });

    btnClearAll.addEventListener('click', () => {
      tabImages = [];
      selectedIds.clear();
      render();
    });

    btnOpenManager.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  // ─── Slider Handlers ───────────────────────────────────────────────────────
  function onSliderInput() {
    minWidth = parseInt(widthSlider.value, 10) || 0;
    minHeight = parseInt(heightSlider.value, 10) || 0;
    updateSliderLabels();
    render();
  }

  function updateSliderLabels() {
    widthValueBadge.textContent = minWidth > 0 ? `≥ ${minWidth} px` : 'All Widths';
    heightValueBadge.textContent = minHeight > 0 ? `≥ ${minHeight} px` : 'All Heights';
  }

  // ─── Async App Init ────────────────────────────────────────────────────────
  async function startApp() {
    try {
      // 1. Get active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;

      if (activeTab) {
        activeTabTitle.textContent = activeTab.title || 'Untitled Tab';
        activeTabTitle.title = activeTab.title || '';
        activeTabUrl.textContent = activeTab.url || '';
        activeTabUrl.title = activeTab.url || '';
        const tabDomainBadge = document.getElementById('tabDomainBadge');
        if (tabDomainBadge && activeTab.url) {
          try {
            tabDomainBadge.textContent = new URL(activeTab.url).hostname.replace(/^www\./, '');
          } catch {
            tabDomainBadge.textContent = 'Active Tab';
          }
        }
      } else {
        activeTabTitle.textContent = 'No active tab';
        activeTabUrl.textContent = '';
      }

      // 2. Load Profiles
      await loadProfiles();

      // 3. Scan the active tab immediately
      if (activeTab?.id && /^https?:\/\//i.test(activeTab.url)) {
        await scanCurrentTab();
      } else {
        render();
      }
    } catch (err) {
      console.warn('Init error:', err);
      render();
    }
  }

  // ─── Tab Scanning Logic (Direct in-page execution) ──────────────────────────
  async function scanCurrentTab() {
    if (!activeTab || !activeTab.id || !/^https?:\/\//i.test(activeTab.url)) {
      showAlert('Cannot scan this browser page. Open a standard website.', 'info');
      render();
      return;
    }

    scanBtnLabel.textContent = 'Scanning...';
    btnScanTab.disabled = true;

    try {
      // Inject function directly to avoid file path dependencies
      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: () => {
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
              if (w === 1 && h === 1) return;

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

          // 1. <img> tags
          document.querySelectorAll('img').forEach(img => {
            const w = img.naturalWidth || img.clientWidth || 0;
            const h = img.naturalHeight || img.clientHeight || 0;
            const alt = img.alt || img.title || '';

            // Parent link
            const parentA = img.closest('a');
            if (parentA && parentA.href && /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i.test(parentA.href)) {
              add(parentA.href, { width: Math.max(w, 1000), height: Math.max(h, 1000), alt });
            }

            // Srcset
            const srcset = img.getAttribute('srcset');
            if (srcset) {
              const best = parseSrcset(srcset);
              if (best.length > 0) add(best[0], { width: w, height: h, alt });
            }

            // Data attributes
            const dataSrc = img.dataset.src || img.dataset.original || img.dataset.lazySrc || img.dataset.zoomSrc || img.dataset.highRes;
            if (dataSrc) add(dataSrc, { width: w, height: h, alt });

            if (img.currentSrc) add(img.currentSrc, { width: w, height: h, alt });
            else if (img.src) add(img.src, { width: w, height: h, alt });
          });

          // 2. Picture source elements
          document.querySelectorAll('picture source[srcset]').forEach(s => {
            const best = parseSrcset(s.getAttribute('srcset'));
            if (best.length > 0) add(best[0]);
          });

          // 3. Standalone image links
          document.querySelectorAll('a[href]').forEach(a => {
            const href = a.getAttribute('href');
            if (href && /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?.*)?$/i.test(href)) {
              add(href, { alt: a.textContent || a.title || 'Linked Image' });
            }
          });

          // 4. OpenGraph / Twitter meta images
          document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(m => {
            const c = m.getAttribute('content');
            if (c) add(c, { width: 1200, height: 630, alt: pageTitle });
          });

          // 5. CSS Backgrounds
          document.querySelectorAll('header, section, article, div[class*="hero"], div[class*="banner"], div[class*="thumb"], div[class*="cover"], figure').forEach(el => {
            try {
              const bg = window.getComputedStyle(el).backgroundImage;
              if (bg && bg !== 'none' && bg.includes('url(')) {
                const match = bg.match(/url\(['"]?(.*?)['"]?\)/i);
                if (match && match[1]) {
                  const rect = el.getBoundingClientRect();
                  add(match[1], { width: Math.round(rect.width) || 0, height: Math.round(rect.height) || 0, alt: 'Background Image' });
                }
              }
            } catch {}
          });

          return Array.from(map.values());
        }
      });

      if (results && results[0] && Array.isArray(results[0].result)) {
        tabImages = results[0].result;
        selectedIds.clear();
        showAlert(`Found ${tabImages.length} images on this page.`, 'success');
      } else {
        tabImages = [];
        showAlert('No images found on this page.', 'info');
      }
    } catch (err) {
      console.warn('Scan error:', err);
      showAlert(`Could not scan page: ${err.message || 'Permission denied'}`, 'error');
    } finally {
      scanBtnLabel.textContent = 'Scan Tab';
      btnScanTab.disabled = false;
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
      const sentCount = tabImages.filter(img => img.status === 'sent').length;

      // Counters
      if (unsentBadgeText) unsentBadgeText.textContent = `${totalCount} images (${pendingCount} unsent)`;
      if (countAll) countAll.textContent = totalCount;
      if (countPending) countPending.textContent = pendingCount;
      if (countSent) countSent.textContent = sentCount;
      if (totalCounter) totalCounter.textContent = `${totalCount} total images`;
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
        if (sendAllBtnText) sendAllBtnText.textContent = `Send Selected to Telegram (${selectedCount})`;
        if (selectionBar) selectionBar.classList.remove('hidden');
        if (selectedCountText) selectedCountText.textContent = `${selectedCount} selected`;
      } else {
        if (sendAllBtnText) sendAllBtnText.textContent = `Send Filtered to Telegram (${filtered.length})`;
        if (selectionBar) selectionBar.classList.add('hidden');
      }

      // Grid rendering
      if (!imageGrid) return;
      imageGrid.innerHTML = '';

    if (totalCount === 0) {
      emptyState.classList.remove('hidden');
      noMatchState.classList.add('hidden');
      imageGrid.classList.add('hidden');
      return;
    }

    if (filtered.length === 0) {
      emptyState.classList.add('hidden');
      noMatchState.classList.remove('hidden');
      imageGrid.classList.add('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    noMatchState.classList.add('hidden');
    imageGrid.classList.remove('hidden');

    const fragment = document.createDocumentFragment();

    filtered.forEach(img => {
      const card = document.createElement('div');
      card.className = `image-card ${selectedIds.has(img.id) ? 'selected' : ''}`;
      card.dataset.id = img.id;

      const isHd = (img.width >= 1080 || img.height >= 1080);
      const dimsLabel = (img.width && img.height) ? `${img.width} × ${img.height}` : (img.format || 'IMAGE');

      card.innerHTML = `
        <div class="image-card-checkbox-wrap">
          <input type="checkbox" class="image-card-checkbox" ${selectedIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
        </div>
        <span class="image-badge-dims ${isHd ? 'hd' : ''}">${dimsLabel}</span>
        <div class="image-card-thumb-wrap">
          <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || 'Image')}" class="image-card-thumb" loading="lazy">
        </div>
        <div class="image-card-actions">
          <button class="card-action-btn btn-preview" title="Zoom Preview" data-id="${img.id}">🔍 Zoom</button>
          <button class="card-action-btn btn-send-single" title="Send this image" data-id="${img.id}">✈️ Send</button>
        </div>
        <div class="image-card-footer">
          <div class="image-card-title" title="${escapeHtml(img.alt || img.url)}">${escapeHtml(img.alt || img.url)}</div>
          <div class="image-card-meta">
            <span>${escapeHtml(img.format || 'IMG')}</span>
            <span class="status-pill ${img.status || 'pending'}">${img.status || 'pending'}</span>
          </div>
        </div>
      `;

      // When thumbnail loads, if dimensions were 0, update them
      const imgEl = card.querySelector('.image-card-thumb');
      imgEl.addEventListener('load', () => {
        if ((!img.width || !img.height) && imgEl.naturalWidth && imgEl.naturalHeight) {
          img.width = imgEl.naturalWidth;
          img.height = imgEl.naturalHeight;
          const badge = card.querySelector('.image-badge-dims');
          if (badge) {
            badge.textContent = `${img.width} × ${img.height}`;
            if (img.width >= 1080 || img.height >= 1080) badge.classList.add('hd');
          }
        }
      });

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

      // Single send
      card.querySelector('.btn-send-single').addEventListener('click', async (e) => {
        e.stopPropagation();
        await sendSingle(img);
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

  // ─── Telegram Dispatch ─────────────────────────────────────────────────────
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
      settingsDrawer.classList.remove('hidden');
      return;
    }

    await executeDispatch(targetImages);
  }

  async function sendSingle(img) {
    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram profile first.', 'error');
      settingsDrawer.classList.remove('hidden');
      return;
    }

    showAlert(`Sending ${img.alt || 'image'} to Telegram...`, 'info');
    const result = await TelegramService.sendSingleImage(activeProfile.botToken, activeProfile.chatId, img, activeProfile);
    if (result.success) {
      img.status = 'sent';
      showAlert('Image sent to Telegram!', 'success');
      render();
    } else {
      img.status = 'failed';
      showAlert(`Send failed: ${result.error}`, 'error');
      render();
    }
  }

  async function executeDispatch(items) {
    progressOverlay.classList.remove('hidden');
    progressTitle.textContent = `Sending ${items.length} image(s)...`;
    let stopRequested = false;

    btnCancelSend.onclick = () => {
      stopRequested = true;
      btnCancelSend.textContent = 'Stopping...';
      btnCancelSend.disabled = true;
    };

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < items.length; i++) {
      if (stopRequested) break;
      const img = items[i];
      progressStep.textContent = `${i + 1} / ${items.length}`;
      progressBarFill.style.width = `${Math.round(((i + 1) / items.length) * 100)}%`;
      progressCurrentUrl.textContent = img.alt || img.url;

      const res = await TelegramService.sendSingleImage(activeProfile.botToken, activeProfile.chatId, img, activeProfile);
      if (res.success) {
        img.status = 'sent';
        successCount++;
      } else {
        img.status = 'failed';
        failCount++;
      }
      render();

      if (i + 1 < items.length && !stopRequested) {
        await TelegramService.sleep(activeProfile.delayMs || 600);
      }
    }

    progressOverlay.classList.add('hidden');
    btnCancelSend.disabled = false;
    btnCancelSend.textContent = 'Stop Sending';

    const msg = stopRequested
      ? `Sending paused (${successCount} sent, ${failCount} failed).`
      : `Complete: ${successCount} sent, ${failCount} failed.`;
    showAlert(msg, successCount > 0 ? 'success' : 'error');
    render();
  }

  // ─── Manual Import ─────────────────────────────────────────────────────────
  function handleManualAddImages() {
    const raw = manualInputUrls.value.trim();
    if (!raw) return;

    const lines = raw.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
    let added = 0;

    lines.forEach(url => {
      if (!tabImages.some(img => img.url === url)) {
        tabImages.unshift({
          id: 'img_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
          url: url,
          alt: 'Manually Added Image',
          width: 0,
          height: 0,
          format: 'IMG',
          pageTitle: activeTab?.title || 'Manual Add',
          pageUrl: activeTab?.url || '',
          status: 'pending'
        });
        added++;
      }
    });

    manualInputUrls.value = '';
    manualAddDrawer.classList.add('hidden');
    showAlert(`Added ${added} image(s).`, 'success');
    render();
  }

  // ─── Profiles Logic ────────────────────────────────────────────────────────
  async function loadProfiles() {
    profiles = await ImageStorage.getProfiles();
    const activeId = await ImageStorage.getActiveProfileId();
    activeProfile = profiles.find(p => p.id === activeId) || profiles[0] || null;

    activeProfileSelect.innerHTML = '';
    profiles.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name || 'Default';
      if (p.id === activeProfile?.id) opt.selected = true;
      activeProfileSelect.appendChild(opt);
    });

    renderProfileList();
  }

  function renderProfileList() {
    profileListContainer.innerHTML = '';
    profiles.forEach(p => {
      const row = document.createElement('div');
      row.className = 'profile-item-row';
      const isAct = p.id === activeProfile?.id;

      row.innerHTML = `
        <div class="profile-item-info">
          <span class="profile-item-name">${escapeHtml(p.name)} ${isAct ? '⭐ (Active)' : ''}</span>
          <span class="profile-item-detail">${p.chatId ? `Chat: ${escapeHtml(p.chatId)}` : 'No Chat ID'}</span>
        </div>
        <div class="profile-item-actions">
          <button class="btn btn-secondary btn-sm btn-edit-p" data-id="${p.id}">Edit</button>
          ${profiles.length > 1 ? `<button class="btn btn-danger btn-sm btn-del-p" data-id="${p.id}">Delete</button>` : ''}
        </div>
      `;

      row.querySelector('.btn-edit-p').addEventListener('click', () => openProfileEdit(p.id));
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

    profileEditTitle.textContent = p ? `Edit Profile (${p.name})` : 'New Profile';
    editProfileName.value = p ? p.name : 'New Profile';
    editBotToken.value = p ? p.botToken : '';
    editChatId.value = p ? p.chatId : '';
    editTopicId.value = p ? (p.topicId || '') : '';
    editSendMode.value = p ? (p.sendMode || 'individual') : 'individual';
    editDelay.value = p ? (p.delayMs || 600) : 600;
    editFormat.value = p ? (p.captionFormat || 'title_and_url') : 'title_and_url';
    editSilentNotification.checked = p ? Boolean(p.silentNotification) : false;
    editSendAsDocument.checked = p ? Boolean(p.sendAsDocument) : false;

    profileTestResult.className = 'test-result hidden';
    profileListSection.classList.add('hidden');
    profileEditForm.classList.remove('hidden');
  }

  function closeProfileEdit() {
    profileEditForm.classList.add('hidden');
    profileListSection.classList.remove('hidden');
    editingProfileId = null;
  }

  async function handleTestProfileConnection() {
    const token = editBotToken.value.trim();
    const chatId = editChatId.value.trim();
    const topicId = editTopicId.value.trim() || null;

    testProfileSpinner.classList.remove('hidden');
    btnTestProfileConnection.disabled = true;
    profileTestResult.className = 'test-result hidden';

    const result = await TelegramService.testConnection(token, chatId, topicId);
    testProfileSpinner.classList.add('hidden');
    btnTestProfileConnection.disabled = false;

    profileTestResult.classList.remove('hidden');
    if (result.success) {
      profileTestResult.className = 'test-result success';
      profileTestResult.textContent = `Connected! Bot: @${result.botUsername || result.botName}`;
    } else {
      profileTestResult.className = 'test-result error';
      profileTestResult.textContent = `Failed: ${result.error}`;
    }
  }

  async function handleSaveProfile() {
    const profileData = {
      name: editProfileName.value.trim() || 'Untitled Profile',
      botToken: editBotToken.value.trim(),
      chatId: editChatId.value.trim(),
      topicId: editTopicId.value.trim(),
      sendMode: editSendMode.value,
      delayMs: parseInt(editDelay.value, 10) || 600,
      captionFormat: editFormat.value,
      silentNotification: editSilentNotification.checked,
      sendAsDocument: editSendAsDocument.checked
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
    lightboxImg.src = img.url;
    lightboxDims.textContent = (img.width && img.height) ? `${img.width} × ${img.height} px` : (img.format || '');
    lightboxTitle.textContent = img.alt || img.url;
    lightboxModal.classList.remove('hidden');
  }

  // ─── Alert Helper ──────────────────────────────────────────────────────────
  let alertTimer = null;
  function showAlert(msg, type = 'info') {
    if (alertTimer) clearTimeout(alertTimer);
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
