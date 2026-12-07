# Kiểm thử — Mốc 8c

Cập nhật: 2026-10-28. Mọi số liệu dưới đây là kết quả chạy thật trên máy phát
triển, không phải ước lượng.

## 1. Kim tự tháp kiểm thử

```text
        Playwright E2E (53 test, 11 tệp, production build, 1 worker)
       ─────────────────────────────────────────────────────────────
      axe accessibility (8 tổ hợp) · CSP (6) · hành trình 8c (4)
     ─────────────────────────────────────────────────────────────
        Vitest + Testing Library (93 tệp, 1.007 test)
       ─────────────────────────────────────────────────────────────
   Thuần (lib) · mock service · component · hợp đồng dữ liệu
```

Mục tiêu phân tầng:

- **Thuần**: thuật toán không phụ thuộc React/DOM (study clock, SM-2, judge,
  AI router, sanitize, format).
- **Mock service**: quyền, quota, seed, chống gian lận, chấm code.
- **Component**: form/dialog/chat/flashcard với Testing Library.
- **E2E**: luồng người dùng thật trên production build, dữ liệu mock.

## 2. Lệnh chạy

```bash
npm run lint          # ESLint
npm run typecheck     # tsc --noEmit
npm test              # Vitest run
npm run test:e2e      # Playwright; cần build + server
npm run seed:demo     # kiểm tra seed demo, xuất docs/perf/demo-seed.json
npm run screenshots   # 40 ảnh vào docs/screenshots/
```

Playwright mặc định dùng production build (`next start`), mock
`NEXT_PUBLIC_USE_MOCK=true`, **1 worker** (`E2E_WORKERS` để override), retries
= 0 khi không đặt `CI`.

## 3. Kết quả Vitest

Lần chạy cuối: `docs/perf/vitest-after-8c.log`.

| Chỉ số | Kết quả |
|---|---:|
| Tệp test | **93 / 93 pass** |
| Test | **1.007 / 1.007 pass** |
| Thời gian | 128,5 s |
| Lỗi | 0 |

Các nhóm đáng chú ý:

- `src/lib/__tests__/study-clock.test.ts` — fake timer cho vòng lặp 1 giây,
  tab ẩn/mất focus, idle, hai tab, fast-forward.
- `src/services/mock/__tests__/anti-cheat-integration.test.ts` — **7/7 test**
  phủ: tua nhanh, đoạn xem lặp, tab treo, hai tab/lock TTL, ôn flashcard lặp,
  nộp code trùng, tự vote.
- `src/services/__tests__/student-data-isolation.test.ts` — không lộ test ẩn,
  lời giải, lịch sử của người khác.
- `src/services/mock/__tests__/teacher-analytics.test.ts` — nhãn dữ liệu mô
  phỏng, lọc lớp, xu hướng.
- `src/components/common/__tests__/markdown-xss.test.tsx` — 3 payload XSS.
- `src/components/common/__tests__/simulated-data-badge.test.tsx` — nhãn mô
  phỏng hiển thị đúng.

## 4. Kết quả E2E — 3 lần liên tiếp

Chạy `npx playwright test --workers=1 --reporter=line`, không retry, cùng một
production server. Log:

| Lần | Log | Kết quả | Thời gian | Flaky |
|---:|---|---|---:|---:|
| 1 | `docs/perf/e2e-run1-8c.log` | **53/53 pass** | 6,4 phút | 0 |
| 2 | `docs/perf/e2e-run2-8c.log` | **53/53 pass** | 6,4 phút | 0 |
| 3 | `docs/perf/e2e-run3-8c.log` | **53/53 pass** | 8,0 phút | 0 |

**Flaky count: 0** — không có test nào fail rồi pass lại trong cùng một lần
chạy (retries = 0); cả ba lần đều pass toàn bộ.

> Ghi chú lịch sử: trong quá trình làm 8c, các lần chạy thử nghiệm từng bộc lộ
> ba lỗi test/chuyển trang: `milestone2` bị facade YouTube chặn click “Ghi nhớ
> tại đây”, `milestone5` mất click “Làm bài” dưới tải chậm, và trang 403 và
> admin render nhãn `forbidden.title` sau khi tách message. Đã sửa test
> (`evaluate(el => el.click())`, handler hộp thoại idle) và nạp namespace
> `forbidden` cho tuyến teacher/admin. Ba lần trong bảng trên là ba lần **sau
> khi sửa**, trên build `build-after-8c-5`.

Các tệp E2E (11):

```text
accessibility.spec.ts      # axe: vi/en × light/dark × sinh viên/admin
security-csp.spec.ts       # 6 test header/CSP/nonce/YouTube/Monaco/PDF
milestone2.spec.ts         # video, ghi nhớ, bài giảng, thống kê
milestone3.spec.ts         # AI FAQ, tài liệu, trích dẫn, panel video
milestone4.spec.ts         # flashcard, quiz, placement, roadmap, graph
milestone5.spec.ts         # SQL/JS/C/Java, tự luận, gợi ý
milestone6.spec.ts         # forum, group, contribution, notes, calendar
milestone7b.spec.ts        # cổng giảng viên, ticket → FAQ
milestone7c.spec.ts        # admin, CSV, đánh giá RAG, tắt AI code
milestone8c.spec.ts        # đăng ký, hành trình, teacher→admin, reset
smoke.spec.ts              # chuyển hướng, đăng nhập, nav
```

### 4.1. Bốn kịch bản 8c

