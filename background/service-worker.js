/**
 * Background service worker for Archie URL Sender (Manifest V3)
 * Handles Context Menus, Keyboard Shortcuts, Background Bulk Sending, and Notifications.
 */

if (typeof importScripts === 'function') {
  importScripts('../scripts/storage.js', '../scripts/telegram.js', '../scripts/archie-drop.js');
}

const CONTEXT_MENU_IDS = {
  PAGE_IMAGES: 'bis_scan_page',
  PAGE_LINK: 'bis_add_page_link',
  IMAGE: 'bis_add_image',
  LINK: 'bis_add_link',
  DROP_DIRECT: 'bis_send_archie_drop'
};

// Setup Context Menus
chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.DROP_DIRECT,
      title: 'Send directly to Archie Drop',
      contexts: ['link', 'image', 'video', 'page']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.PAGE_LINK,
      title: 'Queue this page link',
      contexts: ['page']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.PAGE_IMAGES,
      title: 'Collect image URLs from this page',
      contexts: ['page']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.IMAGE,
      title: 'Queue this image URL',
      contexts: ['image']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.LINK,
      title: 'Queue this linked image URL',
      contexts: ['link']
    });
  });

  await ImageStorage.updateBadge();
});

// Handle Context Menus
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_IDS.DROP_DIRECT) {
    const targetUrl = info.linkUrl || info.srcUrl || info.pageUrl || tab?.url;
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return;
    const status = await ArchieDropService.getStatus();
    if (!status.installed || !status.authenticated) {
      const errMsg = status.error || ArchieDropService.NOT_RUNNING_MSG;
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: status.installed ? 'Archie Drop Sign-In Required' : 'Archie Drop Not Running',
        message: errMsg
      });
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'ARCHIE_TOAST', ok: false, message: errMsg }).catch(() => {});
      }
      return;
    }
    const res = await ArchieDropService.sendUrls([targetUrl]);
    const msg = res.success ? (res.message || 'Queued in Archie Drop') : (res.error || ArchieDropService.NOT_RUNNING_MSG);
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'ARCHIE_TOAST', ok: res.success, message: msg }).catch(() => {});
    }
    if (!res.success) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'Archie Drop Error',
        message: msg
      });
    }
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_IDS.PAGE_LINK && tab?.url) {
    await ImageStorage.addImage({
      kind: 'link',
      url: tab.url,
      alt: tab.title || tab.url,
      pageTitle: tab.title || '',
      pageUrl: tab.url,
      format: 'LINK'
    });
  } else if (info.menuItemId === CONTEXT_MENU_IDS.IMAGE && info.srcUrl) {
    await handleAddSingleImage(info.srcUrl, tab?.title || 'Selected Image', tab?.url);
  } else if (info.menuItemId === CONTEXT_MENU_IDS.LINK && info.linkUrl) {
    await handleAddSingleImage(info.linkUrl, info.selectionText || tab?.title || 'Linked Image', tab?.url);
  } else if (info.menuItemId === CONTEXT_MENU_IDS.PAGE_IMAGES && tab?.id) {
    await scanTabImages(tab.id);
  }
});

// Handle Keyboard Shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'scan-current-tab') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await scanTabImages(tab.id);
    }
  }
});

async function handleAddSingleImage(url, title, pageUrl) {
  try {
    const result = await ImageStorage.addImage({
      url,
      alt: title,
      pageTitle: title,
      pageUrl: pageUrl || ''
    });

    const msg = result.isDuplicate
      ? 'This image is already in your Telegram queue.'
      : 'Image added to your Telegram queue!';

    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: result.isDuplicate ? 'Already in Queue' : 'Image URL Queued',
      message: msg
    });
  } catch (err) {
    console.error('Failed to add image from context action:', err);
  }
}

async function scanTabImages(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      files: ['scripts/image-extractor.js']
    });

    if (results && results[0] && Array.isArray(results[0].result)) {
      const images = results[0].result;
      const saveResult = await ImageStorage.addBulkImages(images);

      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'Image URLs Collected',
        message: `Found ${images.length} image URLs (${saveResult.added} new, ${saveResult.duplicates} existing).`
      });
    }
  } catch (err) {
    console.error('Failed to scan tab images:', err);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: 'Scan Error',
      message: `Could not scan images: ${err.message || 'Restricted page'}`
    });
  }
}

// Background Bulk Sending State
let isSending = false;
let abortSend = false;
let sendStatus = {
  active: false,
  title: '',
  currentIdx: 0,
  total: 0,
  successCount: 0,
  failCount: 0,
  currentUrl: ''
};

let keepAliveInterval = null;
function startKeepAlive() {
  if (keepAliveInterval) clearInterval(keepAliveInterval);
  keepAliveInterval = setInterval(() => {
    chrome.runtime.getPlatformInfo();
  }, 20000);
}
function stopKeepAlive() {
  if (keepAliveInterval) clearInterval(keepAliveInterval);
}

