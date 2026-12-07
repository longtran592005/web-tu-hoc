import { describe, expect, it } from 'vitest';
import { CORE_NAMESPACES, messagesForPath, routeKeyFromPathname } from '../route-messages';

const messages = {
  ...Object.fromEntries(CORE_NAMESPACES.map((key) => [key, { key }])),
  dashboard: { key: 'dashboard' },
  video: { key: 'video' },
  code: { key: 'code' },
  advisor: { key: 'advisor' },
  admin: { key: 'admin' },
  sharedUi: { key: 'sharedUi' },
};

describe('messagesForPath', () => {
  it('lấy đúng route key sau tiền tố locale', () => {
    expect(routeKeyFromPathname('/vi/dashboard')).toBe('dashboard');
    expect(routeKeyFromPathname('/en/video/doc_1')).toBe('video');
    expect(routeKeyFromPathname('/vi')).toBe('');
  });

  it('chỉ gửi namespace lõi + namespace của tuyến', () => {
    const filtered = messagesForPath(messages, '/vi/dashboard');
    expect(filtered).toHaveProperty('common');
    expect(filtered).toHaveProperty('nav');
    expect(filtered).toHaveProperty('dashboard');
    expect(filtered).not.toHaveProperty('admin');
    expect(filtered).not.toHaveProperty('sharedUi');
    expect(filtered).not.toHaveProperty('video');
  });

  it('tuyến chưa khai báo nhận toàn bộ messages (fallback an toàn)', () => {
    const filtered = messagesForPath(messages, '/vi/route-moi');
    expect(filtered).toBe(messages);
  });

  it('admin nhận namespace quản trị nhưng không nhận namespace code', () => {
    const filtered = messagesForPath(messages, '/vi/admin/ai');
    expect(filtered).toHaveProperty('admin');
    expect(filtered).toHaveProperty('sharedUi');
    expect(filtered).not.toHaveProperty('code');
  });
});
