# Kiến trúc AI Learning Hub

Cập nhật: 2026-10-28 · Mốc 8c. Tài liệu này giải thích **cách hệ thống được ghép**
và **vì sao chọn các ranh giới đó**, không thay thế `README.md` (hướng dẫn dùng)
hoặc `docs/API_CONTRACT.md` (hợp đồng endpoint).

## 1. Tổng quan

AI Learning Hub là một **Next.js App Router frontend hoàn chỉnh** chạy được ngay
với dữ liệu mock, đồng thời có tầng service để chuyển sang backend thật bằng
`NEXT_PUBLIC_USE_MOCK=false`.

```text
Trình duyệt
  │
  ├─ Next.js App Router ([locale]/(app))
  │    ├─ AppShell: sidebar, header, command palette, theme, footer
  │    ├─ RouteMessagesBoundary: nạp JSON bản dịch theo tuyến
  │    └─ Page (dynamic view): dashboard / library / video / advisor / ...
  │
  ├─ Client stores (Zustand): auth, study session, advisor draft, UI
  │
  ├─ Services (interface ổn định)
  │    ├─ Mock: src/services/mock/*  → DB trong bộ nhớ + seed cố định
  │    └─ HTTP: src/services/http/*  → REST backend thật
  │
  ├─ Tiện ích thuần: study clock, SM-2, judge, AI router, sanitize
  │
  └─ PWA: service worker chỉ cache shell/tĩnh, không cache API/trang riêng tư
```

Điểm cốt lõi: **UI không gọi DB trực tiếp**. Mọi thao tác đi qua service, nên
mock và backend thật dùng cùng component, cùng kiểu dữ liệu, cùng test.

## 2. Cây thư mục

```text
src/
  app/
    [locale]/
      (app)/                 # route sau đăng nhập, dùng AppShell
        dashboard/
        library/
        video/[id]/
        advisor/
        code/...
        flashcards/...
        ...
      login/, register/, forgot-password/
    layout.tsx, globals.css
  components/
    layout/                  # AppShell, sidebar, header, footer
    providers/               # theme, i18n, offline, route messages
    common/                  # skeleton, badge, dialog, markdown
    features/                # UI theo domain
    ui/                      # primitives (button, dialog, input...)
  services/
    index.ts                 # barrel (điểm cần tách trong tương lai)
    mock/                    # DB, seed, service giả lập
    http/                    # service gọi REST
    judge/                   # chấm code
  lib/                       # thuần: study-clock, sm2, router, sanitize...
  stores/                    # Zustand client state
  i18n/                      # cấu hình next-intl, route namespace
  messages/                  # vi.json, en.json (nguồn)
  middleware.ts              # auth cookie + CSP nonce + headers
public/
  messages/vi|en/*.json      # bản dịch tách theo tuyến (sinh tự động)
  offline.html, offline.js
  pdfjs/, sql-js/, sw.js
e2e/                         # Playwright
docs/                        # hợp đồng, hiệu năng, bảo mật, ảnh chụp
scripts/                     # split messages, seed demo, screenshots
```

## 3. Định tuyến và render

- `localePrefix: 'always'`: mọi URL có `/vi` hoặc `/en`; `/` chuyển về `/vi`.
- `src/app/[locale]/layout.tsx` đặt `dynamic = 'force-dynamic'` để CSP nonce
  được sinh lại mỗi request. Đây là ràng buộc bảo mật, không phải lựa chọn hiệu
  năng.
- `(app)/layout.tsx` bọc nội dung trong `RequireAuth` + `AppShell` +
  `RouteMessagesBoundary`.
- Chín route nặng dùng `next/dynamic(..., { ssr: false, loading })` để HTML đầu
  chỉ có shell + skeleton. View thật được tải ngay sau hydrate.
- Route công khai (`login`, `register`, `forgot-password`) không dùng AppShell
  đầy đủ nhưng vẫn dùng provider/theme/i18n.

Hệ quả đã biết: bảng `next build` ghi 100/101 kB First Load JS cho các route
động, nhưng tổng JS thực tế vẫn 592–621 kB transfer. Không được đọc con số bảng
build như tổng chi phí. Chi tiết: `docs/PERFORMANCE.md`.

## 4. Tầng service — ranh giới quan trọng nhất

### 4.1. Hợp đồng

`src/services/index.ts` export các interface/service ổn định. UI chỉ biết
`authService`, `studyService`, `aiService`, `codeService`... Không component nào
import `src/services/mock/db` trực tiếp.

Mỗi service có hai cài đặt:

| Chế độ | Chọn bởi | Hành vi |
|---|---|---|
| Mock | `NEXT_PUBLIC_USE_MOCK=true` (mặc định demo) | DB trong bộ nhớ, seed cố định, độ trễ giả lập |
| HTTP | `NEXT_PUBLIC_USE_MOCK=false` | `fetch` tới `NEXT_PUBLIC_API_URL`, cookie `httpOnly` |