// Background Bulk Sending Runner
async function runBackgroundSend(targetIds, title, fallbackItems = []) {
  if (isSending) return;
  isSending = true;
  abortSend = false;
  let fatalError = '';

  const emitFinished = (aborted, errorMsg = '') => {
    chrome.runtime.sendMessage({
      type: 'BULK_SEND_FINISHED',
      status: sendStatus,
      aborted,
      error: errorMsg
    }).catch(() => {});
  };

  try {
    let profile = await ImageStorage.getActiveProfile();
    const useArchieDrop = ImageStorage.isArchieDropProfile(profile);

    if (useArchieDrop) {
      const status = await ArchieDropService.getStatus();
      if (!status.installed || !status.authenticated) {
        fatalError = status.error || ArchieDropService.NOT_RUNNING_MSG;
        sendStatus = { active: false, title: '', currentIdx: 0, total: 0, successCount: 0, failCount: 0, currentUrl: '' };
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon-128.png',
          title: status.installed ? 'Archie Drop Sign-In Required' : 'Archie Drop Not Running',
          message: fatalError
        });
        return;
      }
    } else if (!profile || !profile.botToken || !profile.chatId) {
      fatalError = 'Please set your Telegram Bot Token & Chat ID in settings first, or select Archie Drop (Local Box).';
      sendStatus = { active: false, title: '', currentIdx: 0, total: 0, successCount: 0, failCount: 0, currentUrl: '' };
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'Configuration Needed',
        message: fatalError
      });
      return;
    }

    // This extension queues URLs. Image entries stay image URLs and are not uploaded as files.
    profile = { ...profile, sendOnlyUrl: true };

    const idSet = new Set(Array.isArray(targetIds) ? targetIds : []);
    const images = await ImageStorage.getImages();
    let targetItems = images.filter(img => idSet.has(img.id));

    if (targetItems.length === 0 && Array.isArray(fallbackItems) && fallbackItems.length > 0) {
      targetItems = fallbackItems.filter(item => item && item.url);
    }

    if (targetItems.length === 0) {
      fatalError = 'No matching queued URLs found to send.';
      sendStatus = { active: false, title: '', currentIdx: 0, total: 0, successCount: 0, failCount: 0, currentUrl: '' };
      return;
    }

    sendStatus = {
      active: true,
      title: title || (useArchieDrop ? 'Sending to Archie Drop' : 'Sending URLs'),
      currentIdx: 0,
      total: targetItems.length,
      successCount: 0,
      failCount: 0,
      currentUrl: ''
    };

    startKeepAlive();

    if (useArchieDrop) {
      const BATCH_SIZE = 25;
      for (let i = 0; i < targetItems.length; i += BATCH_SIZE) {
        if (abortSend) break;
        const chunk = targetItems.slice(i, i + BATCH_SIZE);
        sendStatus.currentIdx = Math.min(i + chunk.length, targetItems.length);
        sendStatus.currentUrl = chunk.length === 1
          ? (chunk[0].alt || chunk[0].url)
          : `Archie Drop batch (${chunk.length} links)`;

        chrome.runtime.sendMessage({ type: 'BULK_SEND_PROGRESS', status: sendStatus }).catch(() => {});

        const result = await ArchieDropService.sendUrls(chunk.map(item => item.url));
        if (result.success) {
          for (const item of chunk) {
            if (item.id) await ImageStorage.markStatus(item.id, 'sent');
          }
          sendStatus.successCount += chunk.length;
        } else {
          fatalError = result.error || ArchieDropService.NOT_RUNNING_MSG;
          for (const item of chunk) {
            if (item.id) await ImageStorage.markStatus(item.id, 'failed', fatalError);
          }
          sendStatus.failCount += chunk.length;
          if (result.notInstalled) {
            abortSend = true;
            break;
          }
        }
      }
    } else if (profile.sendOnlyUrl && profile.sendMode === 'album' && targetItems.length > 1) {
      // Send bundled URLs in batches of 10 per message bubble
      for (let i = 0; i < targetItems.length; i += 10) {
        if (abortSend) break;
        const chunk = targetItems.slice(i, i + 10);
        sendStatus.currentIdx = Math.min(i + chunk.length, targetItems.length);
        sendStatus.currentUrl = `Bulk URLs batch (${chunk.length} links)`;

        chrome.runtime.sendMessage({ type: 'BULK_SEND_PROGRESS', status: sendStatus }).catch(() => {});

        const result = await TelegramService.sendUrlBatch(profile.botToken, profile.chatId, chunk, profile);
        if (result.success) {
          for (const item of chunk) {
            await ImageStorage.markStatus(item.id, 'sent');
          }
          sendStatus.successCount += chunk.length;
        } else {
          // Fallback to sending chunk individually if batch rejected
          for (const item of chunk) {
            if (abortSend) break;
            const singleRes = await TelegramService.sendSingleImage(profile.botToken, profile.chatId, item, profile);
            if (singleRes.success) {
              await ImageStorage.markStatus(item.id, 'sent');
              sendStatus.successCount++;
            } else {
              await ImageStorage.markStatus(item.id, 'failed', singleRes.error);
              sendStatus.failCount++;
            }
            await TelegramService.sleep(profile.delayMs || 600);
          }
        }

        if (i + 10 < targetItems.length && !abortSend) {
          await TelegramService.sleep(profile.delayMs || 600);
        }
      }
    } else if (profile.sendMode === 'album' && targetItems.length > 1) {
      // Send in batches of 10 photos per album
      for (let i = 0; i < targetItems.length; i += 10) {
        if (abortSend) break;
        const chunk = targetItems.slice(i, i + 10);
        sendStatus.currentIdx = Math.min(i + chunk.length, targetItems.length);
        sendStatus.currentUrl = `Album batch (${chunk.length} photos)`;

        chrome.runtime.sendMessage({ type: 'BULK_SEND_PROGRESS', status: sendStatus }).catch(() => {});

        const result = await TelegramService.sendMediaGroup(profile.botToken, profile.chatId, chunk, profile);
        if (result.success) {
          for (const item of chunk) {
            await ImageStorage.markStatus(item.id, 'sent');
          }
          sendStatus.successCount += chunk.length;
        } else {
          // Fallback to sending chunk individually if album rejected
          for (const item of chunk) {
            if (abortSend) break;
            const singleRes = await TelegramService.sendSingleImage(profile.botToken, profile.chatId, item, profile);
            if (singleRes.success) {
              await ImageStorage.markStatus(item.id, 'sent');
              sendStatus.successCount++;
            } else {
              await ImageStorage.markStatus(item.id, 'failed', singleRes.error);
              sendStatus.failCount++;
            }
            await TelegramService.sleep(profile.delayMs || 600);
          }
        }

        if (i + 10 < targetItems.length && !abortSend) {
          await TelegramService.sleep(profile.delayMs || 600);
        }
      }
    } else {
      // Send individually
      for (let i = 0; i < targetItems.length; i++) {
        if (abortSend) break;
        const item = targetItems[i];
        sendStatus.currentIdx = i + 1;
        sendStatus.currentUrl = item.alt || item.url;

        chrome.runtime.sendMessage({ type: 'BULK_SEND_PROGRESS', status: sendStatus }).catch(() => {});

        const result = await TelegramService.sendSingleImage(profile.botToken, profile.chatId, item, profile);

        if (result.success) {
          await ImageStorage.markStatus(item.id, 'sent');
          sendStatus.successCount++;
        } else {
          await ImageStorage.markStatus(item.id, 'failed', result.error);
          sendStatus.failCount++;
        }

        if (sendStatus.currentIdx < targetItems.length && !abortSend) {
          await TelegramService.sleep(profile.delayMs || 600);
        }
      }
    }
  } catch (err) {
    console.error('Error during bulk send:', err);
    fatalError = err?.message || 'Unexpected error during send.';
  } finally {
    isSending = false;
    sendStatus.active = false;
    stopKeepAlive();

    emitFinished(abortSend || Boolean(fatalError && sendStatus.successCount === 0), fatalError);

    if (sendStatus.total > 0) {
      const msg = fatalError && sendStatus.successCount === 0
        ? fatalError
        : abortSend
          ? `Queue paused (${sendStatus.successCount} sent, ${sendStatus.failCount} failed).`
          : `URL send complete: ${sendStatus.successCount} sent, ${sendStatus.failCount} failed.`;

      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'URL Send Finished',
        message: msg
      });
    }
  }
}

