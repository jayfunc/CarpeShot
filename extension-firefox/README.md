# CarpeShot Firefox extension

Captures the visible area of the current tab and opens it in the CarpeShot editor.

## Install (temporary, unpacked)

1. Edit `background.js` → `EDITOR_URL` to your editor URL.
2. Edit `manifest.json` → `host_permissions` to match that origin.
3. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select this folder's `manifest.json`.
4. Click the CarpeShot toolbar button on any page; the capture opens in a new editor tab.

Only the visible viewport is captured. The image is handed over through `localStorage` plus a `postMessage`, so no server is involved. For permanent installation, package and sign the extension through addons.mozilla.org.
