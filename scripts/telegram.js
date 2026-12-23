/**
 * Telegram Bot API service for Archie URL Sender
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

      let baseCaption = '';
      switch (format) {
        case 'none':
          baseCaption = '';
          break;
        case 'title_only':
          baseCaption = cleanTitle ? `${cleanTitle} ${dims}`.trim() : dims;
          break;
        case 'url_only':
          baseCaption = cleanUrl;
          break;
        case 'title_and_url':
        default:
          if (cleanTitle && cleanTitle.toLowerCase() !== cleanUrl.toLowerCase()) {
            baseCaption = `${cleanTitle} ${dims}\n${cleanUrl}`.trim();
          } else {
            baseCaption = `${dims}\n${cleanUrl}`.trim();
          }
          break;
      }

      // In sendOnlyUrl mode, if format was none but URL exists, use cleanUrl as the base
      if (!baseCaption && settings.sendOnlyUrl && cleanUrl) {
        baseCaption = cleanUrl;
      }

      const rawPrefix = settings.prefixText != null ? String(settings.prefixText) : '';
      const rawPostfix = settings.postfixText != null ? String(settings.postfixText) : '';
      const prefix = rawPrefix.replace(/\\n/g, '\n');
      const postfix = rawPostfix.replace(/\\n/g, '\n');

      if (!baseCaption && !prefix && !postfix) {
        return '';
      }

      let result = baseCaption;

      if (prefix) {
        if (result) {
          const needsSpace = !prefix.endsWith(' ') && !prefix.endsWith('\n') && !result.startsWith(' ') && !result.startsWith('\n');
          result = `${prefix}${needsSpace ? ' ' : ''}${result}`;
        } else {
          result = prefix;
        }
      }

      if (postfix) {
        if (result) {
          const needsSpace = !result.endsWith(' ') && !result.endsWith('\n') && !postfix.startsWith(' ') && !postfix.startsWith('\n');
          result = `${result}${needsSpace ? ' ' : ''}${postfix}`;
        } else {
          result = postfix;
        }
      }

      return result.trim();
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
      const testText = `*Archie URL Sender connected*\n\nYour bot (@${meResult.bot.username || botName}) is linked${topicNote}. Selected URLs will be sent here.`;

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
        const text = this.formatCaption(imageItem, settings) || imageUrl;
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
      const sendAsDoc = Boolean(settings.sendAsDocument) || isSvg;

      const endpoint = sendAsDoc ? 'sendDocument' : 'sendPhoto';
      const payloadKey = sendAsDoc ? 'document' : 'photo';

      const payload = {
        chat_id: cleanChatId,
        [payloadKey]: imageUrl,
        disable_notification: Boolean(settings.silentNotification)
      };

      if (caption) {
        payload.caption = caption.substring(0, 1024); // Telegram caption limit
      }

      const threadId = settings.topicId ? parseInt(String(settings.topicId).trim(), 10) : null;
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
          // If sendPhoto failed because Telegram couldn't fetch directly,
          // try fallback to sending as document
          if (endpoint === 'sendPhoto' && !sendAsDoc) {
            return await this.sendSingleImage(botToken, chatId, imageItem, { ...settings, sendAsDocument: true });
          }

          let errDesc = data.description || 'Telegram API rejected image';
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
        const entry = {
          type: 'photo',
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

    /**
     * Split items into the fewest possible text-message chunks that fit within
     * Telegram's 4096-character sendMessage limit without truncating any URL.
     */
    chunkUrlBatches(imageItems, settings = {}, maxChars = 4000) {
      if (!Array.isArray(imageItems) || imageItems.length === 0) return [];
      const format = settings.captionFormat || 'title_and_url';
      const separator = (format === 'url_only' || format === 'none') ? '\n' : '\n\n';
      const sepLen = separator.length;

      const chunks = [];
      let currentChunk = [];
      let currentLen = 0;

      for (const item of imageItems) {
        const line = this.formatCaption(item, settings) || item.url || '';
        if (!line) continue;
        const addedLen = currentChunk.length === 0 ? line.length : sepLen + line.length;

        if (currentChunk.length > 0 && currentLen + addedLen > maxChars) {
          chunks.push(currentChunk);
          currentChunk = [item];
          currentLen = line.length;
        } else {
          currentChunk.push(item);
          currentLen += addedLen;
        }
      }

      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
      }
      return chunks;
    },

    /**
     * Send multiple URLs bundled into a single text message bubble
     */
    async sendUrlBatch(botToken, chatId, imageItems, settings = {}) {
      const cleanToken = (botToken || '').trim();
      const cleanChatId = (chatId || '').trim();

      if (!cleanToken || !cleanChatId) {
        return { success: false, error: 'Missing Bot Token or Chat ID in settings.' };
      }

      if (!imageItems || imageItems.length === 0) {
        return { success: false, error: 'No items to send.' };
      }

      const format = settings.captionFormat || 'title_and_url';
      const lines = imageItems.map(item => {
        const cap = this.formatCaption(item, settings);
        return cap || item.url;
      }).filter(Boolean);

      const separator = (format === 'url_only' || format === 'none') ? '\n' : '\n\n';
      const text = lines.join(separator);

      const payload = {
        chat_id: cleanChatId,
        text: text.substring(0, 4096),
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
            messageId: data.result.message_id,
            count: imageItems.length
          };
        } else {
          let errDesc = data.description || 'Telegram API rejected batch message';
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

    sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }
  };

  root.TelegramService = TelegramService;
})(typeof globalThis !== 'undefined' ? globalThis : this);
