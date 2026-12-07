import { env } from '@/lib/env';
import { SESSION_EXPIRED_EVENT } from '@/lib/constants';
import { AppError, mapHttpStatusToCode, normalizeError } from '@/lib/errors';
import type { ApiEnvelope } from '@/types';

/**
 * HTTP client dùng khi NEXT_PUBLIC_USE_MOCK=false.
 *
 * Quy ước bảo mật: token KHÔNG được lưu trong JavaScript.
 * Ở chế độ thật, backend đặt httpOnly cookie và client chỉ cần `credentials: 'include'`.
 */

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  /** Query string dạng object, tự động bỏ các giá trị rỗng */
  query?: Record<string, string | number | boolean | undefined | null | string[]>;
  body?: unknown;
  /** Thời gian chờ tối đa (ms) */
  timeoutMs?: number;
  /** Bỏ qua việc bóc tách envelope { success, data } */
  raw?: boolean;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/** Báo cho tầng UI khi phiên backend hết hạn (không bắn từ chính trang login). */
function notifySessionExpired(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.includes('/login')) return;
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  let base: string;
  if (path.startsWith('http')) {
    base = path;
  } else if (typeof window === 'undefined') {
    // Phía server (SSR / Server Component / Node.js runtime): fetch bắt buộc phải có URL tuyệt đối (protocol + domain)
    const envRecord = process.env as Record<string, string | undefined>;
    const serverBaseUrl = (
      envRecord['INTERNAL_API_URL'] ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'http://localhost:8080'
    ).replace(/\/$/, '');
    const cleanPath = path.startsWith('/api/v1') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
    base = `${serverBaseUrl}${cleanPath}`;
  } else if (
    !env.apiUrl ||
    env.apiUrl.startsWith('/') ||
    env.apiUrl.includes('localhost') ||
    env.apiUrl.includes('127.0.0.1')
  ) {
    // Trong trình duyệt ở môi trường cục bộ: dùng route tương đối /api/v1 qua Next.js rewrite
    // để đồng nhất cookie phiên bất kể truy cập qua localhost hay 127.0.0.1 hoặc IP LAN.
    const cleanPath = path.startsWith('/api/v1') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
    base = cleanPath;
  } else {
    base = `${env.apiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }
  if (!query) return base;
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, String(item)));
    } else {
      params.append(key, String(value));
    }
  });
  const queryString = params.toString();
  return queryString ? `${base}?${queryString}` : base;
}

async function parseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  if (response.status === 204) return null;
  if (contentType.includes('application/json')) {
    return response.json().catch(() => null);
  }
  return response.text().catch(() => null);
}

export async function httpRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { query, body, timeoutMs = DEFAULT_TIMEOUT_MS, raw, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  try {
    const response = await fetch(buildUrl(path, query), {
      ...rest,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(isFormData ? {} : body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(headers as Record<string, string> | undefined),
      },
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });

    const payload = await parseBody(response);

    if (!response.ok) {
      const isAuthProbe = path.includes('/auth/me');
      if (response.status === 401 && !isAuthProbe && !path.includes('/auth/login')) {
        notifySessionExpired();
      }
      const errorPayload =
        payload && typeof payload === 'object' && 'error' in payload
          ? (payload as ApiEnvelope<unknown>).error
          : undefined;
      const rawCode = errorPayload?.code;
      const errorCode: AppError['code'] =
        response.status === 501 || rawCode === 'STUB_ENDPOINT' || rawCode === 'NOT_IMPLEMENTED'
          ? 'NOT_IMPLEMENTED'
          : rawCode
            ? (rawCode as AppError['code'])
            : mapHttpStatusToCode(response.status);

      let msg = errorPayload?.message;
      if (!msg) {
        if (response.status === 401) {
          msg = 'Mã đăng nhập hoặc mật khẩu không chính xác.';
        } else if (response.status === 423) {
          const unlockSec = (errorPayload?.details as Record<string, unknown> | undefined)?.unlock_in_seconds;
          const mins = typeof unlockSec === 'number' ? Math.ceil(unlockSec / 60) : 15;
          msg = `Tài khoản tạm thời bị khóa. Vui lòng thử lại sau ${mins} phút.`;
        } else if (response.status === 429) {
          msg = 'Quá nhiều lần thử. Vui lòng chờ giây lát rồi thử lại.';
        } else if (response.status === 501) {
          msg = 'Tính năng đang phát triển.';
        } else if (response.status >= 500) {
          msg = 'Máy chủ gặp sự cố (mã 500). Vui lòng thử lại sau ít phút.';
        } else {
          msg = `Yêu cầu thất bại (HTTP ${response.status}).`;
        }
      }

      if (process.env.NODE_ENV !== 'production' && !isAuthProbe) {
        const reqId = response.headers.get('X-Request-ID') || (errorPayload?.details as Record<string, unknown> | undefined)?.requestId;
        console.warn(`[HTTP ${response.status}] ${path} code=${errorCode} reqId=${reqId || 'N/A'}`);
      }

      throw new AppError(
        errorCode,
        msg,
        response.status,
        errorPayload?.details,
      );
    }

    if (raw) return payload as T;

    // Hỗ trợ cả hai dạng: { success, data } và dữ liệu thô.
    // Envelope lỗi có thể không có `data`, nên phải kiểm tra `success` trước.
    if (payload && typeof payload === 'object' && 'success' in payload) {
      const envelope = payload as ApiEnvelope<T>;
      if (!envelope.success) {
        const isAuthProbe = path.includes('/auth/me');
        if (envelope.error?.status === 401 && !isAuthProbe && !path.includes('/auth/login')) {
          notifySessionExpired();
        }
        const rawCode = envelope.error?.code;
        const errorCode: AppError['code'] =
          envelope.error?.status === 501 || rawCode === 'STUB_ENDPOINT' || rawCode === 'NOT_IMPLEMENTED'
            ? 'NOT_IMPLEMENTED'
            : (rawCode as AppError['code']) ?? 'UNKNOWN';
        throw new AppError(
          errorCode,
          envelope.error?.message ?? (envelope.error?.status === 501 ? 'Tính năng đang phát triển.' : 'Yêu cầu thất bại.'),
          envelope.error?.status ?? 400,
          envelope.error?.details,
        );
      }
      if ('data' in envelope) return envelope.data;
    }

    return payload as T;
  } catch (error) {
    throw normalizeError(error);
  } finally {
    clearTimeout(timer);
  }
}

export const http = {
  get: <T>(path: string, options?: RequestOptions) => httpRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    httpRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    httpRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    httpRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: RequestOptions) => httpRequest<T>(path, { ...options, method: 'DELETE' }),
};

export const httpClient = http;

/**
 * Gửi dữ liệu khi rời trang (heartbeat cuối) - dùng sendBeacon để không bị chặn.
 * Trả về false nếu trình duyệt không hỗ trợ.
 */
export function sendBeacon(path: string, payload: unknown): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return false;
  const url = buildUrl(path);
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  return navigator.sendBeacon(url, blob);
}

export function getApiUrl(path: string, query?: RequestOptions['query']): string {
  return buildUrl(path, query);
}
