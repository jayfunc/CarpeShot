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
  duration: number;
  poster: string;
}

/**
 * Recorded (MediaRecorder) WebM files report an infinite duration until the
 * element is seeked, so nudge it once to make the real length readable.
 */
export function resolveDuration(element: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(element.duration) && element.duration > 0) {
    return Promise.resolve(element.duration);
  }
  return new Promise((resolve) => {
    const done = () => {
      element.removeEventListener("durationchange", done);
      resolve(Number.isFinite(element.duration) ? element.duration : 0);
    };
    element.addEventListener("durationchange", done, { once: true });
    try {
      element.currentTime = Number.MAX_SAFE_INTEGER;
    } catch {
      done();
    }
    setTimeout(done, 400);
  });
}

export function loadVideoInfo(src: string): Promise<VideoInfo> {
  return new Promise((resolve, reject) => {
    const element = getVideoEl(src);
    const read = async () => {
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
      const poster = canvas.toDataURL("image/jpeg", 0.9);
      const duration = await resolveDuration(element);
      resolve({ width, height, duration, poster });
    };
    if (element.readyState >= 2) {
      void read().catch(reject);
      return;
    }
    const onLoaded = () => {
      element.removeEventListener("error", onError);
      void read().catch(reject);
    };
    const onError = () => {
      element.removeEventListener("loadeddata", onLoaded);
      reject(new Error("Could not decode the video"));
    };
    element.addEventListener("loadeddata", onLoaded, { once: true });
    element.addEventListener("error", onError, { once: true });
  });
}
