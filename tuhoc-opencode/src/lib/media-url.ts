import { DEFAULT_PAGE_SIZE } from './constants';

/**
 * Tiện ích nhận dạng link học liệu (YouTube, bài viết web) và tạo deep link.
 *
 * Tất cả đều là hàm thuần, không phụ thuộc mạng — phần lấy metadata thật nằm ở
 * service mock (`documentsService.previewYouTube` / `previewLink`).
 */

export interface ParsedYouTubeUrl {
  videoId?: string;
  /** Danh sách phát nếu URL chứa `list=` */
  playlistId?: string;
  /** Vị trí phát trong URL `t=90s` (nếu có) */
  startSeconds?: number;
}

/** Chuỗi 11 ký tự đặc trưng của videoId YouTube */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function parseStart(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(cleaned);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] ?? 0);
    const minutes = Number(match[2] ?? 0);
    const seconds = Number(match[3] ?? 0);
    return hours * 3600 + minutes * 60 + seconds;
  }
  const plain = Number(cleaned);
  return Number.isFinite(plain) && plain > 0 ? plain : undefined;
}

/**
 * Tách videoId (và playlistId) từ mọi dạng URL YouTube thường gặp:
 * `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`, `/live/`, `?list=`.
 */
export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeUrl | null {
  const value = rawUrl.trim();
  if (!value) return null;

  // Người dùng dán thẳng videoId
  if (YOUTUBE_ID.test(value)) return { videoId: value };

  let url: URL;
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
  const isYouTube = host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com';
  if (!isYouTube) return null;

  const playlistId = url.searchParams.get('list') ?? undefined;
  const startSeconds = parseStart(url.searchParams.get('t') ?? url.searchParams.get('start'));

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_ID.test(id) ? { videoId: id, playlistId, startSeconds } : null;
  }

  const videoParam = url.searchParams.get('v');
  if (videoParam && YOUTUBE_ID.test(videoParam)) {
    return { videoId: videoParam, playlistId, startSeconds };
  }

  const segments = url.pathname.split('/').filter(Boolean);
  const [kind, id] = segments;
  if ((kind === 'embed' || kind === 'shorts' || kind === 'live' || kind === 'v') && id && YOUTUBE_ID.test(id)) {
    return { videoId: id, playlistId, startSeconds };
  }

  // Hỗ trợ URL playlist thuần (/playlist?list=...)
  if (playlistId) {
    return { playlistId, startSeconds };
  }

  return null;
}

/** Ảnh thu nhỏ của video YouTube */
export function youTubeThumbnail(videoId: string, quality: 'default' | 'medium' | 'high' | 'max' = 'high'): string {
  const name = quality === 'max' ? 'maxresdefault' : quality === 'high' ? 'hqdefault' : quality === 'medium' ? 'mqdefault' : 'default';
  return `https://i.ytimg.com/vi/${videoId}/${name}.jpg`;
}

/** URL nhúng dùng cho trình phát IFrame (kèm các cờ cần thiết của YouTube IFrame API) */
export function youTubeEmbedUrl(videoId?: string, options: { startSeconds?: number; playlistId?: string } = {}): string {
  const params = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    origin: typeof window === 'undefined' ? '' : window.location.origin,
  });
  if (options.startSeconds && options.startSeconds > 0) params.set('start', String(Math.floor(options.startSeconds)));
  if (videoId) {
    if (options.playlistId) params.set('list', options.playlistId);
    return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
  }
  if (options.playlistId) {
    params.set('list', options.playlistId);
    return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
  }
  return '';
}

/** Deep link mở video tại đúng giây (mục 11.2) */
export function videoDeepLink(videoId: string, seconds?: number): string {
  if (!seconds || seconds <= 0) return `/video/${videoId}`;
  return `/video/${videoId}?t=${Math.max(1, Math.floor(seconds))}`;
}

/** Deep link mở tài liệu tại đúng trang */
export function documentDeepLink(documentId: string, page?: number): string {
  if (!page || page <= 1) return `/documents/${documentId}`;
  return `/documents/${documentId}?page=${Math.floor(page)}`;
}

/** Đọc tham số `?t=` (giây) từ URL */
export function parseTimeParam(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

/** Đọc tham số `?page=` */
export function parsePageParam(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

/** Tên miền hiển thị gọn cho tài liệu dạng bài viết web */
export function siteNameFromUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
    return url.hostname.replace(/^www\./, '');
  } catch {
    return 'Trang web';
  }
}

/** Loại tài liệu suy ra từ URL người dùng dán vào */
export function resourceTypeFromUrl(rawUrl: string): 'youtube' | 'video' | 'article' | 'link' | 'pdf' {
  const lower = rawUrl.toLowerCase().split('?')[0] ?? '';
  if (parseYouTubeUrl(rawUrl)) return 'youtube';
  if (/\.(mp4|webm|m4v)$/.test(lower)) return 'video';
  if (/\.pdf$/.test(lower)) return 'pdf';
  if (/^https?:\/\//.test(rawUrl.trim())) return 'article';
  return 'link';
}

/** Số mục mặc định mỗi trang khi phân trang học liệu */
export const LIBRARY_PAGE_SIZE = DEFAULT_PAGE_SIZE;
