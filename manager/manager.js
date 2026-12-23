/**
 * Archie URL Sender manager script
 * Provides complete management of image queues, profiles, imports, and dispatching.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // ─── State ─────────────────────────────────────────────────────────────────
  let allImages = [];
  let selectedIds = new Set();
  let currentFilter = 'all';
  let searchQuery = '';
  let profiles = [];
  let activeProfile = null;
  let editingProfileId = null;

  // ─── DOM References ────────────────────────────────────────────────────────
  const sidebarNavItems = document.querySelectorAll('.nav-item');
  const viewPanels = document.querySelectorAll('.view-panel');
  const sidebarPendingBadge = document.getElementById('sidebarPendingBadge');
  const sidebarBotStatus = document.getElementById('sidebarBotStatus');
  const botStatusText = document.getElementById('botStatusText');
  const managerAlert = document.getElementById('managerAlert');

  // Stats
  const statTotal = document.getElementById('statTotal');
  const statPending = document.getElementById('statPending');
  const statSent = document.getElementById('statSent');

  // Table & Filters
  const tabBtns = document.querySelectorAll('.tab-btn');
  const managerSearch = document.getElementById('managerSearch');
  const mgrActiveProfileSelect = document.getElementById('mgrActiveProfileSelect');
  const btnManagerSendAll = document.getElementById('btnManagerSendAll');
  const mgrSelectionStrip = document.getElementById('mgrSelectionStrip');
  const mgrSelectedCount = document.getElementById('mgrSelectedCount');
  const btnMgrSendSelected = document.getElementById('btnMgrSendSelected');
  const btnMgrDeleteSelected = document.getElementById('btnMgrDeleteSelected');
  const mgrSelectAllCheckbox = document.getElementById('mgrSelectAllCheckbox');
  const managerTableBody = document.getElementById('managerTableBody');
  const mgrEmptyState = document.getElementById('mgrEmptyState');
  const mgrFooterCount = document.getElementById('mgrFooterCount');
  const btnMgrClearSent = document.getElementById('btnMgrClearSent');
  const btnMgrClearAll = document.getElementById('btnMgrClearAll');

  // Import View
  const importTextarea = document.getElementById('importTextarea');
  const importKind = document.getElementById('importKind');
  const btnExecuteImport = document.getElementById('btnExecuteImport');
  const importSummaryCard = document.getElementById('importSummaryCard');

  // Profiles View
  const btnMgrAddNewProfile = document.getElementById('btnMgrAddNewProfile');
  const btnMgrImportProfiles = document.getElementById('btnMgrImportProfiles');
  const btnMgrExportProfiles = document.getElementById('btnMgrExportProfiles');
  const mgrImportFileInput = document.getElementById('mgrImportFileInput');
  const mgrProfilesGrid = document.getElementById('mgrProfilesGrid');
  const mgrProfileModal = document.getElementById('mgrProfileModal');
  const mgrModalTitle = document.getElementById('mgrModalTitle');
  const btnMgrCloseModal = document.getElementById('btnMgrCloseModal');
  const btnMgrCancelProfile = document.getElementById('btnMgrCancelProfile');
  const btnMgrSaveProfile = document.getElementById('btnMgrSaveProfile');
  const mgrProfName = document.getElementById('mgrProfName');
  const mgrProfToken = document.getElementById('mgrProfToken');
  const mgrProfChatId = document.getElementById('mgrProfChatId');
  const mgrProfTopicId = document.getElementById('mgrProfTopicId');
  const mgrProfSendMode = document.getElementById('mgrProfSendMode');
  const mgrProfDelay = document.getElementById('mgrProfDelay');
  const mgrProfFormat = document.getElementById('mgrProfFormat');
  const mgrProfPrefix = document.getElementById('mgrProfPrefix');
  const mgrProfPostfix = document.getElementById('mgrProfPostfix');
  const mgrProfSilent = document.getElementById('mgrProfSilent');
  const mgrProfDoc = document.getElementById('mgrProfDoc');
  const mgrProfSendOnlyUrl = document.getElementById('mgrProfSendOnlyUrl');
  const mgrProfDisableLinkPreview = document.getElementById('mgrProfDisableLinkPreview');
  const btnMgrTestProfile = document.getElementById('btnMgrTestProfile');
  const mgrTestResult = document.getElementById('mgrTestResult');

  // Lightbox
  const mgrLightbox = document.getElementById('mgrLightbox');
  const mgrLightboxImg = document.getElementById('mgrLightboxImg');
  const mgrLightboxDims = document.getElementById('mgrLightboxDims');
  const mgrLightboxTitle = document.getElementById('mgrLightboxTitle');
  const btnMgrCloseLightbox = document.getElementById('btnMgrCloseLightbox');

  // ─── Init ──────────────────────────────────────────────────────────────────
  await loadData();
  setupNavigation();
  setupEvents();

  async function loadData() {
    allImages = await ImageStorage.getImages();
    profiles = await ImageStorage.getProfiles();
    const activeId = await ImageStorage.getActiveProfileId();
    activeProfile = profiles.find(p => p.id === activeId) || profiles[0] || null;

    renderStats();
    renderProfileDropdown();
    renderTable();
    renderProfilesGrid();
    checkBotStatus();
  }

  // ─── Navigation ────────────────────────────────────────────────────────────
  function setupNavigation() {
    sidebarNavItems.forEach(btn => {
      btn.addEventListener('click', () => {
        const viewId = btn.dataset.view;
        sidebarNavItems.forEach(b => b.classList.remove('active'));
        viewPanels.forEach(p => p.classList.remove('active'));

        btn.classList.add('active');
        document.getElementById(viewId)?.classList.add('active');
      });
    });
  }

  // ─── Bot / Archie Drop Status Check ────────────────────────────────────────
  async function checkBotStatus() {
    if (ImageStorage.isArchieDropProfile(activeProfile)) {
      botStatusText.textContent = 'Checking Archie Drop...';
      const st = await ArchieDropService.getStatus();
      if (st.installed && st.authenticated) {
        const who = (st.user && (st.user.name || st.user.email)) || 'Ready';
        botStatusText.textContent = `Archie Drop: ${who}`;
        sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator online';
      } else if (st.installed) {
        botStatusText.textContent = 'Archie Drop: Sign in required';
        sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator';
      } else {
        botStatusText.textContent = 'Archie Drop: Not running';
        sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator';
      }
      return;
    }

    if (!activeProfile || !activeProfile.botToken) {
      botStatusText.textContent = 'Bot: No Token';
      sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator';
      return;
    }

    botStatusText.textContent = 'Checking Bot...';
    const res = await TelegramService.getMe(activeProfile.botToken);
    if (res.success) {
      botStatusText.textContent = `Bot: @${res.bot.username || res.bot.first_name}`;
      sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator online';
    } else {
      botStatusText.textContent = 'Bot: Offline / Error';
      sidebarBotStatus.querySelector('.status-indicator').className = 'status-indicator';
    }
  }

  // ─── Render Stats ──────────────────────────────────────────────────────────
  function renderStats() {
    const total = allImages.length;
    const pending = allImages.filter(img => img.status === 'pending' || img.status === 'failed').length;
    const sent = allImages.filter(img => img.status === 'sent').length;

    statTotal.textContent = total;
    statPending.textContent = pending;
    statSent.textContent = sent;
    sidebarPendingBadge.textContent = pending;
    mgrFooterCount.textContent = `${total} total URL${total === 1 ? '' : 's'}`;
  }

  // ─── Profiles Dropdown ─────────────────────────────────────────────────────
  function renderProfileDropdown() {
    mgrActiveProfileSelect.innerHTML = '';
    profiles.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name || 'Default';
      if (p.id === activeProfile?.id) opt.selected = true;
      mgrActiveProfileSelect.appendChild(opt);
    });
  }

  mgrActiveProfileSelect.addEventListener('change', async (e) => {
    const id = e.target.value;
    await ImageStorage.setActiveProfileId(id);
    activeProfile = profiles.find(p => p.id === id) || null;
    checkBotStatus();
    renderProfilesGrid();
    showAlert(`Active profile set to "${activeProfile?.name || 'Default'}"`, 'info');
  });

  // ─── Table Render ──────────────────────────────────────────────────────────
  function getFilteredImages() {
    return allImages.filter(img => {
      if (currentFilter === 'pending' && img.status === 'sent') return false;
      if (currentFilter === 'sent' && img.status !== 'sent') return false;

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

  function renderTable() {
    const filtered = getFilteredImages();
    renderStats();

    // Selection Strip
    if (selectedIds.size > 0) {
      mgrSelectionStrip.classList.remove('hidden');
      mgrSelectedCount.textContent = `${selectedIds.size} URLs selected`;
    } else {
      mgrSelectionStrip.classList.add('hidden');
    }

    // Select All Checkbox
    const visibleSelected = filtered.filter(img => selectedIds.has(img.id)).length;
    mgrSelectAllCheckbox.checked = filtered.length > 0 && visibleSelected === filtered.length;
    mgrSelectAllCheckbox.indeterminate = visibleSelected > 0 && visibleSelected < filtered.length;

    managerTableBody.innerHTML = '';

    if (filtered.length === 0) {
      mgrEmptyState.classList.remove('hidden');
      return;
    }

    mgrEmptyState.classList.add('hidden');
    const fragment = document.createDocumentFragment();

    filtered.forEach(img => {
      const tr = document.createElement('tr');
      const isLink = img.kind === 'link';
      const isHd = !isLink && (img.width >= 1080 || img.height >= 1080);
      const dimsLabel = isLink ? 'Page link' : ((img.width && img.height) ? `${img.width} × ${img.height}` : 'Image URL');
      let preview = '<span class="table-link-preview">LINK</span>';
      if (!isLink) preview = `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || '')}" class="table-thumb-preview" data-id="${img.id}">`;

      tr.innerHTML = `
        <td class="col-cb">
          <input type="checkbox" class="mgr-row-cb" ${selectedIds.has(img.id) ? 'checked' : ''} data-id="${img.id}">
        </td>
        <td class="col-thumb">
          ${preview}
        </td>
        <td class="col-info">
          <div class="table-image-info">
            <span class="table-image-title" title="${escapeHtml(img.alt || img.url)}">${escapeHtml(img.alt || img.url)}</span>
            <a href="${escapeHtml(img.url)}" target="_blank" class="table-image-url" title="${escapeHtml(img.url)}">${escapeHtml(img.url)}</a>
          </div>
        </td>
        <td class="col-dims">
          <span class="dims-badge ${isHd ? 'hd' : ''}">${dimsLabel}</span>
        </td>
        <td class="col-status">
          <span class="status-badge ${img.status || 'pending'}">${img.status || 'pending'}</span>
        </td>
        <td class="col-actions">
          <div class="table-actions-cell">
            <button class="btn btn-secondary btn-sm btn-tbl-send" data-id="${img.id}" title="Send this image">Send</button>
            <button class="btn btn-danger btn-sm btn-tbl-del" data-id="${img.id}" title="Delete image">&times;</button>
          </div>
        </td>
      `;

      // Checkbox event
      tr.querySelector('.mgr-row-cb').addEventListener('change', (e) => {
        if (e.target.checked) selectedIds.add(img.id);
        else selectedIds.delete(img.id);
        renderTable();
      });

      // Preview click
      const previewImage = tr.querySelector('.table-thumb-preview');
      if (previewImage) previewImage.addEventListener('click', () => openLightbox(img));

      // Send single
      tr.querySelector('.btn-tbl-send').addEventListener('click', async () => {
        await sendSingleImage(img);
      });

      // Delete single
      tr.querySelector('.btn-tbl-del').addEventListener('click', async () => {
        await ImageStorage.deleteImage(img.id);
        selectedIds.delete(img.id);
        allImages = await ImageStorage.getImages();
        renderTable();
      });

      fragment.appendChild(tr);
    });

    managerTableBody.appendChild(fragment);
  }

  // ─── Setup Events ──────────────────────────────────────────────────────────
  function setupEvents() {
    // Filter Tabs
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderTable();
      });
    });

    // Search
    managerSearch.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      renderTable();
    });

    // Select All Checkbox
    mgrSelectAllCheckbox.addEventListener('change', () => {
      const filtered = getFilteredImages();
      if (mgrSelectAllCheckbox.checked) {
        filtered.forEach(img => selectedIds.add(img.id));
      } else {
        filtered.forEach(img => selectedIds.delete(img.id));
      }
      renderTable();
    });

    // Delete Selected
    btnMgrDeleteSelected.addEventListener('click', async () => {
      if (selectedIds.size === 0) return;
      const ids = Array.from(selectedIds);
      await ImageStorage.deleteImages(ids);
      selectedIds.clear();
      allImages = await ImageStorage.getImages();
      showAlert(`Deleted ${ids.length} image(s).`, 'info');
      renderTable();
    });

    // Send Selected
    btnMgrSendSelected.addEventListener('click', async () => {
      if (selectedIds.size === 0) return;
      startBulkSend(Array.from(selectedIds), `Sending ${selectedIds.size} URLs`);
    });

    // Send All Unsent
    btnManagerSendAll.addEventListener('click', async () => {
      const pending = allImages.filter(img => img.status === 'pending' || img.status === 'failed');
      if (pending.length === 0) {
        showAlert('No unsent URLs to send.', 'info');
        return;
      }
      startBulkSend(pending.map(img => img.id), `Sending ${pending.length} unsent URLs`);
    });

    // Clear Actions
    btnMgrClearSent.addEventListener('click', async () => {
      await ImageStorage.clearSentImages();
      allImages = await ImageStorage.getImages();
      showAlert('Cleared sent URLs from queue.', 'info');
      renderTable();
    });

    btnMgrClearAll.addEventListener('click', async () => {
      if (confirm('Are you sure you want to clear all URLs?')) {
        await ImageStorage.clearAllImages();
        allImages = [];
        selectedIds.clear();
        showAlert('All URLs cleared.', 'info');
        renderTable();
      }
    });

    // Bulk Import Execution
    btnExecuteImport.addEventListener('click', async () => {
      const text = importTextarea.value.trim();
      if (!text) {
        showAlert('Paste at least one URL.', 'error');
        return;
      }

      const lines = text.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
      const kind = importKind?.value === 'image' ? 'image' : 'link';
      const items = lines.map(url => ({
        kind,
        url,
        alt: kind === 'image' ? 'Imported image URL' : 'Imported page link',
        pageTitle: 'Manual Bulk Import'
      }));

      const res = await ImageStorage.addBulkImages(items);
      allImages = await ImageStorage.getImages();
      importTextarea.value = '';

      importSummaryCard.classList.remove('hidden');
      importSummaryCard.textContent = `Imported ${res.added} new URL(s). ${res.duplicates} duplicates skipped.`;
      renderTable();
      showAlert(`Imported ${res.added} URL(s).`, 'success');
    });

    // Profiles Modal
    btnMgrAddNewProfile.addEventListener('click', () => openProfileModal(null));
    btnMgrCloseModal.addEventListener('click', closeProfileModal);
    btnMgrCancelProfile.addEventListener('click', closeProfileModal);

    if (btnMgrExportProfiles) {
      btnMgrExportProfiles.addEventListener('click', async () => {
        try {
          const config = await ImageStorage.exportConfig();
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          downloadJsonFile(`archie-profiles-${timestamp}.json`, config);
          showAlert('Profiles configuration exported.', 'success');
        } catch (err) {
          showAlert('Export failed: ' + err.message, 'error');
        }
      });
    }

    if (btnMgrImportProfiles && mgrImportFileInput) {
      btnMgrImportProfiles.addEventListener('click', () => {
        mgrImportFileInput.click();
      });

      mgrImportFileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const content = evt.target.result;
            const res = await ImageStorage.importConfig(content, { merge: true });
            await loadData();
            showAlert(`Imported ${res.importedCount} new, updated ${res.updatedCount} profile(s).`, 'success');
          } catch (err) {
            showAlert('Import failed: ' + err.message, 'error');
          } finally {
            mgrImportFileInput.value = '';
          }
        };
        reader.onerror = () => {
          showAlert('Failed to read config file.', 'error');
          mgrImportFileInput.value = '';
        };
        reader.readAsText(file);
      });
    }

    btnMgrTestProfile.addEventListener('click', async () => {
      const token = mgrProfToken.value.trim();
      const chatId = mgrProfChatId.value.trim();
      const topicId = mgrProfTopicId.value.trim() || null;

      btnMgrTestProfile.disabled = true;
      btnMgrTestProfile.textContent = 'Testing...';
      mgrTestResult.className = 'test-feedback hidden';

      const res = await TelegramService.testConnection(token, chatId, topicId);
      btnMgrTestProfile.disabled = false;
      btnMgrTestProfile.textContent = 'Test Connection';

      mgrTestResult.classList.remove('hidden');
      if (res.success) {
        mgrTestResult.className = 'test-feedback success';
        mgrTestResult.textContent = `Connected! Bot: @${res.botUsername || res.botName}`;
      } else {
        mgrTestResult.className = 'test-feedback error';
        mgrTestResult.textContent = `Failed: ${res.error}`;
      }
    });

    btnMgrSaveProfile.addEventListener('click', async () => {
      const data = {
        name: mgrProfName.value.trim() || 'Untitled Profile',
        botToken: mgrProfToken.value.trim(),
        chatId: mgrProfChatId.value.trim(),
        topicId: mgrProfTopicId.value.trim(),
        sendMode: mgrProfSendMode.value,
        delayMs: parseInt(mgrProfDelay.value, 10) || 600,
        captionFormat: mgrProfFormat.value,
        prefixText: mgrProfPrefix.value || '',
        postfixText: mgrProfPostfix.value || '',
        silentNotification: mgrProfSilent.checked,
        sendAsDocument: false,
        sendOnlyUrl: true,
        disableLinkPreview: mgrProfDisableLinkPreview?.checked || false
      };

      if (editingProfileId) {
        await ImageStorage.updateProfile(editingProfileId, data);
      } else {
        const newP = await ImageStorage.addProfile(data);
        await ImageStorage.setActiveProfileId(newP.id);
      }

      await loadData();
      closeProfileModal();
      showAlert('Profile saved!', 'success');
    });

    // Lightbox Modal Close
    function closeMgrLightbox() {
      if (!mgrLightbox) return;
      mgrLightbox.classList.add('hidden');
      if (mgrLightboxImg) {
        mgrLightboxImg.src = '';
      }
    }

    btnMgrCloseLightbox.addEventListener('click', closeMgrLightbox);
    mgrLightbox.querySelector('.lightbox-backdrop').addEventListener('click', closeMgrLightbox);
  }

  // ─── Single & Bulk Send Helpers ────────────────────────────────────────────
  async function sendSingleImage(img) {
    if (ImageStorage.isArchieDropProfile(activeProfile)) {
      const st = await ArchieDropService.getStatus();
      if (!st.installed || !st.authenticated) {
        showAlert(st.error || ArchieDropService.NOT_RUNNING_MSG, 'error');
        return;
      }
      showAlert(`Sending ${img.alt || 'URL'} to Archie Drop...`, 'info');
      const result = await ArchieDropService.sendUrls([img.url]);
      if (result.success) {
        await ImageStorage.markStatus(img.id, 'sent');
        allImages = await ImageStorage.getImages();
        showAlert(result.message || 'URL sent to Archie Drop.', 'success');
        renderTable();
      } else {
        await ImageStorage.markStatus(img.id, 'failed', result.error);
        allImages = await ImageStorage.getImages();
        showAlert(`Send failed: ${result.error}`, 'error');
        renderTable();
      }
      return;
    }

    if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram profile first, or select Archie Drop (Local Box).', 'error');
      return;
    }

    showAlert(`Sending ${img.alt || 'URL'} to Telegram...`, 'info');
    const result = await TelegramService.sendSingleImage(activeProfile.botToken, activeProfile.chatId, img, { ...activeProfile, sendOnlyUrl: true });
    if (result.success) {
      await ImageStorage.markStatus(img.id, 'sent');
      allImages = await ImageStorage.getImages();
      showAlert('URL sent to Telegram.', 'success');
      renderTable();
    } else {
      await ImageStorage.markStatus(img.id, 'failed', result.error);
      allImages = await ImageStorage.getImages();
      showAlert(`Send failed: ${result.error}`, 'error');
      renderTable();
    }
  }

  async function startBulkSend(targetIds, title) {
    if (ImageStorage.isArchieDropProfile(activeProfile)) {
      const st = await ArchieDropService.getStatus();
      if (!st.installed || !st.authenticated) {
        showAlert(st.error || ArchieDropService.NOT_RUNNING_MSG, 'error');
        return;
      }
    } else if (!activeProfile || !activeProfile.botToken || !activeProfile.chatId) {
      showAlert('Configure your Telegram profile first, or select Archie Drop (Local Box).', 'error');
      return;
    }

    chrome.runtime.sendMessage({
      type: 'START_BULK_SEND',
      targetIds,
      title
    }, (resp) => {
      if (resp && resp.success) {
        showAlert('Bulk sending started in background.', 'success');
      } else {
        showAlert(resp?.error || 'Could not start bulk send.', 'error');
      }
    });
  }

  // ─── Profiles Grid Rendering ───────────────────────────────────────────────
  function renderProfilesGrid() {
    mgrProfilesGrid.innerHTML = '';
    profiles.forEach(p => {
      const card = document.createElement('div');
      const isAct = p.id === activeProfile?.id;
      const isArchieDrop = ImageStorage.isArchieDropProfile(p);
      card.className = `profile-card ${isAct ? 'active' : ''}`;

      card.innerHTML = isArchieDrop
        ? `
        <div class="profile-card-header">
          <div class="profile-card-title">
            <span>${escapeHtml(p.name)}</span>
            ${isAct ? '<span class="active-star-badge">ACTIVE</span>' : ''}
          </div>
          ${!isAct ? `<button class="btn btn-secondary btn-sm btn-set-active" data-id="${p.id}">Set Active</button>` : ''}
        </div>

        <div class="profile-card-details">
          <div class="profile-detail-row">
            <span>Bridge:</span>
            <strong>http://127.0.0.1:47391</strong>
          </div>
          <div class="profile-detail-row">
            <span>Send Mode:</span>
            <strong>Single album (all URLs at once)</strong>
          </div>
          <div class="profile-detail-row">
            <span>Auth:</span>
            <strong>Uses Archie Drop Passport session</strong>
          </div>
        </div>

        <div class="profile-card-footer">
          <button class="btn btn-secondary btn-sm btn-test-drop">Test Connection</button>
        </div>
      `
        : `
        <div class="profile-card-header">
          <div class="profile-card-title">
            <span>${escapeHtml(p.name)}</span>
            ${isAct ? '<span class="active-star-badge">ACTIVE</span>' : ''}
          </div>
          ${!isAct ? `<button class="btn btn-secondary btn-sm btn-set-active" data-id="${p.id}">Set Active</button>` : ''}
        </div>

        <div class="profile-card-details">
          <div class="profile-detail-row">
            <span>Chat ID:</span>
            <strong>${escapeHtml(p.chatId || 'Not set')}</strong>
          </div>
          <div class="profile-detail-row">
            <span>Send Mode:</span>
            <strong>${p.sendMode === 'album' ? 'URL batches (max/msg)' : 'Individual URLs'}</strong>
          </div>
          <div class="profile-detail-row">
            <span>Delay:</span>
            <strong>${p.delayMs || 600} ms</strong>
          </div>
          ${p.prefixText ? `<div class="profile-detail-row"><span>Prefix:</span><strong>${escapeHtml(p.prefixText)}</strong></div>` : ''}
          ${p.postfixText ? `<div class="profile-detail-row"><span>Postfix:</span><strong>${escapeHtml(p.postfixText)}</strong></div>` : ''}
        </div>

        <div class="profile-card-footer">
          <button class="btn btn-secondary btn-sm btn-edit-profile" data-id="${p.id}">Edit</button>
          <button class="btn btn-secondary btn-sm btn-dup-profile" data-id="${p.id}" title="Duplicate profile">Duplicate</button>
          ${profiles.length > 1 ? `<button class="btn btn-danger btn-sm btn-delete-profile" data-id="${p.id}">Delete</button>` : ''}
        </div>
      `;

      if (isArchieDrop) {
        card.querySelector('.btn-test-drop').addEventListener('click', async () => {
          const st = await ArchieDropService.getStatus();
          if (st.installed && st.authenticated) {
            const who = (st.user && (st.user.name || st.user.email)) || 'Signed in';
            showAlert(`Archie Drop connected (${who}).`, 'success');
          } else {
            showAlert(st.error || ArchieDropService.NOT_RUNNING_MSG, 'error');
          }
          checkBotStatus();
        });
      } else {
        card.querySelector('.btn-edit-profile').addEventListener('click', () => openProfileModal(p.id));
        card.querySelector('.btn-dup-profile').addEventListener('click', async () => {
          const dup = await ImageStorage.duplicateProfile(p.id);
          await loadData();
          showAlert(`Duplicated profile as "${dup.name}"`, 'success');
        });
      }

      const btnSetAct = card.querySelector('.btn-set-active');
      if (btnSetAct) {
        btnSetAct.addEventListener('click', async () => {
          await ImageStorage.setActiveProfileId(p.id);
          activeProfile = p;
          renderProfileDropdown();
          renderProfilesGrid();
          checkBotStatus();
          showAlert(`Set "${p.name}" as active profile.`, 'info');
        });
      }

      const btnDel = card.querySelector('.btn-delete-profile');
      if (btnDel) {
        btnDel.addEventListener('click', async () => {
          if (confirm(`Delete profile "${p.name}"?`)) {
            await ImageStorage.deleteProfile(p.id);
            await loadData();
          }
        });
      }

      mgrProfilesGrid.appendChild(card);
    });
  }

  function openProfileModal(profileId) {
    editingProfileId = profileId;
    const p = profileId ? profiles.find(item => item.id === profileId) : null;

    mgrModalTitle.textContent = p ? `Edit Profile (${p.name})` : 'New Telegram Profile';
    mgrProfName.value = p ? p.name : 'New Profile';
    mgrProfToken.value = p ? p.botToken : '';
    mgrProfChatId.value = p ? p.chatId : '';
    mgrProfTopicId.value = p ? (p.topicId || '') : '';
    mgrProfSendMode.value = p ? (p.sendMode || 'individual') : 'individual';
    mgrProfDelay.value = p ? (p.delayMs || 600) : 600;
    mgrProfFormat.value = p ? (p.captionFormat || 'title_and_url') : 'title_and_url';
    mgrProfPrefix.value = p ? (p.prefixText || '') : '';
    mgrProfPostfix.value = p ? (p.postfixText || '') : '';
    mgrProfSilent.checked = p ? Boolean(p.silentNotification) : false;
    mgrProfDoc.checked = p ? Boolean(p.sendAsDocument) : false;
    mgrProfSendOnlyUrl.checked = p ? Boolean(p.sendOnlyUrl) : false;
    mgrProfDisableLinkPreview.checked = p ? Boolean(p.disableLinkPreview) : false;

    mgrTestResult.className = 'test-feedback hidden';
    mgrProfileModal.classList.remove('hidden');
  }

  function closeProfileModal() {
    mgrProfileModal.classList.add('hidden');
    editingProfileId = null;
  }

  // ─── Lightbox ──────────────────────────────────────────────────────────────
  function openLightbox(img) {
    if (mgrLightboxImg) mgrLightboxImg.src = img.url;
    if (mgrLightboxDims) mgrLightboxDims.textContent = (img.width && img.height) ? `${img.width} × ${img.height} px` : (img.format || 'IMAGE');
    if (mgrLightboxTitle) mgrLightboxTitle.textContent = img.alt || img.url;
    if (mgrLightbox) mgrLightbox.classList.remove('hidden');
  }

  // ─── Alert ─────────────────────────────────────────────────────────────────
  let alertTimer = null;
  function showAlert(msg, type = 'info') {
    if (alertTimer) clearTimeout(alertTimer);
    managerAlert.className = `alert-banner ${type}`;
    managerAlert.textContent = msg;
    managerAlert.classList.remove('hidden');

    alertTimer = setTimeout(() => {
      managerAlert.classList.add('hidden');
    }, 4000);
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

  // Auto-sync updates from storage or background
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'BULK_SEND_FINISHED') {
      loadData();
    }
  });
});
