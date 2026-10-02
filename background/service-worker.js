/**
 * Background Service Worker for Bulk Image Sender (Manifest V3)
 * Handles Context Menus, Keyboard Shortcuts, Background Bulk Sending, and Notifications.
 */

if (typeof importScripts === 'function') {
  importScripts('../scripts/storage.js', '../scripts/telegram.js');
}

const CONTEXT_MENU_IDS = {
  PAGE: 'bis_scan_page',
  IMAGE: 'bis_add_image',
  LINK: 'bis_add_link'
};

// Setup Context Menus
chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.PAGE,
      title: 'Scan all images on this page',
      contexts: ['page']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.IMAGE,
      title: 'Send this image to Telegram queue',
      contexts: ['image']
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_IDS.LINK,
      title: 'Grab linked image to Telegram queue',
      contexts: ['link']
    });
  });

  await ImageStorage.updateBadge();
});

// Handle Context Menus
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_IDS.IMAGE && info.srcUrl) {
    await handleAddSingleImage(info.srcUrl, tab?.title || 'Selected Image', tab?.url);
  } else if (info.menuItemId === CONTEXT_MENU_IDS.LINK && info.linkUrl) {
    await handleAddSingleImage(info.linkUrl, info.selectionText || tab?.title || 'Linked Image', tab?.url);
  } else if (info.menuItemId === CONTEXT_MENU_IDS.PAGE && tab?.id) {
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
      title: result.isDuplicate ? 'Already in Queue' : 'Image Saved!',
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
        title: 'Page Images Scanned',
        message: `Found ${images.length} images (${saveResult.added} new added, ${saveResult.duplicates} existing).`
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
async function runBackgroundSend(targetIds, title) {
  if (isSending) return;
  const profile = await ImageStorage.getActiveProfile();
  if (!profile || !profile.botToken || !profile.chatId) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: 'Configuration Needed',
      message: 'Please set your Telegram Bot Token & Chat ID in settings first.'
    });
    return;
  }

  const images = await ImageStorage.getImages();
  const targetItems = images.filter(img => targetIds.includes(img.id));

  if (targetItems.length === 0) return;

  isSending = true;
  abortSend = false;
  sendStatus = {
    active: true,
    title: title || 'Sending Images',
    currentIdx: 0,
    total: targetItems.length,
    successCount: 0,
    failCount: 0,
    currentUrl: ''
  };

  startKeepAlive();

  try {
    if (profile.sendOnlyUrl && profile.sendMode === 'album' && targetItems.length > 1) {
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
  } finally {
    isSending = false;
    sendStatus.active = false;
    stopKeepAlive();

    chrome.runtime.sendMessage({ type: 'BULK_SEND_FINISHED', status: sendStatus, aborted: abortSend }).catch(() => {});

    const msg = abortSend
      ? `Queue paused (${sendStatus.successCount} sent, ${sendStatus.failCount} failed).`
      : `Bulk image send complete: ${sendStatus.successCount} sent, ${sendStatus.failCount} failed.`;

    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: 'Image Send Finished',
      message: msg
    });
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
          runBackgroundSend(message.targetIds, message.title);
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: 'Already sending' });
        }
      } else if (message.type === 'STOP_BULK_SEND') {
        abortSend = true;
        sendResponse({ success: true });
      } else if (message.type === 'GET_SEND_STATUS') {
        sendResponse({ status: sendStatus });
      } else {
        sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  })();
  return true;
});
