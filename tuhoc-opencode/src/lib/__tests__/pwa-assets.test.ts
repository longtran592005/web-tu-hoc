import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Mốc 8b.5 — PWA: manifest hợp lệ, icon tồn tại, service worker không cache
 * dữ liệu/trang cá nhân.
 */

const root = process.cwd();
const publicDir = join(root, 'public');

describe('PWA (Mốc 8b)', () => {
  it('manifest hợp lệ và có icon cài đặt', () => {
    const manifest = JSON.parse(readFileSync(join(publicDir, 'manifest.webmanifest'), 'utf8')) as {
      name: string;
      start_url: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };

    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toMatch(/^\/(vi|en)/);
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) {
      expect(existsSync(join(publicDir, icon.src))).toBe(true);
    }
  });

  it('service worker không cache trang sau đăng nhập hoặc API', () => {
    const sw = readFileSync(join(publicDir, 'sw.js'), 'utf8');

    expect(sw).toContain("const VERSION = 'alh-v2'");
    expect(sw).toContain('PUBLIC_NAV_PATHS');
    expect(sw).toContain('if (!isPublic)');
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    const allowlist = sw.slice(sw.indexOf('const PUBLIC_NAV_PATHS'), sw.indexOf('const PRECACHE_URLS'));
    expect(allowlist).not.toMatch(/dashboard|profile|notes|advisor|documents|code|quiz/);
    expect(sw).toContain("const OFFLINE_URL = '/offline.html'");
  });
});
