/**
 * Nạp YouTube IFrame Player API một lần và dùng chung cho toàn ứng dụng.
 *
 * Yêu cầu mốc 2: dùng YouTube IFrame API (không nhúng thẻ <iframe> thô) để có thể
 * điều khiển play/pause/seek/rate và đọc thời gian phát thực tế.
 */

interface YouTubePlayerLike {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoLoadedFraction?: () => number;
  destroy: () => void;
}

interface YouTubeApiLike {
  Player: new (
    element: HTMLElement | string,
    options: Record<string, unknown>,
  ) => YouTubePlayerLike;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; BUFFERING: number; CUED: number; UNSTARTED: number };
}

declare global {
  interface Window {
    YT?: YouTubeApiLike;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YouTubeApiLike> | null = null;

/** Nạp API; ném lỗi nếu quá thời gian chờ hoặc mạng chặn (để trình phát chuyển sang chế độ minh hoạ). */
export function loadYouTubeApi(timeoutMs: number): Promise<YouTubeApiLike> {
  if (typeof window === 'undefined') return Promise.reject(new Error('youtube-api:no-window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YouTubeApiLike>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      apiPromise = null;
      reject(new Error('youtube-api:timeout'));
    }, timeoutMs);

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const api = window.YT;
      if (!api?.Player) {
        apiPromise = null;
        reject(new Error('youtube-api:missing-player'));
        return;
      }
      resolve(api);
    };

    if (!document.querySelector('script[data-alh-youtube-api]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.alhYoutubeApi = 'true';
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        apiPromise = null;
        reject(new Error('youtube-api:load-failed'));
      };
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}

export type { YouTubeApiLike, YouTubePlayerLike };
