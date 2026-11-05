# Archie URL Sender

A Manifest V3 browser extension for collecting page links or image URLs and sending those URLs to Telegram.

---

## What it does

- Choose **Page link** to queue the active page URL.
- Choose **Image URLs** to collect image sources from the active page.
- Filter image URLs by minimum width and height.
- Preview image URLs before sending.
- Send selected or filtered URLs as Telegram text messages.
- Keep separate Telegram profiles for different bots, chats, and topics.
- Manage both URL types from one queue and one installed extension.

The extension sends URLs. It does not upload the image file itself.

---

## Installation

### Google Chrome, Brave, Edge, Opera
1. Clone or download this repository.
2. Navigate to `chrome://extensions/` (or `edge://extensions/`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select this repository's root folder.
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
