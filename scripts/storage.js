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

  function makeDefaultProfile(overrides = {}) {
    return {
      id: genId('profile_'),
      name: 'Default',
      botToken: '',
      chatId: '',
      topicId: '',
      ...DEFAULT_PROFILE_SETTINGS,
      ...overrides
    };
  }

  const ImageStorage = {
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
            captionFormat: p.messageFormat || 'title_and_url',
            sendMode: 'individual',
            sendAsDocument: false
          }));
        } else {
          profiles = [makeDefaultProfile()];
        }
        await chrome.storage.local.set({ [STORAGE_KEYS.PROFILES]: profiles });
        await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_PROFILE_ID]: profiles[0].id });
      } else {
        // Ensure all loaded profiles have latest default fields
        profiles = profiles.map(p => ({
          ...DEFAULT_PROFILE_SETTINGS,
          ...p
        }));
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
