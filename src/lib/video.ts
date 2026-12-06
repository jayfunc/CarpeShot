const cache = new Map<string, HTMLVideoElement>();

export function getVideoEl(src: string): HTMLVideoElement {
  let element = cache.get(src);
  if (!element) {
    element = document.createElement("video");
    element.src = src;
    element.muted = true;
    element.loop = true;
    element.autoplay = true;
    element.playsInline = true;
    element.crossOrigin = "anonymous";
    element.setAttribute("data-carpeshot-video", "");
    element.play().catch(() => {});
    cache.set(src, element);
  }
  return element;
}

export function seekVideo(element: HTMLVideoElement, time: number): Promise<void> {
  if (!Number.isFinite(element.duration) || element.duration <= 0) return Promise.resolve();
  const target = Math.max(0, Math.min(time, element.duration - 0.03));
  if (Math.abs(element.currentTime - target) < 0.02 && element.readyState >= 2) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      element.removeEventListener("seeked", finish);
      resolve();
    };
    element.addEventListener("seeked", finish, { once: true });
    try {
      element.currentTime = target;
    } catch {
      finish();
      return;
    }
    setTimeout(finish, 250);
  });
}

export interface VideoInfo {
  width: number;
  height: number;
  poster: string;
}

export function loadVideoInfo(src: string): Promise<VideoInfo> {
  return new Promise((resolve, reject) => {
    const element = getVideoEl(src);
    const read = () => {
      const width = element.videoWidth;
      const height = element.videoHeight;
      if (!width || !height) {
        reject(new Error("Could not read the video"));
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (context) context.drawImage(element, 0, 0, width, height);
      resolve({ width, height, poster: canvas.toDataURL("image/jpeg", 0.9) });
    };
    if (element.readyState >= 2) {
      read();
      return;
    }
    const onLoaded = () => {
      element.removeEventListener("error", onError);
      read();
    };
    const onError = () => {
      element.removeEventListener("loadeddata", onLoaded);
      reject(new Error("Could not decode the video"));
    };
    element.addEventListener("loadeddata", onLoaded, { once: true });
    element.addEventListener("error", onError, { once: true });
  });
}
