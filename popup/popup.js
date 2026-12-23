/**
 * Archie URL Sender side panel script
 * Unified 3-tab workflow (Scan | Folders | Links), visual Include/Exclude container pickers,
 * per-site rule memory, persistent folders, and background dispatch to Telegram / Archie Drop.
 */

document.addEventListener('DOMContentLoaded', () => {
  // ─── State ─────────────────────────────────────────────────────────────────
  let tabImages = [];
  let scanDraftImages = [];
  let mainTab = 'scan'; // 'scan' | 'folders' | 'links'
  let folders = [];
  let activeFolderId = ImageStorage.DEFAULT_FOLDER_ID;
  let folderFilterId = ImageStorage.DEFAULT_FOLDER_ID; // folder id or '__all__'
  let folderFormMode = null; // null | 'create' | 'rename'
  let activeHostname = '';
  let activeSiteRules = { include: null, excludes: [] };
  let pickingMode = null; // null | 'include' | 'exclude'
  let filtersOpen = false;
  let selectedIds = new Set();
  let currentFilter = 'all'; // 'all' | 'pending' | 'sent'
  let viewMode = 'grid'; // 'grid' | 'large'
  let searchQuery = '';
  let minWidth = 0;
  let minHeight = 0;
  let activeTab = null;
  let activeProfile = null;
  let profiles = [];
  let editingProfileId = null;

  // ─── DOM Elements ──────────────────────────────────────────────────────────
  const tabDomainBadge = document.getElementById('tabDomainBadge');
  const alertBanner = document.getElementById('alertBanner');
  const btnScanTab = document.getElementById('btnScanTab');
  const scanBtnLabel = document.getElementById('scanBtnLabel');
  const mainNavTabs = document.querySelectorAll('[data-main-tab]');
  const scanViewCount = document.getElementById('scanViewCount');
  const foldersViewCount = document.getElementById('foldersViewCount');
  const linksViewCount = document.getElementById('linksViewCount');

  // Scope & Pickers
  const btnPickInclude = document.getElementById('btnPickInclude');
  const pickIncludeLabel = document.getElementById('pickIncludeLabel');
  const btnPickExclude = document.getElementById('btnPickExclude');
  const pickExcludeLabel = document.getElementById('pickExcludeLabel');
  const scopeChipsBar = document.getElementById('scopeChipsBar');

  // Folders & Inline Form
  const foldersViewSelect = document.getElementById('foldersViewSelect');
  const targetFolderSelect = document.getElementById('targetFolderSelect');
  const btnNewFolderTop = document.getElementById('btnNewFolderTop');
  const btnNewFolderFooter = document.getElementById('btnNewFolderFooter');
  const btnRenameFolder = document.getElementById('btnRenameFolder');
  const btnDeleteFolder = document.getElementById('btnDeleteFolder');
  const folderInlineForm = document.getElementById('folderInlineForm');
  const folderNameInput = document.getElementById('folderNameInput');
  const btnConfirmFolderForm = document.getElementById('btnConfirmFolderForm');
  const btnCancelFolderForm = document.getElementById('btnCancelFolderForm');

  // Filters & View
  const btnToggleFiltersScan = document.getElementById('btnToggleFiltersScan');
  const btnToggleFiltersFolders = document.getElementById('btnToggleFiltersFolders');
  const filterDrawer = document.getElementById('filterDrawer');
  const statusFilterRow = document.getElementById('statusFilterRow');
  const segFilterBtns = document.querySelectorAll('.seg-btn[data-filter]');
  const searchInput = document.getElementById('searchInput');
  const linksSearchInput = document.getElementById('linksSearchInput');
  const widthSlider = document.getElementById('widthSlider');
  const heightSlider = document.getElementById('heightSlider');
  const widthValueBadge = document.getElementById('widthValueBadge');
  const heightValueBadge = document.getElementById('heightValueBadge');
  const btnViewGrid = document.getElementById('btnViewGrid');
  const btnViewLarge = document.getElementById('btnViewLarge');

  // Selection & Gallery
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const showingCountText = document.getElementById('showingCountText');
  const btnDeselectAll = document.getElementById('btnDeselectAll');
  const selectionBar = document.getElementById('selectionBar');
  const selectedCountText = document.getElementById('selectedCountText');
  const btnSaveSelectedToFolder = document.getElementById('btnSaveSelectedToFolder');
  const btnSendSelected = document.getElementById('btnSendSelected');
  const btnDeleteSelected = document.getElementById('btnDeleteSelected');
  const imageGrid = document.getElementById('imageGrid');
  const emptyState = document.getElementById('emptyState');
  const emptyStateTitle = document.getElementById('emptyStateTitle');
  const emptyStateCopy = document.getElementById('emptyStateCopy');
  const noMatchState = document.getElementById('noMatchState');

  // Footer
  const archieMetaRow = document.getElementById('archieMetaRow');
  const archieCreatorInput = document.getElementById('archieCreatorInput');
  const archieAlbumInput = document.getElementById('archieAlbumInput');
  const activeProfileSelect = document.getElementById('activeProfileSelect');
  const btnSaveToFolderMain = document.getElementById('btnSaveToFolderMain');
  const saveToFolderBtnText = document.getElementById('saveToFolderBtnText');
  const btnSendAllUnsent = document.getElementById('btnSendAllUnsent');
  const sendAllBtnText = document.getElementById('sendAllBtnText');

  // Settings / Profiles Drawer
  const btnToggleSettings = document.getElementById('btnToggleSettings');
  const settingsDrawer = document.getElementById('settingsDrawer');
  const btnCloseSettings = document.getElementById('btnCloseSettings');
  const btnClearSent = document.getElementById('btnClearSent');
  const btnClearAll = document.getElementById('btnClearAll');
  const profileListSection = document.getElementById('profileListSection');
  const profileListContainer = document.getElementById('profileListContainer');
  const btnAddProfile = document.getElementById('btnAddProfile');
  const btnImportProfiles = document.getElementById('btnImportProfiles');
  const btnExportProfiles = document.getElementById('btnExportProfiles');
  const popupImportFileInput = document.getElementById('popupImportFileInput');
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
  const editPrefix = document.getElementById('editPrefix');
  const editPostfix = document.getElementById('editPostfix');
  const editSilentNotification = document.getElementById('editSilentNotification');
  const editSendAsDocument = document.getElementById('editSendAsDocument');
  const editSendOnlyUrl = document.getElementById('editSendOnlyUrl');
  const editDisableLinkPreview = document.getElementById('editDisableLinkPreview');
  const btnTestProfileConnection = document.getElementById('btnTestProfileConnection');
  const testProfileSpinner = document.getElementById('testProfileSpinner');
  const btnSaveProfileEdit = document.getElementById('btnSaveProfileEdit');
  const profileTestResult = document.getElementById('profileTestResult');

  // Progress & Lightbox
  const progressOverlay = document.getElementById('progressOverlay');
  const progressTitle = document.getElementById('progressTitle');
  const progressStep = document.getElementById('progressStep');
  const progressBarFill = document.getElementById('progressBarFill');
  const progressCurrentUrl = document.getElementById('progressCurrentUrl');
  const btnCancelSend = document.getElementById('btnCancelSend');
  const lightboxModal = document.getElementById('lightboxModal');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxDims = document.getElementById('lightboxDims');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const btnCloseLightbox = document.getElementById('btnCloseLightbox');

  bindEventListeners();
  startApp();

  // ─── Event Listeners ───────────────────────────────────────────────────────
  function bindEventListeners() {
    // 1. Primary 3-tab Navigation
    mainNavTabs.forEach(tabBtn => {
      tabBtn.addEventListener('click', async () => {
        const next = tabBtn.dataset.mainTab;
        if (!next || next === mainTab) return;
        mainTab = next;
        selectedIds.clear();
        closeFolderInlineForm();
        if (mainTab === 'links') {
          filtersOpen = false;
        }
        if (chrome.storage?.local) {
          await chrome.storage.local.set({ unified_main_tab: mainTab });
        }
        applyTabState();
        renderFolderControls();
        render();
      });
    });

    // 2. Include & Exclude Container Pickers
    btnPickInclude?.addEventListener('click', () => {
      if (pickingMode === 'include') cancelContainerPicker();
      else startContainerPicker('include');
    });

    btnPickExclude?.addEventListener('click', () => {
      if (pickingMode === 'exclude') cancelContainerPicker();
      else startContainerPicker('exclude');
    });

    // 3. Filter Drawer Toggles
    const toggleFilters = () => {
      filtersOpen = !filtersOpen;
      updateFilterDrawerUI();
    };
    btnToggleFiltersScan?.addEventListener('click', toggleFilters);
    btnToggleFiltersFolders?.addEventListener('click', toggleFilters);

    // 4. Status Segmented Filter (shared across Folders drawer & Links toolbar)
    segFilterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter || 'all';
        segFilterBtns.forEach(b => b.classList.toggle('active', b.dataset.filter === currentFilter));
        updateFilterDrawerUI();
        render();
      });
    });

    // 5. Search Inputs
    const onSearchChange = (val) => {
      searchQuery = val.trim();
      if (searchInput && searchInput.value !== val) searchInput.value = val;
      if (linksSearchInput && linksSearchInput.value !== val) linksSearchInput.value = val;
      updateFilterDrawerUI();
      render();
    };
    searchInput?.addEventListener('input', e => onSearchChange(e.target.value));
    linksSearchInput?.addEventListener('input', e => onSearchChange(e.target.value));

    // 6. Sliders & Layout View
    widthSlider?.addEventListener('input', onSliderInput);
    heightSlider?.addEventListener('input', onSliderInput);

    btnViewGrid?.addEventListener('click', () => {
      viewMode = 'grid';
      btnViewGrid.classList.add('active');
      btnViewLarge?.classList.remove('active');
      render();
    });

    btnViewLarge?.addEventListener('click', () => {
      viewMode = 'large';
      btnViewLarge.classList.add('active');
      btnViewGrid?.classList.remove('active');
      render();
    });

    // 7. Folder Selectors & CRUD
    foldersViewSelect?.addEventListener('change', async (e) => {
      const val = e.target.value;
      folderFilterId = val;
      if (val !== '__all__') {
        activeFolderId = val;
        await ImageStorage.setActiveFolderId(activeFolderId);
      }
      selectedIds.clear();
      renderFolderControls();
      render();
    });

    targetFolderSelect?.addEventListener('change', async (e) => {
      activeFolderId = e.target.value || ImageStorage.DEFAULT_FOLDER_ID;
      folderFilterId = activeFolderId;
      await ImageStorage.setActiveFolderId(activeFolderId);
      renderFolderControls();
      render();
    });

    btnNewFolderTop?.addEventListener('click', () => openFolderInlineForm('create'));
    btnNewFolderFooter?.addEventListener('click', () => openFolderInlineForm('create'));
    btnRenameFolder?.addEventListener('click', () => {
      if (mainTab !== 'folders' || folderFilterId === '__all__') return;
      openFolderInlineForm('rename');
    });

    btnDeleteFolder?.addEventListener('click', async () => {
      if (mainTab !== 'folders' || folderFilterId === '__all__' || folderFilterId === ImageStorage.DEFAULT_FOLDER_ID) return;
      const folder = folders.find(f => f.id === folderFilterId);
      if (!folder) return;
      const count = getFolderImageCount(folder.id);
      const msg = count > 0
        ? `Delete folder "${folder.name}" and its ${count} saved image URL(s)?`
        : `Delete empty folder "${folder.name}"?`;
      if (!confirm(msg)) return;
      try {
        folders = await ImageStorage.deleteFolder(folder.id);
        activeFolderId = await ImageStorage.getActiveFolderId();
        folderFilterId = activeFolderId;
        tabImages = await ImageStorage.getImages();
        selectedIds.clear();
        renderFolderControls();
        render();
        showAlert(`Deleted folder "${folder.name}".`, 'info');
      } catch (err) {
        showAlert(err.message || 'Could not delete folder.', 'error');
      }
    });

    btnConfirmFolderForm?.addEventListener('click', handleConfirmFolderForm);
    btnCancelFolderForm?.addEventListener('click', closeFolderInlineForm);
    folderNameInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirmFolderForm();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeFolderInlineForm();
      }
    });

    // 8. Selection Controls
    selectAllCheckbox?.addEventListener('change', () => {
      const filtered = getFilteredImages();
      if (selectAllCheckbox.checked) filtered.forEach(img => selectedIds.add(img.id));
      else filtered.forEach(img => selectedIds.delete(img.id));
      render();
    });

    btnDeselectAll?.addEventListener('click', () => {
      selectedIds.clear();
      render();
    });

    btnSaveSelectedToFolder?.addEventListener('click', async () => {
      if (mainTab !== 'scan' || selectedIds.size === 0) return;
      const chosen = scanDraftImages.filter(img => selectedIds.has(img.id));
      await saveScanImagesToFolder(chosen);
    });

    btnSaveToFolderMain?.addEventListener('click', async () => {
      if (mainTab !== 'scan') return;
      const targets = selectedIds.size > 0
        ? scanDraftImages.filter(img => selectedIds.has(img.id))
        : getFilteredImages();
      if (targets.length === 0) {
        showAlert('Scan a page first to collect image URLs.', 'info');
        return;
      }
      await saveScanImagesToFolder(targets);
    });

    btnDeleteSelected?.addEventListener('click', async () => {
      if (selectedIds.size === 0) return;
      if (mainTab === 'scan') {
        scanDraftImages = scanDraftImages.filter(img => !selectedIds.has(img.id));
        selectedIds.clear();
        await ImageStorage.saveScanDraft(scanDraftImages);
      } else {
        tabImages = tabImages.filter(img => !selectedIds.has(img.id));
        selectedIds.clear();
        await ImageStorage.saveImages(tabImages);
      }
      renderFolderControls();
      render();
    });

    // 9. Scan / Send Actions
    btnScanTab?.addEventListener('click', () => scanCurrentTab());
    btnSendAllUnsent?.addEventListener('click', handleSendTrigger);
    btnSendSelected?.addEventListener('click', handleSendTrigger);

    // 10. Profile Selector & Archie Archive Optional Metadata
    activeProfileSelect?.addEventListener('change', async (e) => {
      const id = e.target.value;
      await ImageStorage.setActiveProfileId(id);
      activeProfile = profiles.find(p => p.id === id) || null;
      syncArchieMetaUI();
      showAlert(`Active destination: "${activeProfile?.name || 'Default'}"`, 'info');
    });

    const onArchieMetaInput = () => {
      const creator = archieCreatorInput?.value || '';
      const albumName = archieAlbumInput?.value || '';
      if (mainTab === 'folders' && folderFilterId && folderFilterId !== '__all__') {
        const folder = folders.find(f => f.id === folderFilterId);
        if (folder) {
          folder.creator = creator.trim();
          folder.albumName = albumName.trim();
        }
        ImageStorage.updateFolderMeta(folderFilterId, { creator, albumName }).catch(() => {});
      } else {
        ImageStorage.saveArchieMeta({ creator, albumName }).catch(() => {});
      }
    };
    archieCreatorInput?.addEventListener('input', onArchieMetaInput);
    archieAlbumInput?.addEventListener('input', onArchieMetaInput);

    // 11. Settings Drawer & Profiles
    btnToggleSettings?.addEventListener('click', () => settingsDrawer?.classList.toggle('hidden'));
    btnCloseSettings?.addEventListener('click', () => settingsDrawer?.classList.add('hidden'));
    btnAddProfile?.addEventListener('click', () => openProfileEdit(null));
    btnCancelProfileEdit?.addEventListener('click', closeProfileEdit);
    btnSaveProfileEdit?.addEventListener('click', handleSaveProfile);
    btnTestProfileConnection?.addEventListener('click', handleTestProfileConnection);
    btnToggleEditTokenVisibility?.addEventListener('click', () => {
      if (editBotToken) editBotToken.type = editBotToken.type === 'password' ? 'text' : 'password';
    });

    btnExportProfiles?.addEventListener('click', async () => {
      try {
        const config = await ImageStorage.exportConfig();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadJsonFile(`archie-profiles-${timestamp}.json`, config);
        showAlert('Profiles exported.', 'success');
      } catch (err) {
        showAlert('Export failed: ' + err.message, 'error');
      }
    });

    if (btnImportProfiles && popupImportFileInput) {
      btnImportProfiles.addEventListener('click', () => popupImportFileInput.click());
      popupImportFileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const res = await ImageStorage.importConfig(evt.target.result, { merge: true });
            await loadProfiles();
            showAlert(`Imported ${res.importedCount} new, updated ${res.updatedCount} profile(s).`, 'success');
          } catch (err) {
            showAlert('Import failed: ' + err.message, 'error');
          } finally {
            popupImportFileInput.value = '';
          }
        };
        reader.onerror = () => {
          showAlert('Failed to read config file.', 'error');
          popupImportFileInput.value = '';
        };
        reader.readAsText(file);
      });
    }

    // 12. Clear Queue
    btnClearSent?.addEventListener('click', async () => {
      tabImages = tabImages.filter(img => img.status !== 'sent');
      await ImageStorage.saveImages(tabImages);
      renderFolderControls();
      render();
    });

    btnClearAll?.addEventListener('click', async () => {
      tabImages = [];
      scanDraftImages = [];
      selectedIds.clear();
      await ImageStorage.saveImages([]);
      await ImageStorage.saveScanDraft([]);
      renderFolderControls();
      render();
    });

    // 13. Cancel Background Send
    btnCancelSend?.addEventListener('click', () => {
      btnCancelSend.disabled = true;
      btnCancelSend.textContent = 'Stopping...';
      chrome.runtime.sendMessage({ type: 'STOP_BULK_SEND' });
    });

    // 14. Lightbox & Escape
    const closeLightboxModal = () => {
      if (!lightboxModal) return;
      lightboxModal.classList.add('hidden');
      if (lightboxImg) lightboxImg.removeAttribute('src');
    };
    btnCloseLightbox?.addEventListener('click', closeLightboxModal);
    lightboxModal?.querySelector('.lightbox-backdrop')?.addEventListener('click', closeLightboxModal);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (lightboxModal && !lightboxModal.classList.contains('hidden')) {
        closeLightboxModal();
      } else if (settingsDrawer && !settingsDrawer.classList.contains('hidden')) {
        if (profileEditForm && !profileEditForm.classList.contains('hidden')) closeProfileEdit();
        else settingsDrawer.classList.add('hidden');
      }
    });

    // 15. Runtime Messages (Picker + Background Send)
    chrome.runtime?.onMessage?.addListener((message) => {
      if (message.type === 'CONTAINER_PICKED' && message.selector) {
        const pickedMode = message.mode === 'exclude' ? 'exclude' : 'include';
        setPickingMode(null);
        const host = message.hostname || activeHostname;
        const containerObj = { selector: message.selector, label: message.label || message.selector };
        const savePromise = pickedMode === 'exclude'
          ? ImageStorage.addSiteExclude(host, containerObj)
          : ImageStorage.setSiteInclude(host, containerObj);

        savePromise.then(async (updatedRules) => {
          activeHostname = host;
          activeSiteRules = updatedRules || { include: null, excludes: [] };
          mainTab = 'scan';
          applyTabState();
          renderScopeChips();
          await scanCurrentTab();
        });
      } else if (message.type === 'CONTAINER_PICK_CANCELLED') {
        setPickingMode(null);
      } else if (message.type === 'BULK_SEND_PROGRESS' && message.status) {
        updateProgressUI(message.status);
      } else if (message.type === 'BULK_SEND_FINISHED') {
        hideProgressUI();
        if (message.error && (!message.status || message.status.successCount === 0)) {
          showAlert(message.error, 'error');
        } else if (message.aborted) {
          showAlert(`Sending stopped (${message.status?.successCount || 0} sent, ${message.status?.failCount || 0} failed).`, 'info');
        } else {
          showAlert(`Sent ${message.status?.successCount || 0} URL(s)${message.status?.failCount ? `, ${message.status.failCount} failed` : ''}.`, 'success');
        }
        ImageStorage.getImages().then(imgs => {
          tabImages = imgs;
          renderFolderControls();
          render();
        });
      }
    });

    // 16. Live Storage & Tab Sync
    chrome.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes.bis_images) {
        tabImages = changes.bis_images.newValue || [];
        renderFolderControls();
        render();
      }
      if (changes.bis_folders) {
        folders = changes.bis_folders.newValue || [];
        renderFolderControls();
        render();
      }
    });

    chrome.tabs?.onActivated?.addListener(() => refreshActiveTabInfo());
    chrome.tabs?.onUpdated?.addListener((tabId, changeInfo, tab) => {
      if (tab?.active && (changeInfo.url || changeInfo.status === 'complete')) {
        refreshActiveTabInfo();
      }
    });
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────
  function getFolderImageCount(folderId) {
    return tabImages.filter(img => img.kind !== 'link' && (img.folderId || ImageStorage.DEFAULT_FOLDER_ID) === folderId).length;
  }

  function getActiveFolderName() {
    const f = folders.find(item => item.id === activeFolderId);
    return f ? f.name : 'Saved Images';
  }

  function getSelectedCategoryForSend() {
    if (mainTab !== 'folders') return '';
    if (!folderFilterId || folderFilterId === '__all__' || folderFilterId === ImageStorage.DEFAULT_FOLDER_ID) return '';
    const f = folders.find(item => item.id === folderFilterId);
    return f ? f.name : '';
  }

  function getArchieDropMeta() {
    if (!ImageStorage.isArchieDropProfile(activeProfile)) {
      return { category: '', creator: '', albumName: '' };
    }
    return {
      category: getSelectedCategoryForSend(),
      creator: (archieCreatorInput?.value || '').trim(),
      albumName: (archieAlbumInput?.value || '').trim()
    };
  }

  async function syncArchieMetaUI() {
    const isArchie = ImageStorage.isArchieDropProfile(activeProfile);
    if (archieMetaRow) {
      archieMetaRow.classList.toggle('hidden', !isArchie);
    }
    if (!isArchie) return;

    if (mainTab === 'folders' && folderFilterId && folderFilterId !== '__all__') {
      const folder = folders.find(f => f.id === folderFilterId);
      if (archieCreatorInput) archieCreatorInput.value = folder?.creator || '';
      if (archieAlbumInput) archieAlbumInput.value = folder?.albumName || '';
    } else {
      const saved = await ImageStorage.getArchieMeta();
      if (archieCreatorInput) archieCreatorInput.value = saved.creator || '';
      if (archieAlbumInput) archieAlbumInput.value = saved.albumName || '';
    }
  }

  async function refreshActiveTabInfo() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;
      let nextHost = '';
      if (activeTab?.url) {
        try {
          nextHost = new URL(activeTab.url).hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          nextHost = '';
        }
      }
      activeHostname = nextHost;
      if (tabDomainBadge) tabDomainBadge.textContent = nextHost || 'Active Tab';
      activeSiteRules = nextHost ? await ImageStorage.getSiteRules(nextHost) : { include: null, excludes: [] };
      renderScopeChips();
    } catch {}
  }

  // ─── Include / Exclude Visual Picker ───────────────────────────────────────
  function setPickingMode(mode) {
    pickingMode = mode;
    if (btnPickInclude) btnPickInclude.classList.toggle('active', mode === 'include' || Boolean(activeSiteRules.include));
    if (pickIncludeLabel) pickIncludeLabel.textContent = mode === 'include' ? 'Cancel' : 'Area';

    const exCount = activeSiteRules.excludes.length;
    if (btnPickExclude) btnPickExclude.classList.toggle('active', mode === 'exclude' || exCount > 0);
    if (pickExcludeLabel) {
      if (mode === 'exclude') pickExcludeLabel.textContent = 'Cancel';
      else pickExcludeLabel.textContent = exCount > 0 ? `Exclude (${exCount})` : 'Exclude';
    }
  }

  async function startContainerPicker(mode) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
    if (!activeTab || !activeTab.id || !/^https?:\/\//i.test(activeTab.url)) {
      showAlert('Open a webpage first to pick an area.', 'info');
      return;
    }

    try {
      setPickingMode(mode);
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: (m) => { window.__archiePickerMode = m; },
        args: [mode]
      });
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['scripts/container-picker.js']
      });
      showAlert(
        mode === 'exclude'
          ? 'Click any area on the page to exclude it from scans. ↑/↓ to adjust, Esc to cancel.'
          : 'Click a gallery container on the page to scan only that area. ↑/↓ to adjust, Esc to cancel.',
        'info'
      );
    } catch (err) {
      setPickingMode(null);
      showAlert(`Could not start picker: ${err.message || 'Restricted page'}`, 'error');
    }
  }

  async function cancelContainerPicker() {
    setPickingMode(null);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            if (typeof window.__archieContainerPickerCleanup === 'function') {
              window.__archieContainerPickerCleanup(true);
            }
          }
        });
      }
    } catch {}
  }

  function renderScopeChips() {
    setPickingMode(pickingMode);
    if (!scopeChipsBar) return;

    const hasInclude = Boolean(activeSiteRules.include && activeSiteRules.include.selector);
    const excludes = activeSiteRules.excludes || [];

    if (!hasInclude && excludes.length === 0) {
      scopeChipsBar.innerHTML = '';
      scopeChipsBar.classList.add('hidden');
      return;
    }

    scopeChipsBar.innerHTML = '';
    scopeChipsBar.classList.remove('hidden');

    if (hasInclude) {
      const chip = document.createElement('span');
      chip.className = 'scope-chip';
      chip.innerHTML = `
        <span>Only:</span>
        <span class="scope-chip-code" title="${escapeHtml(activeSiteRules.include.selector)}">${escapeHtml(activeSiteRules.include.label)}</span>
        <button type="button" class="scope-chip-remove" title="Clear included area" aria-label="Clear included area">&times;</button>
      `;
      chip.querySelector('.scope-chip-remove').addEventListener('click', async () => {
        activeSiteRules = await ImageStorage.clearSiteInclude(activeHostname);
        renderScopeChips();
        if (scanDraftImages.length > 0) await scanCurrentTab();
        else showAlert('Cleared included area.', 'info');
      });
      scopeChipsBar.appendChild(chip);
    }

    excludes.forEach(ex => {
      const chip = document.createElement('span');
      chip.className = 'scope-chip exclude';
      chip.innerHTML = `
        <span>Skip:</span>
        <span class="scope-chip-code" title="${escapeHtml(ex.selector)}">${escapeHtml(ex.label)}</span>
        <button type="button" class="scope-chip-remove" title="Remove exclusion" aria-label="Remove exclusion">&times;</button>
      `;
      chip.querySelector('.scope-chip-remove').addEventListener('click', async () => {
        activeSiteRules = await ImageStorage.removeSiteExclude(activeHostname, ex.selector);
        renderScopeChips();
        if (scanDraftImages.length > 0) await scanCurrentTab();
        else showAlert(`Removed exclusion ${ex.label}.`, 'info');
      });
      scopeChipsBar.appendChild(chip);
    });
  }

  // ─── Folder Controls ───────────────────────────────────────────────────────
  function renderFolderControls() {
    const totalSavedImages = tabImages.filter(img => img.kind !== 'link').length;

    if (targetFolderSelect) {
      targetFolderSelect.innerHTML = '';
      folders.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = `${f.name} (${getFolderImageCount(f.id)})`;
        if (f.id === activeFolderId) opt.selected = true;
        targetFolderSelect.appendChild(opt);
      });
    }

    if (foldersViewSelect) {
      foldersViewSelect.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = '__all__';
      allOpt.textContent = `All folders (${totalSavedImages})`;
      if (folderFilterId === '__all__') allOpt.selected = true;
      foldersViewSelect.appendChild(allOpt);

      folders.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = `${f.name} (${getFolderImageCount(f.id)})`;
        if (f.id === folderFilterId) opt.selected = true;
        foldersViewSelect.appendChild(opt);
      });
    }

    const canRename = mainTab === 'folders' && folderFilterId !== '__all__';
    const canDelete = canRename && folderFilterId !== ImageStorage.DEFAULT_FOLDER_ID;
    btnRenameFolder?.classList.toggle('hidden', !canRename);
    btnDeleteFolder?.classList.toggle('hidden', !canDelete);
    syncArchieMetaUI();
  }

  function openFolderInlineForm(mode) {
    folderFormMode = mode;
    if (!folderInlineForm || !folderNameInput) return;
    if (mode === 'rename') {
      const current = folders.find(f => f.id === folderFilterId);
      folderNameInput.value = current ? current.name : '';
      folderNameInput.placeholder = 'Rename folder...';
    } else {
      folderNameInput.value = '';
      folderNameInput.placeholder = activeHostname ? `e.g. ${activeHostname}` : 'Folder name...';
    }
    folderInlineForm.classList.remove('hidden');
    folderNameInput.focus();
    folderNameInput.select();
  }

  function closeFolderInlineForm() {
    folderFormMode = null;
    folderInlineForm?.classList.add('hidden');
    if (folderNameInput) folderNameInput.value = '';
  }

  async function handleConfirmFolderForm() {
    const name = (folderNameInput?.value || '').trim();
    if (!name) {
      showAlert('Enter a folder name.', 'error');
      return;
    }

    try {
      if (folderFormMode === 'rename' && folderFilterId && folderFilterId !== '__all__') {
        await ImageStorage.renameFolder(folderFilterId, name);
        folders = await ImageStorage.getFolders();
        showAlert(`Renamed folder to "${name}".`, 'success');
      } else {
        const res = await ImageStorage.createFolder(name);
        folders = await ImageStorage.getFolders();
        activeFolderId = res.folder.id;
        folderFilterId = res.folder.id;
        showAlert(res.existed ? `Switched to "${res.folder.name}".` : `Created folder "${res.folder.name}".`, 'success');
      }
      closeFolderInlineForm();
      renderFolderControls();
      render();
    } catch (err) {
      showAlert(err.message || 'Folder action failed.', 'error');
    }
  }

  async function saveScanImagesToFolder(items) {
    if (!items || items.length === 0) return;
    const targetId = activeFolderId || ImageStorage.DEFAULT_FOLDER_ID;
    const folderName = getActiveFolderName();
    const res = await ImageStorage.addBulkImages(items, { folderId: targetId });
    tabImages = await ImageStorage.getImages();
    selectedIds.clear();
    renderFolderControls();
    render();

    if (res.added > 0 && res.duplicates > 0) {
      showAlert(`Saved ${res.added} to "${folderName}" (${res.duplicates} already saved).`, 'success');
    } else if (res.added > 0) {
      showAlert(`Saved ${res.added} image(s) to "${folderName}".`, 'success');
    } else {
      showAlert(`All ${res.duplicates} image(s) are already in "${folderName}".`, 'info');
    }
  }

  // ─── Filters & Tab State ───────────────────────────────────────────────────
  function onSliderInput() {
    minWidth = parseInt(widthSlider?.value || 0, 10) || 0;
    minHeight = parseInt(heightSlider?.value || 0, 10) || 0;
    updateSliderLabels();
    updateFilterDrawerUI();
    ImageStorage.saveSliderPrefs({ minWidth, minHeight }).catch(() => {});
    render();
  }

  function updateSliderLabels() {
    if (widthValueBadge) widthValueBadge.textContent = minWidth > 0 ? `≥ ${minWidth}px` : 'All';
    if (heightValueBadge) heightValueBadge.textContent = minHeight > 0 ? `≥ ${minHeight}px` : 'All';
  }

  function updateFilterDrawerUI() {
    const showDrawer = filtersOpen && mainTab !== 'links';
    filterDrawer?.classList.toggle('hidden', !showDrawer);
    statusFilterRow?.classList.toggle('hidden', mainTab !== 'folders');

    const hasActiveFilter = Boolean(searchQuery) || minWidth > 0 || minHeight > 0 || (mainTab === 'folders' && currentFilter !== 'all');
    [btnToggleFiltersScan, btnToggleFiltersFolders].forEach(btn => {
      if (!btn) return;
      btn.setAttribute('aria-expanded', String(showDrawer));
      btn.classList.toggle('active', showDrawer || hasActiveFilter);
      const labelSpan = btn.querySelector('span');
      if (labelSpan) labelSpan.textContent = hasActiveFilter ? 'Filter •' : 'Filter';
    });
  }

  function applyTabState() {
    document.body.dataset.tab = mainTab;

    mainNavTabs.forEach(btn => {
      const isAct = btn.dataset.mainTab === mainTab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    if (scanBtnLabel) scanBtnLabel.textContent = mainTab === 'links' ? 'Add link' : 'Scan';
    if (btnScanTab) {
      btnScanTab.title = mainTab === 'links'
        ? 'Queue the active page URL'
        : 'Scan image URLs from this page';
    }

    if (emptyStateTitle && emptyStateCopy) {
      if (mainTab === 'links') {
        emptyStateTitle.textContent = 'No page links yet';
        emptyStateCopy.innerHTML = 'Click <strong>Add link</strong> to queue the current page URL.';
      } else if (mainTab === 'folders') {
        emptyStateTitle.textContent = 'Folder is empty';
        emptyStateCopy.innerHTML = 'Scan pages in <strong>Scan</strong> and save selected images here.';
      } else {
        emptyStateTitle.textContent = 'Ready to scan';
        emptyStateCopy.innerHTML = 'Click <strong>Area</strong> to target a gallery, <strong>Exclude</strong> to skip ads, or <strong>Scan</strong>.';
      }
    }

    updateFilterDrawerUI();
    renderScopeChips();
    syncArchieMetaUI();
  }

  // ─── Async App Init ────────────────────────────────────────────────────────
  async function startApp() {
    try {
      const [savedTab, sliderPrefs, loadedFolders, loadedActiveFolderId, loadedDraft] = await Promise.all([
        chrome.storage.local.get(['unified_main_tab', 'unified_capture_mode']),
        ImageStorage.getSliderPrefs(),
        ImageStorage.getFolders(),
        ImageStorage.getActiveFolderId(),
        ImageStorage.getScanDraft()
      ]);

      if (savedTab.unified_main_tab === 'folders' || savedTab.unified_main_tab === 'links' || savedTab.unified_main_tab === 'scan') {
        mainTab = savedTab.unified_main_tab;
      } else if (savedTab.unified_capture_mode === 'link') {
        mainTab = 'links';
      } else {
        mainTab = 'scan';
      }

      minWidth = parseInt(sliderPrefs?.minWidth || 0, 10) || 0;
      minHeight = parseInt(sliderPrefs?.minHeight || 0, 10) || 0;
      if (widthSlider) widthSlider.value = String(minWidth);
      if (heightSlider) heightSlider.value = String(minHeight);
      updateSliderLabels();

      folders = loadedFolders;
      activeFolderId = loadedActiveFolderId;
      folderFilterId = loadedActiveFolderId;
      scanDraftImages = loadedDraft;

      await refreshActiveTabInfo();
      await loadProfiles();
      tabImages = await ImageStorage.getImages();

      applyTabState();
      renderFolderControls();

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
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;

    if (!activeTab || !activeTab.id || !/^https?:\/\//i.test(activeTab.url)) {
      showAlert('Open a standard webpage to capture URLs.', 'info');
      return;
    }

    if (mainTab === 'links') {
      const result = await ImageStorage.addImage({
        kind: 'link',
        url: activeTab.url,
        alt: activeTab.title || activeTab.url,
        pageTitle: activeTab.title || '',
        pageUrl: activeTab.url,
        format: 'LINK'
      });
      tabImages = await ImageStorage.getImages();
      showAlert(result.isDuplicate ? 'This page link is already queued.' : 'Page link added.', result.isDuplicate ? 'info' : 'success');
      render();
      return;
    }

    if (scanBtnLabel) scanBtnLabel.textContent = 'Scanning...';
    if (btnScanTab) btnScanTab.disabled = true;

    try {
      let host = '';
      try {
        host = new URL(activeTab.url).hostname.replace(/^www\./, '').toLowerCase();
      } catch {}
      activeHostname = host;
      if (tabDomainBadge) tabDomainBadge.textContent = host || 'Active Tab';

      activeSiteRules = host ? await ImageStorage.getSiteRules(host) : { include: null, excludes: [] };
      const includeSelector = activeSiteRules.include?.selector || '';
      const excludeSelectors = (activeSiteRules.excludes || []).map(item => item.selector);

      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['scripts/image-extractor.js']
      });

      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: (sel, exList) => (typeof globalThis.extractPageImages === 'function'
          ? globalThis.extractPageImages(sel, exList)
          : { images: [], matchedContainer: false, excludedCount: 0 }),
        args: [includeSelector || null, excludeSelectors]
      });

      const payload = results && results[0] ? results[0].result : null;
      const scanned = Array.isArray(payload) ? payload : (Array.isArray(payload?.images) ? payload.images : []);
      const matchedContainer = Boolean(payload?.matchedContainer);

      scanDraftImages = scanned;
      mainTab = 'scan';
      selectedIds.clear();
      await ImageStorage.saveScanDraft(scanDraftImages);
      applyTabState();
      renderFolderControls();

      const exSuffix = excludeSelectors.length > 0 ? ` (${excludeSelectors.length} excluded)` : '';
      if (scanned.length === 0) {
        showAlert(includeSelector ? 'No images found in the selected area.' : 'No images found on this page.', 'info');
      } else if (includeSelector && matchedContainer) {
        showAlert(`Found ${scanned.length} image(s) in ${activeSiteRules.include.label}${exSuffix}.`, 'success');
      } else if (includeSelector && !matchedContainer) {
        showAlert(`Saved area not found here — scanned full page (${scanned.length})${exSuffix}.`, 'info');
      } else {
        showAlert(`Found ${scanned.length} image(s)${exSuffix}.`, 'success');
      }
    } catch (err) {
      console.warn('Scan error:', err);
      showAlert(`Could not scan page: ${err.message || 'Permission denied'}`, 'error');
    } finally {
      if (scanBtnLabel) scanBtnLabel.textContent = mainTab === 'links' ? 'Add link' : 'Scan';
      if (btnScanTab) btnScanTab.disabled = false;
      render();
    }
  }

  // ─── Filter Computation ────────────────────────────────────────────────────
  function getBaseItemsForCurrentView() {
    if (mainTab === 'links') {
      return tabImages.filter(img => img.kind === 'link');
    }
    if (mainTab === 'scan') {
      return scanDraftImages;
    }
    return tabImages.filter(img => {
      if (img.kind === 'link') return false;
      if (folderFilterId === '__all__') return true;
      return (img.folderId || ImageStorage.DEFAULT_FOLDER_ID) === folderFilterId;
    });
  }

  function getFilteredImages() {
    const base = getBaseItemsForCurrentView();
    return base.filter(img => {
      if (mainTab !== 'scan') {
        if (currentFilter === 'pending' && img.status === 'sent') return false;
        if (currentFilter === 'sent' && img.status !== 'sent') return false;
      }

      if (mainTab !== 'links') {
        if (minWidth > 0 && img.width > 0 && img.width < minWidth) return false;
        if (minHeight > 0 && img.height > 0 && img.height < minHeight) return false;
      }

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
      const baseItems = getBaseItemsForCurrentView();
      const filtered = getFilteredImages();
      const totalCount = baseItems.length;
      const savedImagesTotal = tabImages.filter(img => img.kind !== 'link').length;
      const savedLinksTotal = tabImages.filter(img => img.kind === 'link').length;

      if (scanViewCount) scanViewCount.textContent = String(scanDraftImages.length);
      if (foldersViewCount) foldersViewCount.textContent = String(savedImagesTotal);
      if (linksViewCount) linksViewCount.textContent = String(savedLinksTotal);

      if (showingCountText) {
        showingCountText.textContent = filtered.length === totalCount
          ? `${totalCount} URL${totalCount === 1 ? '' : 's'}`
          : `${filtered.length} of ${totalCount}`;
      }

      const visibleSelectedCount = filtered.filter(img => selectedIds.has(img.id)).length;
      if (selectAllCheckbox) {
        selectAllCheckbox.checked = filtered.length > 0 && visibleSelectedCount === filtered.length;
        selectAllCheckbox.indeterminate = visibleSelectedCount > 0 && visibleSelectedCount < filtered.length;
      }

      const selectedCount = selectedIds.size;
      btnDeselectAll?.classList.toggle('hidden', selectedCount === 0);

      const inScan = mainTab === 'scan';
      btnSaveSelectedToFolder?.classList.toggle('hidden', !inScan);

      if (selectedCount > 0) {
        selectionBar?.classList.remove('hidden');
        if (selectedCountText) selectedCountText.textContent = `${selectedCount} selected`;
        if (inScan) {
          if (saveToFolderBtnText) saveToFolderBtnText.textContent = `Save selected (${selectedCount})`;
          if (btnSendSelected) btnSendSelected.textContent = 'Send now';
        } else {
          if (sendAllBtnText) sendAllBtnText.textContent = `Send selected (${selectedCount})`;
          if (btnSendSelected) btnSendSelected.textContent = 'Send selected';
        }
      } else {
        selectionBar?.classList.add('hidden');
        if (inScan) {
          if (saveToFolderBtnText) saveToFolderBtnText.textContent = `Save to folder (${filtered.length})`;
        } else {
          if (sendAllBtnText) sendAllBtnText.textContent = `Send URLs (${filtered.length})`;
        }
      }

      if (!imageGrid) return;
      imageGrid.innerHTML = '';

      if (totalCount === 0) {
        emptyState?.classList.remove('hidden');
        noMatchState?.classList.add('hidden');
        imageGrid.classList.add('hidden');
        return;
      }

      if (filtered.length === 0) {
        emptyState?.classList.add('hidden');
        noMatchState?.classList.remove('hidden');
        imageGrid.classList.add('hidden');
        return;
      }

      emptyState?.classList.add('hidden');
      noMatchState?.classList.add('hidden');
      imageGrid.classList.remove('hidden');
      imageGrid.classList.toggle('link-list', mainTab === 'links');
      imageGrid.classList.toggle('view-large', mainTab !== 'links' && viewMode === 'large');

      const savedUrlSet = inScan
        ? new Set(
            tabImages
              .filter(item => item.kind !== 'link' && (item.folderId || ImageStorage.DEFAULT_FOLDER_ID) === activeFolderId)
              .map(item => (item.url || '').toLowerCase())
          )
        : null;

      const fragment = document.createDocumentFragment();

      filtered.forEach(img => {
        const card = document.createElement('div');
        const isLink = img.kind === 'link';
        card.className = isLink
          ? `link-list-item ${selectedIds.has(img.id) ? 'selected' : ''}`
          : `image-card kind-image ${selectedIds.has(img.id) ? 'selected' : ''}`;
        card.dataset.id = img.id;

        const dimsLabel = isLink ? 'LINK' : ((img.width && img.height) ? `${img.width}×${img.height}` : (img.format || 'IMG'));
        const isAlreadySaved = Boolean(inScan && savedUrlSet && savedUrlSet.has((img.url || '').toLowerCase()));

        if (isLink) {
          let linkHost = 'Page link';
          try { linkHost = new URL(img.url).hostname.replace(/^www\./, ''); } catch {}
          card.innerHTML = `
            <input type="checkbox" class="image-card-checkbox" ${selectedIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
            <div class="link-list-copy">
              <strong title="${escapeHtml(img.alt || img.url)}">${escapeHtml(img.alt || linkHost)}</strong>
              <span title="${escapeHtml(img.url)}">${escapeHtml(img.url)}</span>
            </div>
            <span class="status-pill ${img.status || 'pending'}">${img.status || 'pending'}</span>
            <button type="button" class="card-action-btn btn-send-single" title="Send this page URL" data-id="${img.id}">Send</button>
          `;
        } else {
          const pillClass = isAlreadySaved ? 'saved' : (img.status || 'pending');
          const pillText = isAlreadySaved ? 'saved' : (img.status || 'pending');
          const saveBtnHtml = inScan
            ? `<button type="button" class="card-action-btn btn-save-single" title="Save to folder" data-id="${img.id}">${isAlreadySaved ? 'Saved' : '+ Save'}</button>`
            : '';

          card.innerHTML = `
            <div class="image-card-checkbox-wrap">
              <input type="checkbox" class="image-card-checkbox" ${selectedIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
            </div>
            <span class="image-badge-dims">${dimsLabel}</span>
            <div class="image-card-thumb-wrap">
              <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || 'Image')}" class="image-card-thumb" loading="lazy">
            </div>
            <div class="image-card-actions">
              <button type="button" class="card-action-btn btn-preview" title="Zoom" data-id="${img.id}">Zoom</button>
              ${saveBtnHtml}
              <button type="button" class="card-action-btn btn-send-single" title="Send" data-id="${img.id}">Send</button>
            </div>
            <div class="image-card-footer">
              <div class="image-card-title" title="${escapeHtml(img.alt || img.url)}">${escapeHtml(img.alt || img.url)}</div>
              <div class="image-card-meta">
                <span>${escapeHtml(img.format || 'IMG')}</span>
                <span class="status-pill ${pillClass}">${pillText}</span>
              </div>
            </div>
          `;
        }

        const imgEl = card.querySelector('img.image-card-thumb');
        if (imgEl) {
          imgEl.addEventListener('load', () => {
            if ((!img.width || !img.height) && imgEl.naturalWidth && imgEl.naturalHeight) {
              img.width = imgEl.naturalWidth;
              img.height = imgEl.naturalHeight;
              const badge = card.querySelector('.image-badge-dims');
              if (badge) badge.textContent = `${img.width}×${img.height}`;
            }
          });
        }

        card.addEventListener('click', (e) => {
          if (e.target.closest('.card-action-btn') || e.target.closest('.image-card-checkbox')) return;
          toggleSelection(img.id);
        });

        const cb = card.querySelector('.image-card-checkbox');
        cb.addEventListener('change', (e) => {
          e.stopPropagation();
          toggleSelection(img.id, cb.checked);
        });

        card.querySelector('.btn-preview')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openLightbox(img);
        });

        card.querySelector('.btn-save-single')?.addEventListener('click', async (e) => {
          e.stopPropagation();
          await saveScanImagesToFolder([img]);
        });

        card.querySelector('.btn-send-single')?.addEventListener('click', async (e) => {
          e.stopPropagation();
          const fallback = [{ id: img.id, url: img.url, alt: img.alt || '' }];
          await startBackgroundDispatch([img.id], `Sending ${img.alt || 'URL'}`, fallback, getArchieDropMeta());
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

  // ─── Background Dispatch ───────────────────────────────────────────────────
  async function handleSendTrigger() {
    const filtered = getFilteredImages();
    const baseItems = getBaseItemsForCurrentView();
    const targetImages = selectedIds.size > 0
      ? baseItems.filter(img => selectedIds.has(img.id))
      : filtered;

    if (targetImages.length === 0) {
      showAlert('No URLs selected or visible to send.', 'info');
      return;
    }

    const ids = targetImages.map(img => img.id);
    const items = targetImages.map(img => ({ id: img.id, url: img.url, alt: img.alt || '' }));
    await startBackgroundDispatch(ids, `Sending ${ids.length} URL(s)`, items, getArchieDropMeta());
  }

  async function startBackgroundDispatch(targetIds, title, fallbackItems = [], dropMeta = {}) {
    if (ImageStorage.isArchieDropProfile(activeProfile)) {
      const status = await ArchieDropService.getStatus();
      if (!status.installed || !status.authenticated) {
        showAlert(status.error || ArchieDropService.NOT_RUNNING_MSG, 'error');
        return;
      }
    } else if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram profile first, or select Archie Drop (Local Box).', 'error');
      settingsDrawer?.classList.remove('hidden');
      return;
    }

    updateProgressUI({
      title: title || `Sending ${targetIds.length} URL(s)...`,
      currentIdx: 0,
      total: targetIds.length,
      currentUrl: 'Starting background dispatch...'
    });

    const isArchie = ImageStorage.isArchieDropProfile(activeProfile);
    chrome.runtime.sendMessage({
      type: 'START_BULK_SEND',
      targetIds,
      items: fallbackItems,
      title,
      category: isArchie ? (dropMeta?.category || '') : '',
      creator: isArchie ? (dropMeta?.creator || '') : '',
      albumName: isArchie ? (dropMeta?.albumName || '') : ''
    }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.success) {
        hideProgressUI();
        showAlert(chrome.runtime.lastError?.message || resp?.error || 'Could not start background sending.', 'error');
      }
    });
  }

  function updateProgressUI(status) {
    if (!progressOverlay) return;
    progressOverlay.classList.remove('hidden');
    if (progressTitle && status.title) progressTitle.textContent = status.title;
    if (progressStep && status.total) progressStep.textContent = `${status.currentIdx || 0} / ${status.total}`;
    if (progressBarFill && status.total) {
      const ratio = Math.max(0, Math.min(1, (status.currentIdx || 0) / status.total));
      progressBarFill.style.transform = `scaleX(${ratio})`;
    }
    if (progressCurrentUrl && status.currentUrl) progressCurrentUrl.textContent = status.currentUrl;
    if (btnCancelSend) {
      btnCancelSend.disabled = false;
      btnCancelSend.textContent = 'Stop';
    }
  }

  function hideProgressUI() {
    progressOverlay?.classList.add('hidden');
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
    syncArchieMetaUI();
  }

  function renderProfileList() {
    if (!profileListContainer) return;
    profileListContainer.innerHTML = '';
    profiles.forEach(p => {
      const row = document.createElement('div');
      row.className = 'profile-item-row';
      const isAct = p.id === activeProfile?.id;
      const isArchieDrop = ImageStorage.isArchieDropProfile(p);

      row.innerHTML = `
        <div class="profile-item-info">
          <div class="profile-name-line">
            <span class="profile-item-name">${escapeHtml(p.name)}</span>
            ${isAct ? '<span class="active-badge">Active</span>' : ''}
          </div>
          <span class="profile-item-detail">${
            isArchieDrop
              ? 'Local Desktop Box (127.0.0.1:47391)'
              : (p.chatId ? `Chat: ${escapeHtml(p.chatId)}` : 'No Chat ID')
          }</span>
        </div>
        <div class="profile-item-actions">
          ${isArchieDrop
            ? `<button class="btn btn-secondary btn-sm btn-test-drop">Test</button>`
            : `<button class="btn btn-secondary btn-sm btn-edit-p" data-id="${p.id}">Edit</button>
               <button class="btn btn-secondary btn-sm btn-dup-p" data-id="${p.id}">Copy</button>
               ${profiles.length > 1 ? `<button class="btn btn-danger btn-sm btn-del-p" data-id="${p.id}">Del</button>` : ''}`
          }
        </div>
      `;

      if (isArchieDrop) {
        const testBtn = row.querySelector('.btn-test-drop');
        const detailEl = row.querySelector('.profile-item-detail');
        testBtn.addEventListener('click', async () => {
          testBtn.disabled = true;
          testBtn.textContent = 'Testing…';
          detailEl.style.color = '';
          detailEl.textContent = 'Checking http://127.0.0.1:47391…';
          try {
            const st = await ArchieDropService.getStatus();
            if (st.installed && st.authenticated) {
              const who = (st.user && (st.user.name || st.user.email)) || 'Signed in';
              detailEl.style.color = '#255c3a';
              detailEl.textContent = `Connected as ${who}`;
              testBtn.textContent = 'OK';
              showAlert(`Archie Drop connected (${who})`, 'success');
            } else {
              const errMsg = st.error || ArchieDropService.NOT_RUNNING_MSG;
              detailEl.style.color = '#a62639';
              detailEl.textContent = errMsg;
              testBtn.textContent = 'Failed';
              showAlert(errMsg, 'error');
            }
          } finally {
            setTimeout(() => {
              testBtn.disabled = false;
              testBtn.textContent = 'Test';
            }, 1400);
          }
        });
      } else {
        row.querySelector('.btn-edit-p').addEventListener('click', () => openProfileEdit(p.id));
        row.querySelector('.btn-dup-p').addEventListener('click', async () => {
          const dup = await ImageStorage.duplicateProfile(p.id);
          await loadProfiles();
          showAlert(`Duplicated profile as "${dup.name}"`, 'success');
        });
        const delBtn = row.querySelector('.btn-del-p');
        if (delBtn) {
          delBtn.addEventListener('click', async () => {
            if (confirm(`Delete profile "${p.name}"?`)) {
              await ImageStorage.deleteProfile(p.id);
              await loadProfiles();
            }
          });
        }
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
    if (editPrefix) editPrefix.value = p ? (p.prefixText || '') : '';
    if (editPostfix) editPostfix.value = p ? (p.postfixText || '') : '';
    if (editSilentNotification) editSilentNotification.checked = p ? Boolean(p.silentNotification) : false;
    if (editSendAsDocument) editSendAsDocument.checked = p ? Boolean(p.sendAsDocument) : false;
    if (editSendOnlyUrl) editSendOnlyUrl.checked = p ? Boolean(p.sendOnlyUrl) : false;
    if (editDisableLinkPreview) editDisableLinkPreview.checked = p ? Boolean(p.disableLinkPreview) : false;

    if (profileTestResult) profileTestResult.className = 'test-result hidden';
    profileListSection?.classList.add('hidden');
    profileEditForm?.classList.remove('hidden');
  }

  function closeProfileEdit() {
    profileEditForm?.classList.add('hidden');
    profileListSection?.classList.remove('hidden');
    editingProfileId = null;
  }

  async function handleTestProfileConnection() {
    const token = editBotToken?.value?.trim() || '';
    const chatId = editChatId?.value?.trim() || '';
    const topicId = editTopicId?.value?.trim() || null;

    testProfileSpinner?.classList.remove('hidden');
    if (btnTestProfileConnection) btnTestProfileConnection.disabled = true;
    if (profileTestResult) profileTestResult.className = 'test-result hidden';

    const result = await TelegramService.testConnection(token, chatId, topicId);
    testProfileSpinner?.classList.add('hidden');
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
      prefixText: editPrefix?.value || '',
      postfixText: editPostfix?.value || '',
      silentNotification: editSilentNotification?.checked || false,
      sendAsDocument: false,
      sendOnlyUrl: true,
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
    showAlert('Profile saved.', 'success');
  }

  // ─── Lightbox & Utilities ──────────────────────────────────────────────────
  function openLightbox(img) {
    if (lightboxImg) lightboxImg.src = img.url;
    if (lightboxDims) lightboxDims.textContent = (img.width && img.height) ? `${img.width} × ${img.height} px` : (img.format || 'IMG');
    if (lightboxTitle) lightboxTitle.textContent = img.alt || img.url;
    lightboxModal?.classList.remove('hidden');
  }

  let alertTimer = null;
  function showAlert(msg, type = 'info') {
    if (alertTimer) clearTimeout(alertTimer);
    if (!alertBanner) return;
    alertBanner.className = `alert-banner ${type}`;
    alertBanner.textContent = msg;
    alertBanner.classList.remove('hidden');
    alertTimer = setTimeout(() => alertBanner.classList.add('hidden'), 4000);
  }

  function downloadJsonFile(filename, data) {
    const jsonStr = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
