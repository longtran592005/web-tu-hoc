# Độ bền vững — Mốc 8b

Cập nhật: 2026-10-27.

## 1. Ranh giới lỗi

| Lớp | Tệp | Hành vi |
|---|---|---|
| Toàn cục | `src/app/global-error.tsx` | Lưới an toàn khi root layout/provider lỗi; hiển thị thông báo, nút thử lại, không dùng next-intl |
| Theo locale/route | `src/app/[locale]/error.tsx` | Bắt lỗi segment, hiện thông điệp + thử lại + về trang chủ |
| Widget client | `src/components/common/error-boundary.tsx` | Một widget lỗi không làm trắng cả trang; hiển thị `ErrorState` và nút thử lại |
| 404 | `src/app/not-found.tsx`, `src/app/[locale]/not-found.tsx` | Trang không tìm thấy theo ngôn ngữ |
| Ngoại tuyến | `public/offline.html` + service worker | Trang fallback khi mất mạng |

`ErrorBoundary` được kiểm thử bằng một widget cố tình ném lỗi: hiển thị
`role="alert"`, nội dung lỗi và nút “Tải lại trang”.

## 2. Mất mạng

- `OfflineProvider` theo dõi `online`/`offline`, hiện banner `role="status"`
  + `aria-live="polite"` và không chặn nội dung.
- Heartbeat học tập được xếp hàng khi offline, tự đồng bộ khi có mạng lại; có
  nút đồng bộ thủ công kèm số mục đang chờ.
- Service worker: trang công khai có cache/fallback; trang sau đăng nhập và
  `/api/*` là network-only, không ghi Cache Storage.

Test: `src/components/providers/__tests__/offline-provider.test.tsx` — **1 test**
xác nhận banner xuất hiện khi `navigator.onLine = false`.

## 3. Phiên hết hạn

- `http-client` phát `SESSION_EXPIRED_EVENT` khi gặp HTTP 401 (trừ trang login).
- `SessionExpiryListener` xoá phiên cục bộ, hiện toast và chuyển về `/login`;
  không giữ dữ liệu tài khoản cũ.
- Đăng xuất thủ công xoá cả bộ nhớ và `sessionStorage`.

Test: `src/services/__tests__/session-expiry.test.ts` — **1 test** xác nhận sự
kiện được phát đúng một lần; test cách ly dữ liệu xác nhận logout xoá phiên.

## 4. Trạng thái rỗng / lỗi / đang tải

- `EmptyState`: tiêu đề, mô tả, hành động, icon.
- `ErrorState`: `role="alert"`, thông điệp thân thiện, nút thử lại.
- `CardSkeleton`, `ListSkeleton`, `StatsSkeleton`, `PageLoading`,
  `DashboardSkeleton`: `aria-busy="true"` cho vùng đang tải.
- Các view nặng dùng `PageLoading` trong lúc tải chunk, sau đó thay bằng nội
  dung thật.
- Query lỗi/rỗng được hiển thị qua `ErrorState`/`EmptyState`, không để trang
  trắng.

Test: `src/components/common/__tests__/robustness-states.test.tsx` — **3 test**
cho `ErrorBoundary`, `EmptyState`, `PageLoading` (đã thêm trong 8b).

## 5. Kiểm tra tổng hợp

- Axe và Lighthouse chạy trên production, không có lỗi serious/critical.
- CSP smoke test xác nhận các widget nặng vẫn hoạt động khi có header bảo mật.
- Full E2E chạy 1 worker để tránh tranh CPU với Web Worker chấm code; xem mục 6
  trong báo cáo tổng kết.

## 6. Tồn đọng

- Chưa có retry exponential backoff cho mọi query; một số nơi dùng nút thử lại
  thủ công.
- Chưa có trang lỗi riêng cho từng route con ngoài segment locale.
- Chưa kiểm thử tự động tình huống mất mạng giữa lúc đang chấm code.

## 7. Tệp bằng chứng

- `src/app/global-error.tsx`, `src/app/[locale]/error.tsx`
- `src/components/common/error-boundary.tsx`, `error-state.tsx`, `empty-state.tsx`, `skeletons.tsx`
- `src/components/providers/offline-provider.tsx`
- `src/components/layout/session-expiry-listener.tsx`
- `src/components/common/__tests__/robustness-states.test.tsx`
- `src/components/providers/__tests__/offline-provider.test.tsx`
- `src/services/__tests__/session-expiry.test.ts`