### 4.2. Hệ quả và nợ kỹ thuật

Barrel `src/services/index.ts` re-export **toàn bộ** service và mock DB. Một
trang chỉ cần một hàm cũng kéo module graph lớn vào route chunk. Đây là nguyên
nhân chính khiến 32 route còn > 450 kB First Load JS.

Hướng xử lý đúng (chưa làm trong 8c):

1. Tách barrel theo domain (`services/study`, `services/ai`, ...).
2. Import trực tiếp thay vì `@/services`.
3. Tách mock DB khỏi service interface; chỉ nạp mock DB khi thật sự gọi.
4. Đo lại bằng `@next/bundle-analyzer`, không chỉ nhìn bảng build.

## 5. Mock DB và dữ liệu demo

`src/services/mock/db.ts` dựng DB trong bộ nhớ từ các mảng seed:

- người dùng, lớp, môn, tài liệu, video, câu hỏi FAQ;
- flashcard, quiz, roadmap, knowledge graph;
- code problem, test case, submission, essay;
- forum, group, notification, contribution;
- log AI mô phỏng 60 ngày/sinh viên;
- 12 bài nộp code mô phỏng cho sinh viên phụ.

Đặc điểm:

- **Seed cố định**: cùng seed ⇒ cùng dữ liệu; không random mỗi render.
- **Không ghi localStorage** cho DB mock; chỉ session demo nằm trong
  `sessionStorage`.
- **Reset demo** xoá storage của tab hiện tại rồi dựng lại DB.
- **Nhãn mô phỏng**: footer toàn app + `SimulatedDataBadge` ở dashboard/AI
  cost/evaluation; bài nộp mô phỏng có `simulated: true`.
- Script `npm run seed:demo` xuất snapshot kiểm tra được:
  `docs/perf/demo-seed.json` (13 sinh viên, 60 ngày log/sinh viên, 30 câu hỏi
  diễn đàn, 6 nhóm, 12 bài nộp).

## 6. Xác thực, phân quyền, phiên

- **Mock**: đăng nhập bằng mã sinh viên/cán bộ + mật khẩu demo; phiên lưu
  `sessionStorage` (không an toàn cho production).
- **HTTP**: cookie `httpOnly` + `credentials: 'include'`; 401 phát
  `SESSION_EXPIRED_EVENT` để xoá phiên và về trang đăng nhập.
- **Middleware**: kiểm tra cookie ở chế độ thật, gắn CSP + header bảo mật.
- **Client**: `<RequireAuth>` chặn route; `src/lib/permissions.ts` là nguồn quy
  tắc `can()/canAny()/canAll()`.
- **Giảng viên/admin**: menu và route riêng; API mock kiểm tra role và trả
  `FORBIDDEN` nếu sai.

## 7. Theo dõi thời gian học và chống gian lận

Trạng thái phiên học nằm trong `useStudySessionStore`; logic thuần nằm ở
`src/lib/study-clock.ts` và `segments.ts`.

Luồng:

```text
video/PDF hoạt động
  → use-study-tracker (1 giây/lần)
  → cộng segment đã xem (gộp đoạn, không cộng khi seek)
  → studyService.recordProgress
  → XP/streak/thống kê
```

Các luật được kiểm thử:

- chỉ tính khi tab đang mở và được chọn;
- phát hiện không tương tác → hộp thoại "Bạn còn đang học không?";
- fast-forward không tăng thời gian;
- hai tab dùng lock TTL, không cộng đôi;
- tab treo không được tính;
- hoàn thành video/PDF chỉ khi phủ ≥ 80%;
- ôn flashcard lặp trong cùng phiên không cộng điểm lần hai;
- nộp code trùng bị chặn;
- tự vote diễn đàn bị cấm.

Các luật này hiện được thực thi ở **tầng mock**. Production phải kiểm tra lại ở
server vì client có thể bị sửa.

## 8. AI cố vấn — đường ống tiết kiệm

`src/lib/ai-router.ts` quyết định nguồn trả lời theo thứ tự:

1. FAQ miễn phí;
2. cache câu hỏi đã có;
3. câu trả lời trên diễn đàn;
4. truy xuất tài liệu (top đoạn liên quan);
5. model nhỏ (tra cứu) hoặc model mạnh (suy luận) — **chỉ bước này tốn 1 lượt**.

UI hiển thị nhãn nguồn (`Từ FAQ`, `Từ tài liệu (model nhỏ)`, ...), trích dẫn mở
đúng trang/giây, quota theo ngày giờ Việt Nam. Khi hết lượt, nút gửi chuyển sang
chế độ miễn phí (chỉ tìm trong tài liệu/FAQ).

Luồng dữ liệu:

```text
ChatComposer
  → advisor store (draft)
  → aiService.streamMessage
  → mock router / HTTP POST
  → callback meta → token* → citation* → follow-up* → done
  → chat message + citation card + quota chip
```

