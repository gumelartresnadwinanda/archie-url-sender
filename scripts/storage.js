/**
 * Storage management for the Archie URL Sender Chrome extension.
 * Works across Service Worker, Popup, and Manager page contexts.
 */

(function (root) {
  const STORAGE_KEYS = {
    IMAGES: 'bis_images',
    PROFILES: 'bis_profiles',
    ACTIVE_PROFILE_ID: 'bis_active_profile_id',
    SLIDER_PREFS: 'bis_slider_prefs'
  };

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

      const newImage = {
        id: item.id || genId('img_'),
        kind: item.kind === 'link' ? 'link' : 'image',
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

    async addBulkImages(items) {
      if (!items || !items.length) return { added: 0, duplicates: 0, items: [] };
      const images = await this.getImages();
      const existingMap = new Set(images.map(img => img.url.toLowerCase()));

      let addedCount = 0;
      let duplicateCount = 0;
      const newItems = [];

      for (const raw of items) {
        if (!raw || !raw.url) continue;
        const cleanUrl = raw.url.trim();
        if (existingMap.has(cleanUrl.toLowerCase())) {
          duplicateCount++;
          continue;
        }

        const newImg = {
          id: raw.id || genId('img_'),
          kind: raw.kind === 'link' ? 'link' : 'image',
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
        existingMap.add(cleanUrl.toLowerCase());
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
