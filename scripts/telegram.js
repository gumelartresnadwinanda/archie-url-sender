/**
 * Telegram Bot API Service for Bulk Image Sender
 * Supports sending photos via sendPhoto, sending albums via sendMediaGroup,
 * document fallback via sendDocument, connection testing, and rate limiting.
 */

(function (root) {
  const TelegramService = {
    validateToken(token) {
      if (!token || typeof token !== 'string') return false;
      return /^\d{8,12}:[A-Za-z0-9_-]{30,50}$/.test(token.trim());
    },

    validateChatId(chatId) {
      if (!chatId) return false;
      const str = String(chatId).trim();
      return /^(-?\d+|@[a-zA-Z0-9_]{5,})$/.test(str);
    },

    formatCaption(imageItem, settings = {}) {
      const format = settings.captionFormat || 'title_and_url';
      const cleanUrl = imageItem.url || '';
      const cleanTitle = (imageItem.alt || imageItem.title || imageItem.pageTitle || '').trim();
      const dims = (imageItem.width && imageItem.height) ? `[${imageItem.width}×${imageItem.height}]` : '';

      switch (format) {
        case 'none':
          return '';
        case 'title_only':
          return cleanTitle ? `${cleanTitle} ${dims}`.trim() : dims;
        case 'url_only':
          return cleanUrl;
        case 'title_and_url':
        default:
          if (cleanTitle && cleanTitle.toLowerCase() !== cleanUrl.toLowerCase()) {
            return `${cleanTitle} ${dims}\n${cleanUrl}`.trim();
          }
          return `${dims}\n${cleanUrl}`.trim();
      }
    },

    async getMe(botToken) {
      const cleanToken = (botToken || '').trim();
      if (!cleanToken) {
        return { success: false, error: 'Bot Token is required' };
      }

      try {
        const response = await fetch(`https://api.telegram.org/bot${cleanToken}/getMe`, {
          method: 'GET'
        });
        const data = await response.json();

        if (data.ok) {
          return { success: true, bot: data.result };
        } else {
          return { success: false, error: data.description || 'Invalid Bot Token' };
        }
      } catch (err) {
        return { success: false, error: `Network error: ${err.message || err}` };
      }
    },

    async testConnection(botToken, chatId, topicId = null) {
      const cleanToken = (botToken || '').trim();
      const cleanChatId = (chatId || '').trim();

      if (!cleanToken) return { success: false, error: 'Bot token cannot be empty.' };
      if (!cleanChatId) return { success: false, error: 'Chat ID cannot be empty.' };

      // Verify token
      const meResult = await this.getMe(cleanToken);
      if (!meResult.success) {
        return { success: false, error: `Bot Token check failed: ${meResult.error}` };
      }

      const botName = meResult.bot.first_name || meResult.bot.username || 'Bot';
      const topicNote = topicId ? ` (Topic ID: ${topicId})` : '';
      const testText = `*Bulk Image Sender connected!*\n\nYour bot (@${meResult.bot.username || botName}) is successfully linked${topicNote}. Selected images will be delivered here directly.`;

      const payload = {
        chat_id: cleanChatId,
        text: testText,
        parse_mode: 'Markdown'
      };

      const threadId = topicId ? parseInt(String(topicId).trim(), 10) : null;
      if (threadId && !isNaN(threadId)) {
        payload.message_thread_id = threadId;
      }

      try {
        const response = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (data.ok) {
          return {
            success: true,
            botUsername: meResult.bot.username,
            botName: botName,
            messageId: data.result.message_id
          };
        } else {
          let hint = '';
          if (data.description && data.description.includes('chat not found')) {
            hint = ' Hint: Have you started a chat with this bot first in Telegram? Press /start with your bot.';
          } else if (data.description && (data.description.includes('message thread not found') || data.description.includes('TOPIC_ID_INVALID'))) {
            hint = ' Hint: The specified Topic ID does not exist in this supergroup.';
          } else if (data.description && data.description.includes('Forbidden: bot was blocked')) {
            hint = ' Hint: Unblock the bot in Telegram and try again.';
          }
          return { success: false, error: `${data.description || 'Failed to send message.'}${hint}` };
        }
      } catch (err) {
        return { success: false, error: `Network error sending message: ${err.message || err}` };
      }
    },

    /**
     * Send a single image to Telegram using sendPhoto (with fallback to sendDocument for SVGs or unhandled formats)
     */
    async sendSingleImage(botToken, chatId, imageItem, settings = {}) {
      const cleanToken = (botToken || '').trim();
      const cleanChatId = (chatId || '').trim();

      if (!cleanToken || !cleanChatId) {
        return { success: false, error: 'Missing Bot Token or Chat ID in settings.' };
      }

      const imageUrl = imageItem.url;
      if (!imageUrl) {
        return { success: false, error: 'Empty image URL.' };
      }

      // If sendOnlyUrl is enabled, send as clean text message containing the URL / caption
      if (settings.sendOnlyUrl) {
        let textUrl = imageUrl;
        if (imageUrl.startsWith('blob:') && imageItem.pageUrl) {
          textUrl = imageItem.pageUrl;
        }
        const text = this.formatCaption({ ...imageItem, url: textUrl }, settings) || textUrl;
        const payload = {
          chat_id: cleanChatId,
          text: text,
          disable_notification: Boolean(settings.silentNotification)
        };

        if (settings.disableLinkPreview) {
          payload.disable_web_page_preview = true;
          payload.link_preview_options = { is_disabled: true };
        }

        const threadId = settings.topicId ? parseInt(String(settings.topicId).trim(), 10) : null;
        if (threadId && !isNaN(threadId)) {
          payload.message_thread_id = threadId;
        }

        try {
          const response = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });

          const data = await response.json();
          if (data.ok) {
            return {
              success: true,
              messageId: data.result.message_id
            };
          } else {
            let errDesc = data.description || 'Telegram API rejected message';
            if (data.parameters && data.parameters.retry_after) {
              errDesc += ` (Rate limited. Retry after ${data.parameters.retry_after}s)`;
            }
            return {
              success: false,
              error: errDesc,
              retryAfter: data.parameters?.retry_after
            };
          }
        } catch (err) {
          return {
            success: false,
            error: `Network error: ${err.message || err}`
          };
        }
      }

      const caption = this.formatCaption(imageItem, settings);
      const isSvg = (imageItem.format === 'SVG' || imageUrl.toLowerCase().includes('.svg'));
      const isVideo = (imageItem.type === 'video' || imageUrl.startsWith('blob:') || /\.(mp4|webm|mov|m4v|mkv|ogv|avi)(\?.*)?$/i.test(imageUrl));
      const sendAsDoc = Boolean(settings.sendAsDocument) || isSvg;

      let endpoint = 'sendPhoto';
      let payloadKey = 'photo';

      if (sendAsDoc) {
        endpoint = 'sendDocument';
        payloadKey = 'document';
      } else if (isVideo) {
        endpoint = 'sendVideo';
        payloadKey = 'video';
      }

      const threadId = settings.topicId ? parseInt(String(settings.topicId).trim(), 10) : null;

      // For local in-memory blob: and data: URLs, upload raw bytes using FormData
      if (imageUrl.startsWith('blob:') || imageUrl.startsWith('data:')) {
        try {
          const res = await fetch(imageUrl);
          const blobData = await res.blob();

          const formData = new FormData();
          formData.append('chat_id', cleanChatId);
          if (threadId && !isNaN(threadId)) {
            formData.append('message_thread_id', threadId);
          }
          if (settings.silentNotification) {
            formData.append('disable_notification', 'true');
          }
          if (caption) {
            formData.append('caption', caption.substring(0, 1024));
          }

          const mime = blobData.type || (isVideo ? 'video/mp4' : 'image/jpeg');
          const ext = isVideo ? (mime.includes('webm') ? 'webm' : 'mp4') : (mime.includes('png') ? 'png' : 'jpg');
          const filename = `media_${Date.now()}.${ext}`;

          formData.append(payloadKey, blobData, filename);

          const response = await fetch(`https://api.telegram.org/bot${cleanToken}/${endpoint}`, {
            method: 'POST',
            body: formData
          });

          const data = await response.json();
          if (data.ok) {
            return {
              success: true,
              messageId: data.result.message_id
            };
          } else {
            if ((endpoint === 'sendPhoto' || endpoint === 'sendVideo') && !sendAsDoc) {
              return await this.sendSingleImage(botToken, chatId, imageItem, { ...settings, sendAsDocument: true });
            }
            return {
              success: false,
              error: data.description || 'Telegram API rejected media upload'
            };
          }
        } catch (err) {
          // If blob cannot be read directly (e.g. MediaSource buffer or revoked), fallback to poster
          if (imageItem.poster && imageItem.poster !== imageUrl) {
            return await this.sendSingleImage(botToken, chatId, { ...imageItem, url: imageItem.poster, type: 'image' }, settings);
          }
          return {
            success: false,
            error: `Could not process blob video: ${err.message || err}`
          };
        }
      }

      const payload = {
        chat_id: cleanChatId,
        [payloadKey]: imageUrl,
        disable_notification: Boolean(settings.silentNotification)
      };

      if (caption) {
        payload.caption = caption.substring(0, 1024); // Telegram caption limit
      }

      if (threadId && !isNaN(threadId)) {
        payload.message_thread_id = threadId;
      }

      try {
        const response = await fetch(`https://api.telegram.org/bot${cleanToken}/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (data.ok) {
          return {
            success: true,
            messageId: data.result.message_id
          };
        } else {
          // If sendPhoto or sendVideo failed because Telegram couldn't fetch directly,
          // try fallback to sending as document or standard text message
          if ((endpoint === 'sendPhoto' || endpoint === 'sendVideo') && !sendAsDoc) {
            return await this.sendSingleImage(botToken, chatId, imageItem, { ...settings, sendAsDocument: true });
          }

          let errDesc = data.description || 'Telegram API rejected media';
          if (data.parameters && data.parameters.retry_after) {
            errDesc += ` (Rate limited. Retry after ${data.parameters.retry_after}s)`;
          }
          return {
            success: false,
            error: errDesc,
            retryAfter: data.parameters?.retry_after
          };
        }
      } catch (err) {
        return {
          success: false,
          error: `Network error: ${err.message || err}`
        };
      }
    },

    /**
     * Send multiple images as a media group (album) - up to 10 photos per group
     */
    async sendMediaGroup(botToken, chatId, imageItems, settings = {}) {
      const cleanToken = (botToken || '').trim();
      const cleanChatId = (chatId || '').trim();

      if (!cleanToken || !cleanChatId) {
        return { success: false, error: 'Missing Bot Token or Chat ID in settings.' };
      }

      const media = imageItems.slice(0, 10).map((item, index) => {
        const isVideo = (item.type === 'video' || /\.(mp4|webm|mov|m4v|mkv|ogv|avi)(\?.*)?$/i.test(item.url || ''));
        const entry = {
          type: isVideo ? 'video' : 'photo',
          media: item.url
        };
        // Add caption only to first item in album
        if (index === 0) {
          const cap = this.formatCaption(item, settings);
          if (cap) entry.caption = cap.substring(0, 1024);
        }
        return entry;
      });

      const payload = {
        chat_id: cleanChatId,
        media: media,
        disable_notification: Boolean(settings.silentNotification)
      };

      const threadId = settings.topicId ? parseInt(String(settings.topicId).trim(), 10) : null;
      if (threadId && !isNaN(threadId)) {
        payload.message_thread_id = threadId;
      }

      try {
        const response = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMediaGroup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (data.ok) {
          return { success: true, count: data.result.length };
        } else {
          return { success: false, error: data.description || 'Failed to send album' };
        }
      } catch (err) {
        return { success: false, error: `Network error: ${err.message || err}` };
      }
    },

    sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }
  };

  root.TelegramService = TelegramService;
})(typeof globalThis !== 'undefined' ? globalThis : this);
