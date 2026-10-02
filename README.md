# Bulk Image Sender to Telegram

A powerful, privacy-first browser extension (Manifest V3) that extracts all images from your active webpage, lets you filter by image dimensions using interactive sliders, and dispatches selected photos directly to Telegram (individually or as albums).

---

## Key Features

- **DOM Image Extraction**: Automatically scans and extracts images from `<img>` tags, `srcset`, `<picture>`, CSS background images, and direct image links.
- **Interactive Dimension Sliders**:
  - Drag the **Min Width** and **Min Height** sliders in real time to filter out thumbnails, tracking pixels, or icons.
  - Quick preset buttons: `All`, `>100px`, `>400px`, `>1080px (HD)`, and `Reset`.
- **Visual Image Gallery**:
  - Responsive thumbnail cards with resolution badges (e.g. `1920 × 1080`), format indicators (`JPG`, `PNG`, `WEBP`, `SVG`), and delivery status.
  - Lightbox zoom modal for full-resolution preview.
- **Selective & Bulk Dispatch**:
  - One-click "Select Filtered", "Select All Visible", or manual checkbox selection.
  - Send individual photos, or batch photos into Telegram media albums (up to 10 photos per message).
- **Multi-Profile Telegram Routing**:
  - Support for multiple Telegram bots, destination chats/channels, and forum supergroup topics (`message_thread_id`).
  - Switch target profiles seamlessly from the popup toolbar.
- **Full Dashboard & Manager**:
  - Full-page manager tab (`manager.html`) with bulk URL import, queue filtering, and profile configuration.
- **Background Execution**:
  - Long dispatch queues run reliably in the background service worker with progress notifications.

---

## Installation

### Google Chrome, Brave, Edge, Opera
1. Clone or download this repository.
2. Navigate to `chrome://extensions/` (or `edge://extensions/`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select the `bulk-image-sender` root folder.
6. Pin the extension to your toolbar.

---

## Telegram Setup

### 1. Create a Bot
1. In Telegram, open a chat with [@BotFather](https://t.me/BotFather).
2. Send `/newbot` and follow the prompts to choose a name and username (e.g. `MyImageSenderBot`).
3. Copy the HTTP API token provided by BotFather (format: `123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ`).

### 2. Obtain Your Chat ID & Topic ID
1. Open a chat with your new bot and click **START** or send `/start`.
2. Find your Chat ID:
   - **Personal / Saved Messages:** Message [@userinfobot](https://t.me/userinfobot) to get your numeric ID.
   - **Group / Supergroup:** Add your bot to the group and use the group ID (e.g., `-100123456789`).
   - **Channel:** Add your bot as an admin and use `@yourchannelname`.
3. **Optional Topic ID:** Fill in if sending to a specific Telegram Forum Topic.

### 3. Save Profile in the Extension
1. Click the extension icon in your browser toolbar.
2. Click the gear icon to open **Telegram Profiles**.
3. Paste your Bot Token and Chat ID.
4. Click **Test Connection** and **Save Profile**.

---

## License
MIT License.
