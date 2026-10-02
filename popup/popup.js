/**
 * Bulk Image Sender - Popup Script
 * Handles live DOM image scanning, interactive dimension sliders, image gallery rendering,
 * selection management, profile switching, and Telegram dispatching.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // ─── State ─────────────────────────────────────────────────────────────────
  let allImages = [];
  let selectedImageIds = new Set();
  let currentFilter = 'all'; // 'all' | 'pending' | 'sent'
  let searchQuery = '';
  let minWidth = 0;
  let minHeight = 0;
  let activeTab = null;
  let activeProfile = null;
  let profiles = [];
  let editingProfileId = null;

  // ─── DOM References ────────────────────────────────────────────────────────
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

  // Gallery Area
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

  // ─── Initialization ────────────────────────────────────────────────────────
  await init();

  async function init() {
    // 1. Load active tab info
    await loadActiveTabInfo();

    // 2. Load Profiles & Active Profile
    await loadProfiles();

    // 3. Load saved slider preferences
    const sliderPrefs = await ImageStorage.getSliderPrefs();
    minWidth = sliderPrefs.minWidth || 0;
    minHeight = sliderPrefs.minHeight || 0;
    widthSlider.value = minWidth;
    heightSlider.value = minHeight;
    updateSliderBadges();

    // 4. Load stored images
    allImages = await ImageStorage.getImages();

    // 5. If no images yet and on valid web tab, auto-trigger scan
    if (allImages.length === 0 && activeTab?.url && /^https?:\/\//i.test(activeTab.url)) {
      await performTabScan();
    } else {
      render();
    }

    // 6. Check if background send is active
    checkBackgroundSendStatus();
  }

  // ─── Active Tab Loading ────────────────────────────────────────────────────
  async function loadActiveTabInfo() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;
      if (tab) {
        activeTabTitle.textContent = tab.title || 'Untitled Tab';
        activeTabTitle.title = tab.title || '';
        activeTabUrl.textContent = tab.url || '';
        activeTabUrl.title = tab.url || '';
      } else {
        activeTabTitle.textContent = 'No active tab found';
        activeTabUrl.textContent = '';
      }
    } catch (err) {
      activeTabTitle.textContent = 'Active tab unavailable';
      activeTabUrl.textContent = '';
    }
  }

  // ─── Page Scan Execution ───────────────────────────────────────────────────
  async function performTabScan() {
    if (!activeTab || !activeTab.id || !/^https?:\/\//i.test(activeTab.url)) {
      showAlert('Cannot scan on this special browser page.', 'error');
      return;
    }

    scanBtnLabel.textContent = 'Scanning...';
    btnScanTab.disabled = true;

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['scripts/image-extractor.js']
      });

      if (results && results[0] && Array.isArray(results[0].result)) {
        const scanned = results[0].result;
        if (scanned.length === 0) {
          showAlert('No images found on this page.', 'info');
        } else {
          const saveResult = await ImageStorage.addBulkImages(scanned);
          allImages = await ImageStorage.getImages();
          showAlert(`Found ${scanned.length} images (${saveResult.added} new added).`, 'success');
        }
      }
    } catch (err) {
      console.warn('Script execution error:', err);
      showAlert(`Could not scan page: ${err.message || 'Permission denied'}`, 'error');
    } finally {
      scanBtnLabel.textContent = 'Scan Tab';
      btnScanTab.disabled = false;
      render();
    }
  }

  // ─── Slider & Filter Logic ─────────────────────────────────────────────────
  function updateSliderBadges() {
    widthValueBadge.textContent = minWidth > 0 ? `≥ ${minWidth} px` : 'All Widths';
    heightValueBadge.textContent = minHeight > 0 ? `≥ ${minHeight} px` : 'All Heights';
  }

  widthSlider.addEventListener('input', (e) => {
    minWidth = parseInt(e.target.value, 10) || 0;
    updateSliderBadges();
    ImageStorage.saveSliderPrefs({ minWidth, minHeight });
    render();
  });

  heightSlider.addEventListener('input', (e) => {
    minHeight = parseInt(e.target.value, 10) || 0;
    updateSliderBadges();
    ImageStorage.saveSliderPrefs({ minWidth, minHeight });
    render();
  });

  btnResetSliders.addEventListener('click', () => {
    minWidth = 0;
    minHeight = 0;
    widthSlider.value = 0;
    heightSlider.value = 0;
    updateSliderBadges();
    presetButtons.forEach(btn => btn.classList.remove('active'));
    document.querySelector('.preset-btn[data-preset="all"]')?.classList.add('active');
    ImageStorage.saveSliderPrefs({ minWidth: 0, minHeight: 0 });
    render();
  });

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
      updateSliderBadges();
      ImageStorage.saveSliderPrefs({ minWidth, minHeight });
      render();
    });
  });

  // ─── Filter & Search Helpers ───────────────────────────────────────────────
  function getFilteredImages() {
    return allImages.filter(img => {
      // 1. Status Tab filter
      if (currentFilter === 'pending' && img.status === 'sent') return false;
      if (currentFilter === 'sent' && img.status !== 'sent') return false;

      // 2. Slider dimension filter
      // If image has measured dimensions, check them
      if (img.width > 0 && img.width < minWidth) return false;
      if (img.height > 0 && img.height < minHeight) return false;
      // If user specified a non-zero filter and image is explicitly 0x0 or 1x1
      if ((minWidth > 0 || minHeight > 0) && (img.width === 1 && img.height === 1)) return false;

      // 3. Search query filter
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchAlt = (img.alt || '').toLowerCase().includes(q);
        const matchUrl = (img.url || '').toLowerCase().includes(q);
        const matchFormat = (img.format || '').toLowerCase().includes(q);
        if (!matchAlt && !matchUrl && !matchFormat) return false;
      }

      return true;
    });
  }

  // ─── Render Engine ─────────────────────────────────────────────────────────
  function render() {
    const filtered = getFilteredImages();
    const totalCount = allImages.length;
    const pendingCount = allImages.filter(img => img.status === 'pending' || img.status === 'failed').length;
    const sentCount = allImages.filter(img => img.status === 'sent').length;

    // Update Counter Badges
    unsentBadgeText.textContent = `${pendingCount} unsent image${pendingCount === 1 ? '' : 's'}`;
    countAll.textContent = totalCount;
    countPending.textContent = pendingCount;
    countSent.textContent = sentCount;
    totalCounter.textContent = `${totalCount} total images`;
    showingCountText.textContent = `${filtered.length} / ${totalCount} images`;

    // Update Select All Checkbox state
    const visibleSelectedCount = filtered.filter(img => selectedImageIds.has(img.id)).length;
    selectAllCheckbox.checked = filtered.length > 0 && visibleSelectedCount === filtered.length;
    selectAllCheckbox.indeterminate = visibleSelectedCount > 0 && visibleSelectedCount < filtered.length;

    // Update Send Button text
    const selectedCount = selectedImageIds.size;
    if (selectedCount > 0) {
      sendAllBtnText.textContent = `Send Selected to Telegram (${selectedCount})`;
      selectionBar.classList.remove('hidden');
      selectedCountText.textContent = `${selectedCount} selected`;
    } else {
      sendAllBtnText.textContent = `Send Selected to Telegram (${filtered.length})`;
      selectionBar.classList.add('hidden');
    }

    // Render Grid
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
      card.className = `image-card ${selectedImageIds.has(img.id) ? 'selected' : ''}`;
      card.dataset.id = img.id;

      const isHd = (img.width >= 1080 || img.height >= 1080);
      const dimsLabel = (img.width && img.height) ? `${img.width} × ${img.height}` : (img.format || 'IMAGE');

      card.innerHTML = `
        <div class="image-card-checkbox-wrap">
          <input type="checkbox" class="image-card-checkbox" ${selectedImageIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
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

      // Click card to toggle selection (if not clicking buttons)
      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-action-btn') || e.target.closest('.image-card-checkbox')) return;
        toggleImageSelection(img.id);
      });

      // Checkbox event
      const cb = card.querySelector('.image-card-checkbox');
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        toggleImageSelection(img.id, cb.checked);
      });

      // Preview button
      const btnPreview = card.querySelector('.btn-preview');
      btnPreview.addEventListener('click', (e) => {
        e.stopPropagation();
        openLightbox(img);
      });

      // Single Send button
      const btnSendSingle = card.querySelector('.btn-send-single');
      btnSendSingle.addEventListener('click', async (e) => {
        e.stopPropagation();
        await sendSingleImageDirectly(img);
      });

      fragment.appendChild(card);
    });

    imageGrid.appendChild(fragment);
  }

  // ─── Selection Controls ────────────────────────────────────────────────────
  function toggleImageSelection(id, explicitState) {
    if (explicitState !== undefined) {
      if (explicitState) selectedImageIds.add(id);
      else selectedImageIds.delete(id);
    } else {
      if (selectedImageIds.has(id)) selectedImageIds.delete(id);
      else selectedImageIds.add(id);
    }
    render();
  }

  selectAllCheckbox.addEventListener('change', () => {
    const filtered = getFilteredImages();
    if (selectAllCheckbox.checked) {
      filtered.forEach(img => selectedImageIds.add(img.id));
    } else {
      filtered.forEach(img => selectedImageIds.delete(img.id));
    }
    render();
  });

  btnSelectAllFiltered.addEventListener('click', () => {
    const filtered = getFilteredImages();
    filtered.forEach(img => selectedImageIds.add(img.id));
    render();
  });

  btnDeselectAll.addEventListener('click', () => {
    selectedImageIds.clear();
    render();
  });

  btnDeleteSelected.addEventListener('click', async () => {
    if (selectedImageIds.size === 0) return;
    const ids = Array.from(selectedImageIds);
    await ImageStorage.deleteImages(ids);
    selectedImageIds.clear();
    allImages = await ImageStorage.getImages();
    showAlert(`Deleted ${ids.length} image(s).`, 'info');
    render();
  });

  // ─── Tabs & Search Filters ─────────────────────────────────────────────────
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

  // ─── Sending Logic ─────────────────────────────────────────────────────────
  btnSendAllUnsent.addEventListener('click', async () => {
    const filtered = getFilteredImages();
    let targetIds = [];

    if (selectedImageIds.size > 0) {
      targetIds = Array.from(selectedImageIds);
    } else {
      targetIds = filtered.map(img => img.id);
    }

    if (targetIds.length === 0) {
      showAlert('No images to send.', 'info');
      return;
    }

    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram Bot Token & Chat ID in settings first!', 'error');
      openSettingsDrawer();
      return;
    }

    startBulkSend(targetIds, `Sending ${targetIds.length} images`);
  });

  btnSendSelected.addEventListener('click', async () => {
    if (selectedImageIds.size === 0) return;
    startBulkSend(Array.from(selectedImageIds), `Sending ${selectedImageIds.size} images`);
  });

  async function sendSingleImageDirectly(img) {
    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram settings first.', 'error');
      openSettingsDrawer();
      return;
    }

    showAlert(`Sending ${img.alt || 'image'} to Telegram...`, 'info');
    const result = await TelegramService.sendSingleImage(activeProfile.botToken, activeProfile.chatId, img, activeProfile);
    if (result.success) {
      await ImageStorage.markStatus(img.id, 'sent');
      allImages = await ImageStorage.getImages();
      showAlert('Image sent to Telegram!', 'success');
      render();
    } else {
      await ImageStorage.markStatus(img.id, 'failed', result.error);
      allImages = await ImageStorage.getImages();
      showAlert(`Send failed: ${result.error}`, 'error');
      render();
    }
  }

  function startBulkSend(targetIds, title) {
    chrome.runtime.sendMessage({
      type: 'START_BULK_SEND',
      targetIds,
      title
    }, (resp) => {
      if (resp && resp.success) {
        showProgressOverlay(title, 0, targetIds.length);
      } else {
        showAlert(resp?.error || 'Could not start sending.', 'error');
      }
    });
  }

  btnCancelSend.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'STOP_BULK_SEND' });
    btnCancelSend.textContent = 'Stopping...';
    btnCancelSend.disabled = true;
  });

  function showProgressOverlay(title, current, total) {
    progressOverlay.classList.remove('hidden');
    progressTitle.textContent = title || 'Sending to Telegram...';
    progressStep.textContent = `${current} / ${total}`;
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    progressBarFill.style.width = `${pct}%`;
    btnCancelSend.textContent = 'Stop Sending';
    btnCancelSend.disabled = false;
  }

  function hideProgressOverlay() {
    progressOverlay.classList.add('hidden');
  }

  function checkBackgroundSendStatus() {
    chrome.runtime.sendMessage({ type: 'GET_SEND_STATUS' }, (resp) => {
      if (resp && resp.status && resp.status.active) {
        showProgressOverlay(resp.status.title, resp.status.currentIdx, resp.status.total);
        progressCurrentUrl.textContent = resp.status.currentUrl || '';
      }
    });
  }

  // Runtime listener for background events
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'BULK_SEND_PROGRESS') {
      const s = message.status;
      showProgressOverlay(s.title, s.currentIdx, s.total);
      progressCurrentUrl.textContent = s.currentUrl || '';
    } else if (message.type === 'BULK_SEND_FINISHED') {
      hideProgressOverlay();
      ImageStorage.getImages().then(imgs => {
        allImages = imgs;
        render();
      });
    }
  });

  // ─── Profiles Management ───────────────────────────────────────────────────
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

  activeProfileSelect.addEventListener('change', async (e) => {
    const id = e.target.value;
    await ImageStorage.setActiveProfileId(id);
    activeProfile = profiles.find(p => p.id === id) || null;
    showAlert(`Switched profile to "${activeProfile?.name || 'Default'}"`, 'info');
  });

  function renderProfileList() {
    profileListContainer.innerHTML = '';
    profiles.forEach(p => {
      const row = document.createElement('div');
      row.className = 'profile-item-row';
      const isAct = p.id === activeProfile?.id;

      row.innerHTML = `
        <div class="profile-item-info">
          <span class="profile-item-name">${escapeHtml(p.name)} ${isAct ? '⭐ (Active)' : ''}</span>
          <span class="profile-item-detail">${p.chatId ? `Chat: ${escapeHtml(p.chatId)}` : 'No Chat ID'} • Mode: ${p.sendMode || 'individual'}</span>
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

  btnAddProfile.addEventListener('click', () => openProfileEdit(null));
  btnCancelProfileEdit.addEventListener('click', closeProfileEdit);

  btnToggleEditTokenVisibility.addEventListener('click', () => {
    editBotToken.type = editBotToken.type === 'password' ? 'text' : 'password';
  });

  btnTestProfileConnection.addEventListener('click', async () => {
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
  });

  btnSaveProfileEdit.addEventListener('click', async () => {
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
  });

  // ─── Drawers Toggle ────────────────────────────────────────────────────────
  function openSettingsDrawer() {
    settingsDrawer.classList.remove('hidden');
    manualAddDrawer.classList.add('hidden');
  }

  btnToggleSettings.addEventListener('click', () => {
    if (settingsDrawer.classList.contains('hidden')) {
      openSettingsDrawer();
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

  btnAddManualLink.addEventListener('click', async () => {
    const raw = manualInputUrls.value.trim();
    if (!raw) return;

    const lines = raw.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
    const items = lines.map(url => ({
      url,
      alt: 'Manually Added Image',
      pageTitle: activeTab?.title || 'Manual Import',
      pageUrl: activeTab?.url || ''
    }));

    const res = await ImageStorage.addBulkImages(items);
    manualInputUrls.value = '';
    manualAddDrawer.classList.add('hidden');
    allImages = await ImageStorage.getImages();
    showAlert(`Added ${res.added} images (${res.duplicates} duplicates skipped).`, 'success');
    render();
  });

  // ─── Clear Actions ─────────────────────────────────────────────────────────
  btnClearSent.addEventListener('click', async () => {
    await ImageStorage.clearSentImages();
    allImages = await ImageStorage.getImages();
    showAlert('Cleared sent images from queue.', 'info');
    render();
  });

  btnClearAll.addEventListener('click', async () => {
    if (confirm('Clear all images from queue?')) {
      await ImageStorage.clearAllImages();
      allImages = [];
      selectedImageIds.clear();
      showAlert('All images cleared.', 'info');
      render();
    }
  });

  btnScanTab.addEventListener('click', performTabScan);

  btnOpenManager.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // ─── Lightbox Modal ────────────────────────────────────────────────────────
  function openLightbox(img) {
    lightboxImg.src = img.url;
    lightboxDims.textContent = (img.width && img.height) ? `${img.width} × ${img.height} px` : (img.format || '');
    lightboxTitle.textContent = img.alt || img.url;
    lightboxModal.classList.remove('hidden');
  }

  btnCloseLightbox.addEventListener('click', () => lightboxModal.classList.add('hidden'));
  lightboxModal.querySelector('.lightbox-backdrop').addEventListener('click', () => lightboxModal.classList.add('hidden'));

  // ─── Alert Banner Helper ───────────────────────────────────────────────────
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
