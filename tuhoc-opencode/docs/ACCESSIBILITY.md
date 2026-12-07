# Trợ năng — Mốc 8b

Cập nhật: 2026-10-27.

## 1. Kết quả kiểm tra

### axe-core trên production

`e2e/accessibility.spec.ts` chạy **8 test**, mỗi test kiểm tra một tổ hợp
ngôn ngữ × theme:

- Sinh viên: `/dashboard`, `/library`, `/video/doc_dsa_youtube_linkedlist`,
  `/advisor`, `/code/cp_c_01`.
- Quản trị: `/admin/ai`.
- Tổ hợp: `vi/light`, `vi/dark`, `en/light`, `en/dark`.
- Tổng cộng **24 lượt audit trang** (5 trang sinh viên × 4 + 1 trang quản trị × 4).

Kết quả cuối: **8/8 test pass, 0 vi phạm serious/critical**. Iframe YouTube được
loại khỏi audit vì DOM bên trong thuộc YouTube, không thể sửa trong ứng dụng;
phần iframe vẫn được kiểm tra tải thành công trong `security-csp.spec.ts`.

### Lighthouse Accessibility

**100/100** cho cả 6 trang × desktop/mobile (12 lượt). Xem bảng đầy đủ tại
`docs/PERFORMANCE.md`.

## 2. Các lỗi đã sửa trong 8b

| Khu vực | Vấn đề | Cách sửa |
|---|---|---|
| Header | Nút menu người dùng không có tên trên mobile | `aria-label` gồm chữ cái đầu + họ tên; thêm khoảng trắng giữa avatar và tên để `label-content-name-mismatch` không báo |
| Video | Tab chỉ có icon khi hẹp | Nhãn `sr-only xl:not-sr-only`, vẫn có tên truy cập ở mọi kích thước |
| Video | Timeline 16 px, chấm bookmark 12 px | Slider cao 24 px; nút bookmark 24 × 24 px, đặt tách khỏi vùng slider |
| Code | Heading nhảy cấp `h1 → h3` | Đổi các mục trong đề bài sang `h2` |
| Code | Cột thao tác của bảng test không có header | Thêm `<th scope="col">` với nhãn `sr-only` |
| Code | Monaco dùng theme VS Code, comment chỉ 4,2:1 | Theme riêng `alh-dark`/`alh-light`; comment dark `#8fbf7a` |
| Toast | Chữ success 4,25:1 trên nền xanh nhạt | Ghi đè màu chữ theo token `--success` |
| Library | Radix Tabs không có `TabsContent` sinh `aria-controls` sai | Thay bằng `ToggleGroup` cho tab phạm vi |
| Màu sắc | Một số token không đủ tương phản | Dark `--primary: 217 91% 68%`; light `--info: 199 90% 30%`, `--warning: 32 95% 28%`, `--muted-foreground: 220 13% 38%` |
| Trạng thái | Nguồn không khả dụng chỉ mờ bằng opacity | Thêm `line-through`, nhãn “không còn khả dụng”, `aria-disabled` |
| Trích dẫn | Nút nguồn không nêu số thứ tự | `aria-label` chứa `[n]` + tên nguồn |

## 3. Các yêu cầu trợ năng khác

- **Bàn phím:** skip link “Bỏ qua tới nội dung”, focus ring thống nhất
  `:focus-visible`, dialog/menu/tab của Radix, kéo-thả có `KeyboardSensor`,
  Monaco có `accessibilitySupport: 'auto'`. E2E đã dùng `Ctrl+K`, `Escape`,
  `Tab`/Enter trong các luồng chính.
- **ARIA live:** câu trả lời AI đang stream dùng `aria-live="polite"` +
  `aria-busy`; banner offline, đồng hồ phiên, trạng thái lưu bài giảng và thông
  báo Pomodoro cũng có live region.
- **Biểu đồ có bảng thay thế:** radar (placement/quiz), career fit, thời gian
  học dashboard có `<table class="sr-only">`; Admin AI có nút “Bảng dữ liệu thay
  thế” cho từng biểu đồ.
- **Không chỉ dùng màu:** trạng thái có icon + chữ + `aria-label`; badge dữ liệu
  mô phỏng có nhãn `sr-only`.
- **Giảm chuyển động:** tôn trọng `prefers-reduced-motion` và công tắc
  `reduced-motion` trong Cài đặt; CSS đặt animation/transition gần 0 và tắt
  smooth scroll.
- **Ngôn ngữ:** mọi chuỗi UI có vi/en; `lang` của tài liệu theo locale.

## 4. Kiểm tra thủ công còn lại

- Chưa chạy screen reader thật (NVDA/VoiceOver) trên toàn bộ luồng.
- Chưa kiểm tra zoom 400%/reflow trên thiết bị thật; axe không thay thế kiểm tra
  này.
- Nội dung iframe YouTube phụ thuộc bên thứ ba; chỉ iframe cha được kiểm soát.

## 5. Tệp bằng chứng

- `e2e/accessibility.spec.ts`
- `src/app/globals.css`
- `src/components/layout/user-menu.tsx`
- `src/components/features/video/learning-video-player.tsx`
- `src/components/features/video/video-side-panel.tsx`
- `src/components/features/code/code-statement-panel.tsx`
- `src/components/features/code/test-result-table.tsx`
- `src/components/features/code/code-editor-inner.tsx`
- `src/components/features/dashboard/study-time-chart.tsx`
- `src/components/common/__tests__/robustness-states.test.tsx`