1. **Đăng ký mã sinh viên mới**: `2600999` → tự suy ra `DH15-CNTT` → vào
   dashboard; không có `MISSING_MESSAGE`.
2. **Hành trình sinh viên đầy đủ**:
   - thêm link YouTube → mở video;
   - tạo điểm ghi nhớ tại 132 giây;
   - AI: FAQ miễn phí → tài liệu tốn 1 lượt → hỏi lại dùng cache, quota không
     đổi;
   - ôn flashcard → kết thúc phiên;
   - giải code C `cp_c_01` → Đã đạt 3/3;
   - xem XP/chuỗi ngày;
   - đăng câu hỏi diễn đàn.
3. **Giảng viên → quản trị**: đăng nhập `GV0219`, xem tổng quan lớp, đổi vai
   trò demo sang admin, thấy badge mô phỏng, mở quản lý người dùng thấy
   `2300273`.
4. **Đặt lại dữ liệu demo**: đặt `localStorage` giả, bấm reset trong Cài đặt →
   xác nhận → storage bị xoá, DB mock trở về seed.

## 5. Accessibility (axe)

`e2e/accessibility.spec.ts` chạy **8 tổ hợp**:

- vai trò: sinh viên, quản trị;
- ngôn ngữ: vi, en;
- theme: light, dark.

Kết quả: **8/8 pass**, **24 audit**, **0 serious/critical**. Các vi phạm
`minor/moderate` (nếu có) được ghi trong output axe, không chặn build.

## 6. CSP/header

`e2e/security-csp.spec.ts`: **6/6 pass**:

1. header bảo mật + script-src không `unsafe-inline`/`unsafe-eval`;
2. `offline.html` CSP tĩnh, script ngoài, không nonce;
3. nonce mới mỗi request, không đóng băng SSG (đối chiếu nonce HTML thủ công,
   ghi ở `docs/perf/csp-headers-after-8c.txt`);
4. YouTube iframe;
5. Monaco + sql.js/WASM;
6. PDF.js worker + text layer.

Header thật và phân tích: `docs/SECURITY_AUDIT.md` §2.

## 7. Hợp đồng API và dữ liệu

Script quét hợp đồng (đã chạy trong quá trình 8b/8c):

| Chỉ số | Kết quả |
|---|---:|
| Tệp service được quét | 28 |
| Lời gọi HTTP | 319 |
| Endpoint duy nhất | 316 |
| Endpoint thiếu dòng tài liệu | **0** |
| Dòng trong `docs/API_CONTRACT.md` | 340 |
| Dòng chỉ có trong tài liệu | 24 |

## 8. Seed demo

`npm run seed:demo` — log `docs/perf/seed-demo-8c.log`, snapshot
`docs/perf/demo-seed.json`:

| Dữ liệu | Số lượng |
|---|---:|
| Sinh viên | 13 |
| Lớp | DH12, DH13, DH14, DH15 |
| Log AI | 2.302 |
| Ngày log / sinh viên | 60 |
| Câu hỏi diễn đàn | 30 |
| Câu trả lời | 16 |
| Nhóm | 6 |
| Bài nộp code mô phỏng | 12 |

Script kiểm tra: đủ 60 ngày liên tiếp, mỗi ngày có ít nhất một log, đủ 4 lớp,
không có bài nộp của tài khoản chính.

## 9. Lighthouse mobile

Quy trình hợp lệ:

- production build, đăng nhập trước;
- `serviceWorkers: 'block'` + xoá Cache Storage + HTTP cache;
- `disableStorageReset: true`, `skipAboutBlank: true`;
- 4× CPU, Slow 4G.

Kết quả 8c (chi tiết `docs/PERFORMANCE.md` §2):

| Tuyến | Performance | TBT | LCP | CLS |
|---|---:|---:|---:|---:|
| Dashboard | 0,43 → 0,45 | 6.377 → 3.427 ms | 10,06 → 8,98 s | 0,0007 |
| Video | 0,31 → 0,44 | 45.678 → 3.949 ms | 10,28 → 9,04 s | 0,169 → **0,064** |
| Code | 0,42 → 0,45 | 11.337 → 3.189 ms | 10,03 → 7,92 s | 0,0007 |
| Advisor | 0,44 → 0,44 | 5.613 → 4.060 ms | 9,28 → 7,95 s | 0,0007 |

Không tuyên bố điểm cao: LCP vẫn 7,9–9,0 s. Báo cáo cũ có `total-byte-weight`
8–13 KiB là không hợp lệ và đã bị loại.

## 10. Ảnh chụp

`npm run screenshots` sinh **40 ảnh** vào `docs/screenshots/`:

- 4 bộ: desktop-light, desktop-dark, mobile-light, mobile-dark;
- 8 trang sinh viên + teacher + admin;
- chỉ mục `docs/screenshots/index.json`.

Ảnh là minh chứng giao diện, không phải golden snapshot.

## 11. Việc chưa làm / giới hạn

- **Không có backend thật**: E2E và Lighthouse đo mock trong trình duyệt; số
  liệu không đại diện cho độ trễ mạng production.
- **Không có CI**: các lệnh trên chạy thủ công. Khi lên CI nên chạy lint +
  typecheck + Vitest + E2E 1 worker, cache Playwright browser.
- **Không có test tải đồng thời** (k6/Artillery); chỉ có test 1 worker và các
  test hai tab ở tầng mock.
- **Không có visual regression**: ảnh chụp chỉ để xem, không so pixel.
- **Audit còn 3 Critical/6 High**, tất cả fix là major; xem
  `docs/SECURITY_AUDIT.md`.
