/**
 * Storage management for the Archie URL Sender Chrome extension.
 * Works across Service Worker, Popup, and Manager page contexts.
 */

(function (root) {
  const STORAGE_KEYS = {
    IMAGES: 'bis_images',
    PROFILES: 'bis_profiles',
    ACTIVE_PROFILE_ID: 'bis_active_profile_id',
    SLIDER_PREFS: 'bis_slider_prefs',
    FOLDERS: 'bis_folders',
    ACTIVE_FOLDER_ID: 'bis_active_folder_id',
    SITE_CONTAINERS: 'bis_site_containers',
    SCAN_DRAFT: 'bis_scan_draft',
    ARCHIE_META: 'bis_archie_meta'
  };

  const DEFAULT_FOLDER_ID = 'default';

  function makeDefaultFolder() {
    return {
      id: DEFAULT_FOLDER_ID,
      name: 'Saved Images',
      isDefault: true,
      createdAt: 0
    };
  }

  const DEFAULT_PROFILE_SETTINGS = {
    delayMs: 600,
    captionFormat: 'title_and_url',
    prefixText: '',
    postfixText: '',
    sendMode: 'individual', // 'individual' | 'album'
    sendAsDocument: false,
    sendOnlyUrl: false,
    disableLinkPreview: false,
    silentNotification: false
  };

  function genId(prefix = 'item_') {
    return (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : prefix + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
  }

  const ARCHIE_DROP_PROFILE_ID = 'archie_drop_local';

  function makeArchieDropProfile() {
    return {
      id: ARCHIE_DROP_PROFILE_ID,
      name: 'Archie Drop (Local Box)',
      transport: 'archie-drop',
      isBuiltin: true,
      botToken: '',
      chatId: '',
      topicId: '',
      ...DEFAULT_PROFILE_SETTINGS,
      sendOnlyUrl: true
    };
  }

  function makeDefaultProfile(overrides = {}) {
    return {
      id: genId('profile_'),
      name: 'Default',
      transport: 'telegram',
      botToken: '',
      chatId: '',
      topicId: '',
      ...DEFAULT_PROFILE_SETTINGS,
      ...overrides
    };
  }

  const ImageStorage = {
    ARCHIE_DROP_PROFILE_ID,
    DEFAULT_FOLDER_ID,

    isArchieDropProfile(profile) {
      return Boolean(profile && (profile.transport === 'archie-drop' || profile.id === ARCHIE_DROP_PROFILE_ID));
    },

    // ─── Profiles ───────────────────────────────────────────────────────────────

    async getProfiles() {
      const result = await chrome.storage.local.get([STORAGE_KEYS.PROFILES, 'bls_profiles']);
      let profiles = result[STORAGE_KEYS.PROFILES];

      // Migrate from old bls_profiles if available and bis_profiles is empty
      if (!profiles || !Array.isArray(profiles) || profiles.length === 0) {
        const legacyProfiles = result['bls_profiles'];
        if (legacyProfiles && Array.isArray(legacyProfiles) && legacyProfiles.length > 0) {
          profiles = legacyProfiles.map(p => ({
            ...p,
            transport: p.transport || 'telegram',
            captionFormat: p.messageFormat || 'title_and_url',
            sendMode: 'individual',
            sendAsDocument: false
          }));
        } else {
          profiles = [makeDefaultProfile()];
        }
        profiles = [makeArchieDropProfile(), ...profiles.filter(p => p.id !== ARCHIE_DROP_PROFILE_ID)];
        await chrome.storage.local.set({ [STORAGE_KEYS.PROFILES]: profiles });
        await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_PROFILE_ID]: profiles[0].id });
      } else {
        // Ensure all loaded profiles have latest default fields and built-in Archie Drop profile exists
        profiles = profiles.map(p => (
          p.id === ARCHIE_DROP_PROFILE_ID
            ? { ...makeArchieDropProfile(), ...p, id: ARCHIE_DROP_PROFILE_ID, transport: 'archie-drop', isBuiltin: true }
            : { ...DEFAULT_PROFILE_SETTINGS, transport: 'telegram', ...p }
        ));
        if (!profiles.some(p => p.id === ARCHIE_DROP_PROFILE_ID)) {
          profiles.unshift(makeArchieDropProfile());
          await chrome.storage.local.set({ [STORAGE_KEYS.PROFILES]: profiles });
        }
      }

      return profiles;
    },

    async saveProfiles(profiles) {
      await chrome.storage.local.set({ [STORAGE_KEYS.PROFILES]: profiles });
    },

    async getActiveProfileId() {
      const profiles = await this.getProfiles();
      const result = await chrome.storage.local.get(STORAGE_KEYS.ACTIVE_PROFILE_ID);
      const storedId = result[STORAGE_KEYS.ACTIVE_PROFILE_ID];

      if (storedId && profiles.some(p => p.id === storedId)) {
        return storedId;
      }

      const fallbackId = profiles[0] ? profiles[0].id : null;
      if (fallbackId) {
        await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_PROFILE_ID]: fallbackId });
      }
      return fallbackId;
    },

    async setActiveProfileId(id) {
      await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_PROFILE_ID]: id });
    },

    async getActiveProfile() {
      const [profiles, activeId] = await Promise.all([this.getProfiles(), this.getActiveProfileId()]);
      return profiles.find(p => p.id === activeId) || profiles[0] || makeDefaultProfile();
    },

    async addProfile(data) {
      const profiles = await this.getProfiles();
      const newProfile = makeDefaultProfile({
        name: data.name || 'New Profile',
        botToken: data.botToken || '',
        chatId: data.chatId || '',
        topicId: data.topicId || '',
        delayMs: data.delayMs || 600,
        captionFormat: data.captionFormat || 'title_and_url',
        prefixText: data.prefixText != null ? String(data.prefixText) : '',
        postfixText: data.postfixText != null ? String(data.postfixText) : '',
        sendMode: data.sendMode || 'individual',
        sendAsDocument: Boolean(data.sendAsDocument),
        sendOnlyUrl: Boolean(data.sendOnlyUrl),
        disableLinkPreview: Boolean(data.disableLinkPreview),
        silentNotification: Boolean(data.silentNotification)
      });
      profiles.push(newProfile);
      await this.saveProfiles(profiles);
      return newProfile;
    },

    async updateProfile(id, updates) {
      const profiles = await this.getProfiles();
      const index = profiles.findIndex(p => p.id === id);
      if (index === -1) return null;
      profiles[index] = { ...profiles[index], ...updates, id };
      await this.saveProfiles(profiles);
      return profiles[index];
    },

    async duplicateProfile(id) {
      const profiles = await this.getProfiles();
      const target = profiles.find(p => p.id === id);
      if (!target) return null;

      const duplicated = makeDefaultProfile({
        name: `${target.name || 'Profile'} (Copy)`,
        botToken: target.botToken || '',
        chatId: target.chatId || '',
        topicId: target.topicId || '',
        delayMs: target.delayMs || 600,
        captionFormat: target.captionFormat || 'title_and_url',
        prefixText: target.prefixText || '',
        postfixText: target.postfixText || '',
        sendMode: target.sendMode || 'individual',
        sendAsDocument: Boolean(target.sendAsDocument),
        sendOnlyUrl: Boolean(target.sendOnlyUrl),
        disableLinkPreview: Boolean(target.disableLinkPreview),
        silentNotification: Boolean(target.silentNotification)
      });

      profiles.push(duplicated);
      await this.saveProfiles(profiles);
      return duplicated;
    },

    async deleteProfile(id) {
      if (id === ARCHIE_DROP_PROFILE_ID) {
        throw new Error('Cannot delete the built-in Archie Drop profile.');
      }
      const profiles = await this.getProfiles();
      if (profiles.length <= 1) {
        throw new Error('Cannot delete the last profile.');
      }
      const filtered = profiles.filter(p => p.id !== id);
      await this.saveProfiles(filtered);

      const activeId = await this.getActiveProfileId();
      if (activeId === id) {
        await this.setActiveProfileId(filtered[0].id);
      }

      return filtered;
    },

    // ─── Import / Export Configuration ─────────────────────────────────────────

    async exportConfig() {
      const [profiles, activeProfileId, sliderPrefs] = await Promise.all([
        this.getProfiles(),
        this.getActiveProfileId(),
        this.getSliderPrefs()
      ]);

      return {
        version: 1,
        source: 'archie-url-sender',
        exportedAt: new Date().toISOString(),
        activeProfileId,
        sliderPrefs,
        profiles
      };
    },

    async importConfig(rawInput, options = { merge: true }) {
      if (!rawInput) {
        throw new Error('No configuration data provided');
      }

      let data = rawInput;
      if (typeof rawInput === 'string') {
        try {
          data = JSON.parse(rawInput);
        } catch (e) {
          throw new Error('Invalid JSON format: ' + e.message);
        }
      }

      if (!data || typeof data !== 'object') {
        throw new Error('Configuration data must be a valid JSON object or array');
      }

      let rawItems = [];
      const globalBotToken = data.bot_token || data.botToken || '';
      const globalChatId = data.default_chat_id || data.defaultChatId || data.chat_id || data.chatId || '';

      if (Array.isArray(data)) {
        rawItems = data;
      } else if (Array.isArray(data.profiles)) {
        rawItems = data.profiles;
      } else if (Array.isArray(data.topics)) {
        rawItems = data.topics;
      } else if (data.chatId || data.chat_id || data.topicId || data.thread_id || data.name || data.botToken || data.bot_token) {
        rawItems = [data];
      }

      if (!rawItems || rawItems.length === 0) {
        throw new Error('No valid profiles or topics found in configuration');
      }

      const existingProfiles = await this.getProfiles();
      const activeId = await this.getActiveProfileId();
      const currentActive = existingProfiles.find(p => p.id === activeId) || existingProfiles[0] || null;
      const fallbackBotToken = globalBotToken || (currentActive ? currentActive.botToken : '');
      const fallbackChatId = globalChatId || (currentActive ? currentActive.chatId : '');

      let importedCount = 0;
      let updatedCount = 0;

      const isInitialBlank = existingProfiles.length === 1
        && (!existingProfiles[0].botToken || existingProfiles[0].botToken === '')
        && (!existingProfiles[0].chatId || existingProfiles[0].chatId === '')
        && (!existingProfiles[0].topicId || existingProfiles[0].topicId === '');

      const shouldMerge = Boolean(options && options.merge !== false && !isInitialBlank);
      const workingProfiles = shouldMerge ? [...existingProfiles] : [];

      for (const item of rawItems) {
        if (!item || typeof item !== 'object') continue;

        const topicId = item.topicId != null
          ? String(item.topicId).trim()
          : (item.thread_id != null
              ? String(item.thread_id).trim()
              : (item.telegram_thread_id != null ? String(item.telegram_thread_id).trim() : ''));

        const chatId = String(
          item.chatId || item.chat_id || item.telegram_chat_id || fallbackChatId || ''
        ).trim();

        const botToken = String(
          item.botToken || item.bot_token || fallbackBotToken || ''
        ).trim();

        let name = String(item.name || item.label || item.title || '').trim();
        if (!name) {
          name = topicId ? `Topic #${topicId}` : 'Profile';
        }

        const normalized = {
          name,
          botToken,
          chatId,
          topicId,
          delayMs: Number(item.delayMs || item.delay_ms || item.delay) || 600,
          captionFormat: item.captionFormat || item.caption_format || 'title_and_url',
          prefixText: item.prefixText != null ? String(item.prefixText) : (item.prefix != null ? String(item.prefix) : ''),
          postfixText: item.postfixText != null ? String(item.postfixText) : (item.postfix != null ? String(item.postfix) : ''),
          sendMode: item.sendMode || item.send_mode || 'individual',
          sendAsDocument: Boolean(item.sendAsDocument ?? item.send_as_document ?? false),
          sendOnlyUrl: Boolean(item.sendOnlyUrl ?? item.send_only_url ?? true),
          disableLinkPreview: Boolean(item.disableLinkPreview ?? item.disable_link_preview ?? false),
          silentNotification: Boolean(item.silentNotification ?? item.silent_notification ?? false)
        };

        if (shouldMerge) {
          let matchIndex = -1;
          if (item.id) {
            matchIndex = workingProfiles.findIndex(p => p.id === item.id);
          }
          if (matchIndex === -1 && (chatId || topicId)) {
            matchIndex = workingProfiles.findIndex(p => {
              const pTopic = (p.topicId != null ? String(p.topicId).trim() : '');
              const pChat = (p.chatId != null ? String(p.chatId).trim() : '');
              return pTopic === topicId && (pChat === chatId || !chatId || !pChat);
            });
          }

          if (matchIndex !== -1) {
            workingProfiles[matchIndex] = {
              ...workingProfiles[matchIndex],
              ...normalized,
              id: workingProfiles[matchIndex].id,
              botToken: normalized.botToken || workingProfiles[matchIndex].botToken
            };
            updatedCount++;
            continue;
          }
        }

        const newProf = makeDefaultProfile({
          ...normalized,
          id: (item.id && !workingProfiles.some(p => p.id === item.id)) ? item.id : genId('profile_')
        });
        workingProfiles.push(newProf);
        importedCount++;
      }

      if (workingProfiles.length === 0) {
        workingProfiles.push(makeDefaultProfile());
      }

      await this.saveProfiles(workingProfiles);

      if (data.activeProfileId && workingProfiles.some(p => p.id === data.activeProfileId)) {
        await this.setActiveProfileId(data.activeProfileId);
      } else {
        const curId = await this.getActiveProfileId();
        if (!curId || !workingProfiles.some(p => p.id === curId)) {
          await this.setActiveProfileId(workingProfiles[0].id);
        }
      }

      if (data.sliderPrefs && typeof data.sliderPrefs === 'object') {
        await this.saveSliderPrefs(data.sliderPrefs);
      }

      return {
        success: true,
        importedCount,
        updatedCount,
        totalProfiles: workingProfiles.length
      };
    },

    // ─── Slider Preferences ───────────────────────────────────────────────────

    async getSliderPrefs() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.SLIDER_PREFS);
      return result[STORAGE_KEYS.SLIDER_PREFS] || { minWidth: 0, minHeight: 0 };
    },

    async saveSliderPrefs(prefs) {
      await chrome.storage.local.set({ [STORAGE_KEYS.SLIDER_PREFS]: prefs });
    },

    // ─── Folders (Image Collections) ──────────────────────────────────────────

    async getFolders() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.FOLDERS);
      let folders = result[STORAGE_KEYS.FOLDERS];
      if (!Array.isArray(folders) || folders.length === 0) {
        folders = [makeDefaultFolder()];
        await chrome.storage.local.set({ [STORAGE_KEYS.FOLDERS]: folders });
      } else if (!folders.some(f => f.id === DEFAULT_FOLDER_ID)) {
        folders.unshift(makeDefaultFolder());
        await chrome.storage.local.set({ [STORAGE_KEYS.FOLDERS]: folders });
      }
      return folders;
    },

    async saveFolders(folders) {
      await chrome.storage.local.set({ [STORAGE_KEYS.FOLDERS]: folders });
      return folders;
    },

    async getActiveFolderId() {
      const folders = await this.getFolders();
      const result = await chrome.storage.local.get(STORAGE_KEYS.ACTIVE_FOLDER_ID);
      const storedId = result[STORAGE_KEYS.ACTIVE_FOLDER_ID];
      if (storedId && folders.some(f => f.id === storedId)) {
        return storedId;
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_FOLDER_ID]: DEFAULT_FOLDER_ID });
      return DEFAULT_FOLDER_ID;
    },

    async setActiveFolderId(id) {
      await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_FOLDER_ID]: id || DEFAULT_FOLDER_ID });
    },

    async createFolder(name) {
      const cleanName = String(name || '').trim();
      if (!cleanName) throw new Error('Folder name cannot be empty');
      const folders = await this.getFolders();
      const existing = folders.find(f => f.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        await this.setActiveFolderId(existing.id);
        return { folder: existing, existed: true };
      }
      const folder = {
        id: genId('folder_'),
        name: cleanName,
        isDefault: false,
        createdAt: Date.now()
      };
      folders.push(folder);
      await this.saveFolders(folders);
      await this.setActiveFolderId(folder.id);
      return { folder, existed: false };
    },

    async renameFolder(id, newName) {
      const cleanName = String(newName || '').trim();
      if (!cleanName) throw new Error('Folder name cannot be empty');
      const folders = await this.getFolders();
      const target = folders.find(f => f.id === id);
      if (!target) return null;
      target.name = cleanName;
      await this.saveFolders(folders);
      return target;
    },

    async updateFolderMeta(id, meta = {}) {
      const folders = await this.getFolders();
      const target = folders.find(f => f.id === id);
      if (!target) return null;
      if ('creator' in meta) target.creator = String(meta.creator || '').trim();
      if ('albumName' in meta) target.albumName = String(meta.albumName || '').trim();
      await this.saveFolders(folders);
      return target;
    },

    async getArchieMeta() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.ARCHIE_META);
      const raw = result[STORAGE_KEYS.ARCHIE_META] || {};
      return {
        creator: String(raw.creator || ''),
        albumName: String(raw.albumName || '')
      };
    },

    async saveArchieMeta(meta = {}) {
      const clean = {
        creator: String(meta.creator || '').trim(),
        albumName: String(meta.albumName || '').trim()
      };
      await chrome.storage.local.set({ [STORAGE_KEYS.ARCHIE_META]: clean });
      return clean;
    },

    async deleteFolder(id) {
      if (id === DEFAULT_FOLDER_ID) {
        throw new Error('Cannot delete the default folder.');
      }
      const folders = await this.getFolders();
      const filtered = folders.filter(f => f.id !== id);
      await this.saveFolders(filtered);

      const images = await this.getImages();
      const remainingImages = images.filter(img => !(img.kind !== 'link' && (img.folderId || DEFAULT_FOLDER_ID) === id));
      if (remainingImages.length !== images.length) {
        await this.saveImages(remainingImages);
      }

      const activeId = await this.getActiveFolderId();
      if (activeId === id) {
        await this.setActiveFolderId(DEFAULT_FOLDER_ID);
      }
      return filtered;
    },

    // ─── Per-Site Container Rules (Include + Exclusions) ──────────────────────

    async getSiteContainers() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.SITE_CONTAINERS);
      return result[STORAGE_KEYS.SITE_CONTAINERS] || {};
    },

    normalizeSiteRule(raw) {
      if (!raw || typeof raw !== 'object') {
        return { include: null, excludes: [] };
      }
      // Migrate legacy { selector, label } shape seamlessly
      if (raw.selector && !('include' in raw)) {
        return {
          include: { selector: String(raw.selector), label: String(raw.label || raw.selector) },
          excludes: []
        };
      }
      const include = raw.include && raw.include.selector
        ? { selector: String(raw.include.selector), label: String(raw.include.label || raw.include.selector) }
        : null;
      const excludes = Array.isArray(raw.excludes)
        ? raw.excludes
            .filter(item => item && item.selector)
            .map(item => ({ selector: String(item.selector), label: String(item.label || item.selector) }))
        : [];
      return { include, excludes };
    },

    async getSiteRules(hostname) {
      if (!hostname) return { include: null, excludes: [] };
      const map = await this.getSiteContainers();
      return this.normalizeSiteRule(map[hostname.toLowerCase()]);
    },

    async getSiteContainer(hostname) {
      const rules = await this.getSiteRules(hostname);
      return rules.include;
    },

    async setSiteInclude(hostname, container) {
      if (!hostname || !container || !container.selector) return null;
      const map = await this.getSiteContainers();
      const key = hostname.toLowerCase();
      const current = this.normalizeSiteRule(map[key]);
      current.include = {
        selector: String(container.selector),
        label: String(container.label || container.selector)
      };
      map[key] = { ...current, updatedAt: Date.now() };
      await chrome.storage.local.set({ [STORAGE_KEYS.SITE_CONTAINERS]: map });
      return current;
    },

    async setSiteContainer(hostname, container) {
      const updated = await this.setSiteInclude(hostname, container);
      return updated ? updated.include : null;
    },

    async clearSiteInclude(hostname) {
      if (!hostname) return { include: null, excludes: [] };
      const map = await this.getSiteContainers();
      const key = hostname.toLowerCase();
      const current = this.normalizeSiteRule(map[key]);
      current.include = null;
      if (current.excludes.length === 0) {
        delete map[key];
      } else {
        map[key] = { ...current, updatedAt: Date.now() };
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.SITE_CONTAINERS]: map });
      return current;
    },

    async clearSiteContainer(hostname) {
      await this.clearSiteInclude(hostname);
    },

    async addSiteExclude(hostname, container) {
      if (!hostname || !container || !container.selector) return null;
      const map = await this.getSiteContainers();
      const key = hostname.toLowerCase();
      const current = this.normalizeSiteRule(map[key]);
      const selector = String(container.selector);
      const label = String(container.label || selector);
      if (!current.excludes.some(item => item.selector === selector)) {
        current.excludes.push({ selector, label });
      }
      map[key] = { ...current, updatedAt: Date.now() };
      await chrome.storage.local.set({ [STORAGE_KEYS.SITE_CONTAINERS]: map });
      return current;
    },

    async removeSiteExclude(hostname, selector) {
      if (!hostname || !selector) return { include: null, excludes: [] };
      const map = await this.getSiteContainers();
      const key = hostname.toLowerCase();
      const current = this.normalizeSiteRule(map[key]);
      current.excludes = current.excludes.filter(item => item.selector !== selector);
      if (!current.include && current.excludes.length === 0) {
        delete map[key];
      } else {
        map[key] = { ...current, updatedAt: Date.now() };
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.SITE_CONTAINERS]: map });
      return current;
    },

    async clearSiteExcludes(hostname) {
      if (!hostname) return { include: null, excludes: [] };
      const map = await this.getSiteContainers();
      const key = hostname.toLowerCase();
      const current = this.normalizeSiteRule(map[key]);
      current.excludes = [];
      if (!current.include) {
        delete map[key];
      } else {
        map[key] = { ...current, updatedAt: Date.now() };
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.SITE_CONTAINERS]: map });
      return current;
    },

    // ─── Ephemeral Page Scan Draft ────────────────────────────────────────────

    async getScanDraft() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.SCAN_DRAFT);
      return Array.isArray(result[STORAGE_KEYS.SCAN_DRAFT]) ? result[STORAGE_KEYS.SCAN_DRAFT] : [];
    },

    async saveScanDraft(items) {
      const list = Array.isArray(items) ? items : [];
      await chrome.storage.local.set({ [STORAGE_KEYS.SCAN_DRAFT]: list });
      return list;
    },

    // ─── Images Storage & Queue ───────────────────────────────────────────────

    async getImages() {
      const result = await chrome.storage.local.get(STORAGE_KEYS.IMAGES);
      const images = result[STORAGE_KEYS.IMAGES] || [];
      return images.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    },

    async saveImages(images) {
      await chrome.storage.local.set({ [STORAGE_KEYS.IMAGES]: images });
      await this.updateBadge(images);
      return images;
    },

    async addImage(item) {
      if (!item || !item.url) throw new Error('Image URL cannot be empty');
      const images = await this.getImages();

      const existingIndex = images.findIndex(img => img.url.toLowerCase() === item.url.toLowerCase());
      if (existingIndex !== -1) {
        return { item: images[existingIndex], isDuplicate: true };
      }

      const kind = item.kind === 'link' ? 'link' : 'image';
      const newImage = {
        id: item.id || genId('img_'),
        kind,
        folderId: kind === 'link' ? null : (item.folderId || DEFAULT_FOLDER_ID),
        url: item.url,
        alt: item.alt || '',
        width: item.width || 0,
        height: item.height || 0,
        aspectRatio: item.aspectRatio || (item.height ? item.width / item.height : 1),
        format: item.format || 'IMG',
        pageTitle: item.pageTitle || '',
        pageUrl: item.pageUrl || '',
        addedAt: Date.now(),
        status: 'pending', // 'pending' | 'sent' | 'failed'
        sentAt: null,
        errorMessage: null
      };

      images.unshift(newImage);
      await this.saveImages(images);
      return { item: newImage, isDuplicate: false };
    },

    async addBulkImages(items, options = {}) {
      if (!items || !items.length) return { added: 0, duplicates: 0, items: [] };
      const images = await this.getImages();
      const targetFolderId = options.folderId || DEFAULT_FOLDER_ID;
      const dedupeByFolder = Boolean(options.folderId);

      const existingMap = new Set(
        images.map(img => {
          const u = (img.url || '').toLowerCase();
          if (!dedupeByFolder) return u;
          const fId = img.kind === 'link' ? '__link__' : (img.folderId || DEFAULT_FOLDER_ID);
          return `${fId}::${u}`;
        })
      );

      let addedCount = 0;
      let duplicateCount = 0;
      const newItems = [];

      for (const raw of items) {
        if (!raw || !raw.url) continue;
        const cleanUrl = raw.url.trim();
        const kind = raw.kind === 'link' ? 'link' : 'image';
        const folderId = kind === 'link' ? null : (raw.folderId || targetFolderId);
        const dedupeKey = dedupeByFolder
          ? `${kind === 'link' ? '__link__' : folderId}::${cleanUrl.toLowerCase()}`
          : cleanUrl.toLowerCase();

        if (existingMap.has(dedupeKey)) {
          duplicateCount++;
          continue;
        }

        const newImg = {
          id: genId('img_'),
          kind,
          folderId,
          url: cleanUrl,
          alt: raw.alt || '',
          width: raw.width || 0,
          height: raw.height || 0,
          aspectRatio: raw.aspectRatio || (raw.height ? raw.width / raw.height : 1),
          format: raw.format || 'IMG',
          pageTitle: raw.pageTitle || '',
          pageUrl: raw.pageUrl || '',
          addedAt: Date.now(),
          status: 'pending',
          sentAt: null,
          errorMessage: null
        };

        images.unshift(newImg);
        existingMap.add(dedupeKey);
        newItems.push(newImg);
        addedCount++;
      }

      if (addedCount > 0) {
        await this.saveImages(images);
      }

      return { added: addedCount, duplicates: duplicateCount, items: newItems };
    },

    async updateImage(id, updates) {
      const images = await this.getImages();
      const index = images.findIndex(img => img.id === id);
      if (index === -1) return null;

      images[index] = { ...images[index], ...updates };
      await this.saveImages(images);
      return images[index];
    },

    async markStatus(id, status, errorMessage = null) {
      return await this.updateImage(id, {
        status,
        sentAt: status === 'sent' ? Date.now() : null,
        errorMessage: errorMessage || null
      });
    },

    async deleteImage(id) {
      const images = await this.getImages();
      const filtered = images.filter(img => img.id !== id);
      await this.saveImages(filtered);
    },

    async deleteImages(ids) {
      const idSet = new Set(ids);
      const images = await this.getImages();
      const filtered = images.filter(img => !idSet.has(img.id));
      await this.saveImages(filtered);
    },

    async clearSentImages() {
      const images = await this.getImages();
      const remaining = images.filter(img => img.status !== 'sent');
      await this.saveImages(remaining);
      return remaining;
    },

    async clearAllImages() {
      await this.saveImages([]);
    },

    async updateBadge(providedImages) {
      try {
        if (!chrome.action) return;
        const images = providedImages || await this.getImages();
        const unsentCount = images.filter(img => img.status === 'pending' || img.status === 'failed').length;

        if (unsentCount > 0) {
          await chrome.action.setBadgeText({ text: String(unsentCount) });
          await chrome.action.setBadgeBackgroundColor({ color: '#2AABEE' });
        } else {
          await chrome.action.setBadgeText({ text: '' });
        }
      } catch (err) {
        console.warn('Could not update badge:', err);
      }
    }
  };

  root.ImageStorage = ImageStorage;
  // Aliased for compatibility
  root.LinkStorage = ImageStorage;
})(typeof globalThis !== 'undefined' ? globalThis : this);