// Runtime message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === 'GET_ACTIVE_TAB') {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        sendResponse({ tab: tab || null });
      } else if (message.type === 'SCAN_ACTIVE_TAB') {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['scripts/image-extractor.js']
          });
          const images = (results && results[0] && Array.isArray(results[0].result)) ? results[0].result : [];
          sendResponse({ success: true, images, tab });
        } else {
          sendResponse({ success: false, error: 'No active tab found' });
        }
      } else if (message.type === 'UPDATE_BADGE') {
        await ImageStorage.updateBadge();
        sendResponse({ success: true });
      } else if (message.type === 'START_BULK_SEND') {
        if (!isSending) {
          runBackgroundSend(message.targetIds, message.title, message.items || []);
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: 'Already sending' });
        }
      } else if (message.type === 'STOP_BULK_SEND') {
        abortSend = true;
        sendResponse({ success: true });
      } else if (message.type === 'GET_SEND_STATUS') {
        sendResponse({ status: sendStatus });
      } else if (message.type === 'ARCHIE_DROP_STATUS') {
        sendResponse(await ArchieDropService.getStatus());
      } else if (message.type === 'ARCHIE_DROP_SEND') {
        const res = await ArchieDropService.sendUrls(
          message.urls || [message.url],
          message.category || ''
        );
        sendResponse({
          ok: res.success,
          message: res.success ? res.message : res.error
        });
      } else {
        sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  })();
  return true;
});
