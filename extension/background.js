const EDITOR_URL = "http://localhost:3000";

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.windowId) return;
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    const editor = await chrome.tabs.create({ url: EDITOR_URL });
    const listener = (tabId, info) => {
      if (tabId !== editor.id || info.status !== "complete") return;
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.scripting
        .executeScript({
          target: { tabId: editor.id },
          func: (image) => {
            try {
              localStorage.setItem("carpeshot:pending-capture", image);
            } catch {
              // localStorage can be unavailable; the message below may still land
            }
            window.postMessage({ type: "carpeshot:capture", dataUrl: image }, location.origin);
          },
          args: [dataUrl],
        })
        .catch((error) => console.error("CarpeShot:", error));
    };
    chrome.tabs.onUpdated.addListener(listener);
  } catch (error) {
    console.error("CarpeShot capture failed:", error);
  }
});
