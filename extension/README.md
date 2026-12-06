# CarpeShot Chrome extension

Captures the visible area of the current tab and opens it in the CarpeShot editor.

## Install (unpacked)

1. Edit `background.js` → `EDITOR_URL` to your editor URL.
2. Edit `manifest.json` → `host_permissions` to match that origin.
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select this folder.
4. Click the extension icon on any page; the capture opens in a new CarpeShot tab.

Only the visible viewport is captured (a Chrome limitation of `captureVisibleTab`). The image is handed over through `localStorage` plus a `postMessage`, so no server is involved.
