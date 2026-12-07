import { defineRouting } from 'next-intl/routing';

/**
 * Cấu hình định tuyến đa ngôn ngữ.
 * `localePrefix: 'always'` để mọi URL đều có tiền tố (/vi, /en) - ổn định cho SEO
 * và cho phép chuyển ngôn ngữ mà không mất ngữ cảnh trang.
 */
export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: 'vi',
  localePrefix: 'always',
});

export type AppLocale = (typeof routing.locales)[number];
