import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, httpRequest } from '../http-client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('http-client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('gửi credentials và bóc envelope { success, data }', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: true, data: { id: 'usr_1' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await http.get<{ id: string }>('/users/me');

    expect(result).toEqual({ id: 'usr_1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    });
  });

  it('gửi header X-Requested-With: XMLHttpRequest cho mọi phương thức POST/PUT/PATCH/DELETE (CSRF protection)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: true, data: { ok: true } }));
    vi.stubGlobal('fetch', fetchMock);

    await http.post('/admin/users/usr_1/lock', { reason: 'test' });
    await http.put('/admin/users/usr_1/role', { role: 'teacher' });
    await http.patch('/profile', { bio: 'hello' });
    await http.delete('/admin/users/usr_1');

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (let i = 0; i < 4; i++) {
      const [, init] = fetchMock.mock.calls[i] as [string, RequestInit];
      expect(init.headers).toMatchObject({
        'X-Requested-With': 'XMLHttpRequest',
      });
    }
  });

  it('ánh xạ 401 từ envelope lỗi thành AppError UNAUTHORIZED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Phiên đã hết hạn', status: 401 },
          },
          401,
        ),
      ),
    );

    await expect(httpRequest('/private')).rejects.toMatchObject({
      name: 'AppError',
      code: 'UNAUTHORIZED',
      status: 401,
      message: 'Phiên đã hết hạn',
    });
  });

  it('báo lỗi khi HTTP 200 nhưng envelope success=false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu sai', status: 422 },
          },
          200,
        ),
      ),
    );

    const request = http.post('/courses', { name: '' });

    await expect(request).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
    });
  });

  it('huỷ request và trả TIMEOUT khi quá thời gian chờ', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        });
      }),
    );

    const request = httpRequest('/slow', { timeoutMs: 10 });
    const assertion = expect(request).rejects.toMatchObject({
      name: 'AppError',
      code: 'TIMEOUT',
      status: 499,
    });
    await vi.advanceTimersByTimeAsync(20);

    await assertion;
  });

  it('chuyển lỗi mạng thành NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(http.get('/offline')).rejects.toMatchObject({
      name: 'AppError',
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });
});
