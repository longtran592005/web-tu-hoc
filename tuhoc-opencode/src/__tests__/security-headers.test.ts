import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, THEME_INIT_SCRIPT_HASH } from '@/lib/security-headers';

describe('Content Security Policy (CSP) Header Unit Tests', () => {
  const dummyNonce = 'test-nonce-12345';
  const csp = buildContentSecurityPolicy(dummyNonce);

  it('contains strict baseline directives', () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('enforces nonce and strict-dynamic on script-src', () => {
    expect(csp).toContain(`'nonce-${dummyNonce}'`);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain(THEME_INIT_SCRIPT_HASH);
  });

  it('allows wasm-unsafe-eval for sql.js without unsafe-inline or unsafe-eval in production', () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      const prodCsp = buildContentSecurityPolicy(dummyNonce);
      const scriptSrc = /(?:^|;\s*)script-src ([^;]+)/.exec(prodCsp)?.[1] ?? '';

      // Must allow wasm for sql.js (WebAssembly)
      expect(scriptSrc).toContain("'wasm-unsafe-eval'");
      // Must NOT allow unsafe-inline or unsafe-eval for scripts in production
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(scriptSrc).not.toContain("'unsafe-eval'");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
    }
  });

  it('allows inline styles for CSS and component transitions', () => {
    const styleSrc = /(?:^|;\s*)style-src ([^;]+)/.exec(csp)?.[1] ?? '';
    expect(styleSrc).toContain("'self'");
    expect(styleSrc).toContain("'unsafe-inline'");
  });

  it('allows YouTube embed in frame-src', () => {
    const frameSrc = /(?:^|;\s*)frame-src ([^;]+)/.exec(csp)?.[1] ?? '';
    expect(frameSrc).toContain('https://www.youtube.com');
    expect(frameSrc).toContain('https://www.youtube-nocookie.com');
  });

  it('allows workers and child frames from self and blob for Monaco and PDF.js', () => {
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("child-src 'self' blob:");
  });
});