## 9. Chấm code

- **JavaScript**: chạy thật trong Web Worker có giới hạn CPU/thời gian.
- **SQL**: `sql.js` (SQLite WASM) chạy trong worker; so kết quả theo thứ tự
  dòng/đa tập.
- **C/Java**: mô phỏng (demo), có nhãn rõ; không tuyên bố chấm thật.
- **Test ẩn**: input/expected/actual trả `null` cho sinh viên; chỉ hiện `*`.
- **Monaco**: tải sau khi người dùng chạm vùng soạn thảo; skeleton giữ chỗ để
  không nhảy layout.
- **Gợi ý/lời giải**: mở theo tầng, có xác nhận; AI chỉ chỉ lỗi + hướng sửa,
  không viết lại bài.

## 10. Đa ngôn ngữ và CSP

### 10.1. i18n theo tuyến

- Nguồn: `src/messages/vi.json`, `en.json` (51 namespace, ~3.600 khoá).
- Build sinh `public/messages/<locale>/<route>.json` bằng
  `scripts/split-messages.mjs`.
- `CORE_NAMESPACES` (23 namespace) luôn nạp vì xuất hiện trên mọi trang
  (sidebar, footer, launcher advisor, school, validation...).
- `RouteMessagesBoundary` nạp namespace của tuyến mới, merge với core, hiện
  `PageLoading` trong lúc chờ. Không còn màn hình trắng khi chuyển route.

### 10.2. CSP nonce

- `src/middleware.ts` sinh nonce mỗi request, gắn `x-nonce`.
- `script-src`: `'self' 'nonce-…' 'strict-dynamic' 'wasm-unsafe-eval'` + hash
  theme. Không có `'unsafe-inline'`/`'unsafe-eval'` cho script.
- `style-src` có `'unsafe-inline'` (Radix/Tailwind).
- `public/offline.html` dùng CSP tĩnh riêng, `script-src 'self'`, script ngoài
  `/offline.js`.
- Chi tiết/header thật: `docs/SECURITY_AUDIT.md` §2.

## 11. PWA và offline

- `public/sw.js` chỉ cache app shell, font, icon và tài nguyên tĩnh.
- Không cache API, trang sau đăng nhập, hay dữ liệu cá nhân.
- `offline.html` là fallback; retry bằng `/offline.js`.
- Đăng ký SW bị chặn trong lúc đo Lighthouse để số đo không bị nhiễu.

## 12. Kiểm thử

```text
Unit/component (Vitest + Testing Library)
  ├─ lib thuần: study-clock, segments, sm2, judge, ai-router, sanitize...
  ├─ service mock: quyền, quota, chấm, seed, chống gian lận
  └─ component: form, dialog, chat, flashcard, code result...

E2E (Playwright, production build, 1 worker)
  ├─ smoke, milestone2–6
  ├─ security-csp (6 test)
  ├─ accessibility/axe
  └─ milestone8c: đăng ký, hành trình sinh viên, teacher→admin, reset demo
```

Số liệu cuối và cách chạy: `TESTING.md`.

## 13. Quyết định kiến trúc có chủ đích

| Quyết định | Lý do | Đánh đổi |
|---|---|---|
| Mock service thay backend | Đồ án frontend chạy độc lập, demo tức thì | Không kiểm chứng được bảo mật/độ trễ thật |
| Route-level dynamic view | Giảm HTML/shell ban đầu, skeleton giữ CLS | Bảng build che chunk thật; LCP vẫn cao |
| CSP nonce + force-dynamic | Script không cần unsafe-inline | Mất khả năng static cache HTML |
| Tách message theo tuyến | Không nạp 3.600 khoá mỗi route | Thêm 1 request JSON và phải bảo trì map |
| Service barrel | API import ngắn, dễ đọc | Kéo mock DB vào route chunk — nợ hiệu năng lớn |
| Chống gian lận ở mock | Test được toàn bộ luồng không cần server | Không phải ranh giới bảo mật thật |
| 1 worker E2E | Tránh tranh CPU với Web Worker/Pomodoro | Chạy chậm hơn |

## 14. Tài liệu liên quan

- `README.md` — cài đặt, tài khoản demo, tính năng.
- `docs/API_CONTRACT.md` — 340 dòng hợp đồng endpoint.
- `docs/DATA_MODEL.md` — kiểu dữ liệu và quan hệ.
- `docs/PERFORMANCE.md` — Lighthouse, First Load JS, 32 route nặng.
- `docs/SECURITY_AUDIT.md` — CSP, audit, kế hoạch nâng cấp.
- `TESTING.md` — chiến lược và kết quả test.
- `DEMO_SCRIPT.md` — kịch bản trình diễn.
- `docs/KNOWN_LIMITATIONS.md` — giới hạn và việc backend cần làm.
