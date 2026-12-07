import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpRequest } from '../http-client';
import { SESSION_EXPIRED_EVENT } from '@/lib/constants';

/**
 * Mốc 8b.4 — phiên hết hạn: HTTP 401 phải phát sự kiện để UI xoá phiên.
 */
describe('xử lý phiên hết hạn', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('phát sự kiện SESSION_EXPIRED_EVENT khi backend trả 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Hết hạn' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);

    await expect(httpRequest('/private')).rejects.toMatchObject({ status: 401 });

    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });
});
