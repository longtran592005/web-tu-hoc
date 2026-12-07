# PWA — Mốc 8b

Cập nhật: 2026-10-27.

## 1. Manifest

`public/manifest.webmanifest`:

- `name` / `short_name`: AI Learning Hub
- `id`: `/`, `start_url`: `/vi`, `scope`: `/`
- `display`: `standalone` (fallback `minimal-ui`, `browser`)
- `background_color`: `#f6f8fc`, `theme_color`: `#2563eb`
- icon: `/icons/icon.svg` (any) và `/icons/icon-maskable.svg` (maskable)
- shortcut: Tổng quan, Trang cá nhân, Cài đặt
- `prefer_related_applications: false`

Manifest được phục vụ với `Cache-Control: public, max-age=86400`; service worker
có `Service-Worker-Allowed: /` và `Cache-Control: no-cache, no-store`.

## 2. Service worker

`public/sw.js`, phiên bản `alh-v2`:

- Chỉ xử lý `GET` cùng origin; bỏ qua `/api/*`, payload RSC (`RSC: 1` hoặc
  `_rsc`).
- **Trang công khai** (chỉ `/vi`, `/en`, login/register/forgot-password) mới
  được cache điều hướng; khi offline dùng bản cache hoặc `offline.html`.
- **Trang sau đăng nhập** (dashboard, profile, notes, advisor, documents, code,
  quiz…) là network-only, không đọc/ghi page cache.
- `_next/static/*` và `/icons/*` dùng cache-first.
- Precache chỉ gồm `offline.html`, manifest và 2 icon.
- Không cache API, không cache dữ liệu cá nhân, không cache nội dung bài làm.

Kiểm thử `src/lib/__tests__/pwa-assets.test.ts` — **2 test pass**:
manifest/icon hợp lệ; service worker không cache trang sau đăng nhập hoặc API.

## 3. Đăng ký và khả năng cài đặt

`PwaRegister` chỉ đăng ký `/sw.js` ở production và khi trình duyệt hỗ trợ.
Trạng thái thực tế trên Chromium (Playwright + CDP) sau build cuối, lưu tại
`docs/perf/pwa-check.json`:

```json
{
  "url": "http://localhost:3000/vi/login",
  "manifestUrl": "http://localhost:3000/manifest.webmanifest",
  "manifestErrors": [],
  "installabilityErrors": [],
  "serviceWorker": {
    "scope": "http://localhost:3000/",
    "active": "http://localhost:3000/sw.js",
    "state": "activated"
  },
  "caches": {
    "alh-v2-static": [
      "http://localhost:3000/offline.html",
      "http://localhost:3000/manifest.webmanifest",
      "http://localhost:3000/icons/icon.svg",
      "http://localhost:3000/icons/icon-maskable.svg"
    ]
  }
}
```

Vậy ứng dụng **đủ điều kiện cài đặt trên Chromium** (manifest hợp lệ, service
worker active, không có lỗi installability) và Cache Storage chỉ chứa tài nguyên
công khai, không có trang sau đăng nhập hay dữ liệu cá nhân.

## 4. Tồn đọng

- Icon hiện chỉ là SVG; Chromium chấp nhận nhưng iOS/Safari nên có thêm PNG
  180×180, 192×192, 512×512 để hiển thị home screen ổn định.
- Chưa triển khai push notification (chỉ có handler `notificationclick` dự
  phòng).
- Chưa kiểm tra cài đặt trên thiết bị Android/iOS thật; mới kiểm tra Chromium
  desktop headless.
- Không có offline mutation queue cho mọi thao tác; chỉ heartbeat học tập được
  xếp hàng.

## 5. Tệp bằng chứng

- `public/manifest.webmanifest`
- `public/sw.js`
- `public/offline.html`
- `src/components/providers/pwa-register.tsx`
- `src/lib/__tests__/pwa-assets.test.ts`
- `docs/perf/pwa-check.json` (manifest, installability, service worker, cache)
- `docs/perf/security-headers.txt` (header của manifest/sw)
