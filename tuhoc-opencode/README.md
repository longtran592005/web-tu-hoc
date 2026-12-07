# AI Learning Hub — Nền tảng học tập cá nhân hoá cho sinh viên CNTT

> Đồ án tốt nghiệp — **Mốc 8c hoàn thành**. Ứng dụng **frontend hoàn chỉnh** chạy
> được ngay bằng dữ liệu giả lập (mock), không cần backend, đồng thời có sẵn tầng
> dịch vụ để chuyển sang backend thật chỉ bằng một biến môi trường.

Điểm nhấn của đồ án:

- **Theo dõi thời gian học thực tế** cho video (YouTube/HTML5) và tài liệu PDF: chỉ tính khi
  tab đang mở và được chọn, phát hiện không tương tác, **chống gian lận** (gộp đoạn đã xem,
  tua lại không tăng thời gian, chỉ cho "Hoàn thành" khi bao phủ ≥ 80%).
- **Tiết kiệm lượt AI** thể hiện xuyên suốt: hạn mức (quota) trực quan, nhãn nguồn trả lời
  (FAQ / cache / diễn đàn / model nhỏ / model mạnh), gợi ý câu hỏi tương tự **trước khi**
  gọi model, cắt gọn ô nhập, thống kê token/chi phí đã tiết kiệm.
- **Chấm bài code thật, giải thích lỗi có kiểm soát**: đúng/sai do **test case** quyết định (JavaScript
  chạy trong Web Worker bị giới hạn, SQL chạy bằng SQLite WASM), test ẩn không lộ dữ liệu, AI chỉ
  **chỉ ra lỗi + gợi ý hướng sửa** mà không viết lại bài.
- **Giao diện học thuật** sáng sủa (xanh dương + tím), bo góc lớn, bóng mềm, đầy đủ
  dark mode, đa ngôn ngữ (Tiếng Việt mặc định / English), responsive từ desktop tới mobile
  (sidebar → bottom navigation), có skeleton/empty/error state, toast và hộp thoại xác nhận.

---

## 1. Công nghệ sử dụng

| Nhóm | Lựa chọn |
| --- | --- |
| Framework | **Next.js 14 (App Router)** + **React 18** + **TypeScript strict** |
| Giao diện | **Tailwind CSS**, **shadcn/ui** (Radix UI), **lucide-react** |
| Trạng thái & dữ liệu | **Zustand** (UI state), **TanStack Query** (server state) |
| Biểu mẫu | **react-hook-form** + **zod** |
| Trực quan hoá | **Recharts** (biểu đồ), **React Flow / @xyflow/react** (sơ đồ kiến thức), heatmap tự vẽ, **@tanstack/react-virtual** (ảo hoá danh sách dài) |
| Trình soạn/đọc | **@monaco-editor/react** (code), **react-pdf** (PDF), **react-markdown** + remark-gfm + rehype-highlight + rehype-sanitize + KaTeX, **@dnd-kit** (kéo–thả khối nội dung bài giảng), **papaparse** (xuất CSV) |
| Chấm code | **sql.js** (SQLite WASM) chấm SQL **thật** ngay trên trình duyệt; JavaScript chạy trong **Web Worker** bị giới hạn (không DOM, không mạng, tự ngắt khi quá thời gian); C/C++/Java/Python **mô phỏng xác định** trong bản demo (bản thật dùng Judge0/Docker) |
| Video | **YouTube IFrame API** và thẻ **`<video>`** HTML5 |
| Khác | **next-intl** (i18n), **next-themes** (dark mode), **sonner** (toast), **PWA** (service worker + manifest) |
| Kiểm thử | **Vitest** + Testing Library (đơn vị), **Playwright** (đầu-cuối) |

---

## 2. Bắt đầu nhanh

### Chạy thử trong 5 phút (Khởi chạy 1 lệnh với Backend thật)

Hệ thống hỗ trợ script tự động khởi chạy toàn bộ stack cục bộ trong 1 lệnh:

```powershell
# Chạy từ thư mục gốc của workspace:
.\scripts\start-local.ps1
```

Script sẽ tự động:
1. Khởi động Docker Compose backend (`alh_api`, `alh_pg`, `alh_redis`, `alh_worker`)
2. Chờ healthcheck sẵn sàng tại `http://localhost:8080/health`
3. Nạp dữ liệu mẫu CNTT và tài khoản khảo sát Trường ĐH Thái Bình (TBU)
4. Khởi chạy frontend ở chế độ backend thật (`NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1`)

#### Bảng tài khoản demo (mật khẩu chung: `123456`)
- **Sinh viên**: `2300273` / `123456` (Trần Văn Long — Lớp DH12-CNTT, TBU)
- **Giảng viên**: `GV0219` / `123456` (TS. Nguyễn Thị Hồng Nhung)
- **Quản trị viên**: `AD0001` / `123456` (Quản trị hệ thống)

#### Kịch bản trải nghiệm demo 10 bước tự kiểm chứng:
1. **Đăng nhập**: Mở `http://localhost:3000/vi/login`, đăng nhập với mã `2300273`, mật khẩu `123456`.
2. **Khám phá học liệu**: Vào **Thư viện** (`/library`), thấy tài liệu CNTT môn Lập trình C (`crs_c`).
3. **Xem video & Tạo điểm ghi nhớ**: Mở video `doc_c_video_01`, bấm phím tắt `B` (hoặc nút "Thêm điểm ghi nhớ"), điền nhãn và bấm Lưu.
4. **Kiểm tra ghi nhớ**: Vào trang **Ghi nhớ** (`/bookmarks`), kiểm tra điểm ghi nhớ vừa lưu xuất hiện đầy đủ.
5. **Ghi nhận giờ học**: Mở trang **Thống kê** (`/stats`), thời gian xem video thực tế được ghi nhận trung thực.
6. **Ôn tập Flashcard**: Vào mục **Flashcard** (`/flashcards`), chọn bộ thẻ Con trỏ C, lật thẻ và đánh giá theo thuật toán SM-2 bằng 4 nút (*Lại / Khó / Tốt / Dễ*).
7. **Thi thử Trắc nghiệm**: Vào **Luyện tập** (`/quiz`), chọn ngân hàng câu hỏi `crs_c`, làm bài, chọn đáp án và nộp bài để xem điểm số server chấm (bảo mật: không lộ đáp án trước khi nộp).
8. **Hỏi Cố vấn AI**: Vào **Cố vấn AI** (`/advisor`), hỏi câu hỏi trong tài liệu *"Con trỏ trong C là một biến lưu trữ gì?"* → nhận phản hồi kèm thẻ trích dẫn tài liệu và nhãn nguồn minh bạch.
9. **Thảo luận Diễn đàn**: Mở **Diễn đàn** (`/forum`), bấm *"Đặt câu hỏi"*, nhập tiêu đề, nội dung và tag môn C rồi đăng bài.
10. **Giảng viên duyệt & FAQ**: Đăng nhập tài khoản Giảng viên `GV0219` / `123456`, vào `/teacher/inbox` trả lời thắc mắc và tick *"Lưu vào FAQ"*, sau đó sinh viên hỏi lại câu này sẽ nhận nhãn FAQ miễn phí không trừ quota AI.

---

### Khởi chạy hệ thống

> [!WARNING]
> **CẢNH BÁO QUAN TRỌNG VỀ HIỆU NĂNG:**
> `npm run serve:prod` (`next build && next start`) là cách chạy **MẶC ĐỊNH** cho người dùng và đánh giá nghiệm thu.
> Lệnh `next dev` (`npm run dev`) **rất chậm**, tải nhiều script chưa tối ưu và kèm Fast Refresh, **CHỈ ĐỂ LẬP TRÌNH**. Khi chạy ở chế độ dev với backend thật, hệ thống sẽ in cảnh báo màu vàng tại console máy chủ.

- **Cách chạy cho người dùng (Production — Mặc định & Khuyến nghị)**:
  ```bash
  npm run serve:prod
  # Tự động tối ưu build và chạy production server tại http://localhost:3000
  ```
- **Cách chạy cho lập trình viên (Development)**:
  ```bash
  npm run dev
  # CHỈ DÀNH CHO LẬP TRÌNH VIÊN khi cần Hot Module Replacement (HMR). Rất chậm so với production.
  ```

### Tài khoản demo (mật khẩu chung `123456`)

Hệ thống phục vụ sinh viên ngành **Công nghệ thông tin**, **Trường Đại học Thái Bình (TBU)** —
**Khoa Công nghệ và Kỹ thuật**. Đăng nhập bằng **mã** (hoặc email).

#### Cơ cấu tổ chức & Ngành đào tạo Trường Đại học Thái Bình (TBU)
- **3 Khoa**:
  1. *Khoa Công nghệ và Kỹ thuật*: Công nghệ thông tin (CNTT), Công nghệ kỹ thuật cơ khí (CK), Công nghệ kỹ thuật điện, điện tử (DDT).
  2. *Khoa Kinh tế, Luật và Quan hệ quốc tế*: Kinh tế (QLKT), Quản trị kinh doanh (QTKD), Tài chính – Ngân hàng (TCNH), Kế toán (KT), Luật (LUAT), Chính trị học (CCT), Quan hệ quốc tế (QHQT).
  3. *Khoa Sư phạm và Giáo dục*.
- **Phạm vi hệ thống**: Toàn bộ 10 ngành và 3 khoa đã được mô hình hóa trong cơ sở dữ liệu. Hiện tại, **chỉ kích hoạt (enabled) ngành Công nghệ thông tin (CNTT)** cho các lớp `DH12-CNTT` đến `DH15-CNTT`; các ngành khác được cấu hình sẵn sàng (`enabled: false`) phục vụ mở rộng trong tương lai.
- **Trang Giới thiệu (`/about`)**: Hiển thị thông tin Ban Giám hiệu, Ban Chủ nhiệm Khoa và cơ cấu ngành đào tạo với nhãn nguồn rõ ràng: *"Thông tin do nhà trường cung cấp"*. Tên cán bộ cần từng khoa rà soát và xác nhận chính thức trước khi công bố diện rộng. Các tài khoản demo/seed giảng viên và quản trị viên sử dụng thông tin giả lập độc lập để đảm bảo an toàn thông tin.

### Bảng tài khoản demo (chỉ dùng cho môi trường phát triển / kiểm thử)
> [!NOTE]
> Mật khẩu demo (`123456`) phục vụ môi trường phát triển và kiểm thử tự động, tuyệt đối không áp dụng cho môi trường production.

| Vai trò | Mã | Mật khẩu demo | Email | Ghi chú |
| --- | --- | --- | --- | --- |
| Sinh viên | `2300273` | `123456` | `sinhvien@alh.edu.vn` | Trần Văn Long, lớp **DH12-CNTT** (K12), 7 môn, 1.240 XP, chuỗi 12 ngày, quota AI 18/30 |
| Giảng viên | `GV0219` | `123456` | `giangvien@alh.edu.vn` | TS. Nguyễn Thị Hồng Nhung (Bộ môn Khoa học Máy tính) |
| Giảng viên | `GV0345` | `123456` | `kien.dv@alh.edu.vn` | ThS. Đặng Văn Kiên (Bộ môn Kỹ thuật Máy tính) |
| Quản trị viên | `AD0001` | `123456` | `admin@alh.edu.vn` | Lê Quốc Bảo (Quản trị hệ thống) |

Lớp hợp lệ: `DH12-CNTT`, `DH13-CNTT`, `DH14-CNTT`, `DH15-CNTT`. Mã sinh viên hợp lệ theo
`^(23|24|25|26)\d{5}$` (7 chữ số, không chứa mã ngành); hai số đầu là năm vào học (`23 → DH12`, `24 → DH13`,
`25 → DH14`, `26 → DH15`). Lớp và khóa luôn được **suy ra từ mã**, cả ở form đăng ký lẫn mock API.

Ở chế độ mock còn có nút **chuyển vai trò nhanh** trên topbar và khối **tài khoản demo**
ngay trong trang đăng nhập — dùng để minh hoạ phân quyền mà không cần gõ mật khẩu.

### Lệnh thường dùng

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy môi trường phát triển |
| `npm run build` / `npm start` | Dựng và chạy bản production |
| `npm run lint` | Kiểm tra ESLint |
| `npm run typecheck` | Kiểm tra kiểu TypeScript (`tsc --noEmit`) |
| `npm test` | Chạy kiểm thử đơn vị (Vitest) |
| `npm run test:watch` | Vitest ở chế độ theo dõi |
| `npm run test:coverage` | Vitest kèm độ bao phủ |
| `npm run test:e2e` | Chạy Playwright trên production build (1 worker) |
| `npm run lighthouse:mobile` | Đo Lighthouse mobile 4 route (cần server + đăng nhập) |
| `npm run assets:sample` | Tạo lại PDF mẫu và chép phụ kiện pdf.js vào `public/` |
| `npm run seed:demo` | Kiểm tra seed demo, xuất `docs/perf/demo-seed.json` |
| `npm run screenshots` | Chụp 40 ảnh sáng/tối × desktop/mobile vào `docs/screenshots/` |

---

## 3. Biến môi trường

Sao chép từ `.env.example`:

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `NEXT_PUBLIC_USE_MOCK` | `true` | `true` = dùng dữ liệu giả lập, không cần backend |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080/api/v1` | Tiền tố API khi tắt mock |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | URL công khai của frontend |
| `NEXT_PUBLIC_APP_NAME` | `AI Learning Hub` | Tên hiển thị |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `vi` | Ngôn ngữ mặc định (`vi` / `en`) |
| `NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES` | `5` | Số phút không tương tác trước khi hỏi "Bạn còn đang học không?" |
| `NEXT_PUBLIC_COMPLETION_THRESHOLD` | `80` | Ngưỡng % bao phủ để cho phép đánh dấu hoàn thành |
| `NEXT_PUBLIC_HEARTBEAT_INTERVAL_SECONDS` | `15` | Chu kỳ gửi nhịp tim ghi nhận thời gian học |

---

## 4. Cấu trúc thư mục

```
src/
├─ app/
│  ├─ layout.tsx                 # Lớp chuyển tiếp (không dựng html/body)
│  ├─ not-found.tsx              # 404 gốc (ngoài [locale], tự dựng html/body)
│  ├─ global-error.tsx           # Ranh giới lỗi toàn cục (style nội tuyến)
│  ├─ icon.svg, apple-icon.svg   # Favicon / icon Apple
│  ├─ globals.css                # Design tokens (màu, bóng, nhiệt độ heatmap, font)
│  └─ [locale]/                  # Mọi trang đều có tiền tố ngôn ngữ (/vi, /en)
│     ├─ layout.tsx              # Dựng <html>/<body> + AppProviders (i18n, theme, query…)
│     ├─ page.tsx                # Cửa vào: chuyển hướng theo vai trò
│     ├─ error.tsx, not-found.tsx, forbidden/
│     ├─ (auth)/                 # login, register, forgot-password
│     └─ (app)/                  # Khu vực đã đăng nhập (RequireAuth + AppShell)
│        ├─ dashboard/           # Tổng quan sinh viên
│        ├─ library/             # Thư viện học liệu (mốc 2)
│        ├─ documents/[id]/      # Trình xem PDF/slide + ghi chú neo theo đoạn (mốc 2)
│        ├─ video/[id]/          # Trình phát video (mốc 2)
│        ├─ bookmarks/           # Điểm ghi nhớ theo thời điểm (mốc 2, Bổ sung C)
│        ├─ stats/               # Thống kê học tập + xuất CSV (mốc 2)
│        ├─ advisor/             # AI cố vấn học tập: chat, trích dẫn, quota (mốc 3)
│        ├─ flashcards/          # Bộ thẻ + phiên ôn SM-2 (mốc 4)
│        ├─ quiz/                # Trắc nghiệm: luyện tập & thi thử (mốc 4)
│        ├─ placement/           # Kiểm tra đầu vào thích ứng (mốc 4)
│        ├─ roadmap/             # Lộ trình cá nhân hoá (mốc 4)
│        ├─ knowledge-graph/     # Sơ đồ kiến thức + lỗ hổng (mốc 4)
│        ├─ career/              # Cố vấn nghề nghiệp (mốc 4)
│        ├─ code/                # Bài luyện code: danh sách, chi tiết, playground (mốc 5)
│        ├─ essays/              # Bài tự luận + hàng đợi chấm của giảng viên (mốc 5)
│        ├─ profile/             # Trang cá nhân
│        ├─ settings/            # Cài đặt (gồm tab Dữ liệu & bản demo)
│        ├─ teacher/             # Cổng giảng viên (mốc 7)
│        └─ admin/               # Cổng quản trị, đánh giá RAG (mốc 7)
├─ components/
│  ├─ ui/                        # shadcn/ui (36 component)
│  ├─ common/                    # Logo, PageHeader, Empty/Error state, QuotaMeter, RouteLink, CodeBlock…
│  ├─ layout/                    # Sidebar, MobileNav, Topbar, GlobalSearch (Ctrl+K), chip quota/XP…
│  ├─ providers/                 # Theme, Query, i18n, Offline, PWA, Toaster,
│  │                             # RouteMessagesBoundary (nạp bản dịch theo tuyến, 8c)
│  └─ features/                  # Theo miền: auth/, dashboard/, library/, document/, video/,
│                                # lecture-notes/, bookmarks/, stats/, advisor/, profile/, settings/,
│                                # flashcards/, quiz/, placement/, roadmap/, knowledge/, career/,
│                                # code/, essays/
├─ hooks/                        # useAuth, useRoleGuard, useStudyTracker, useAiChat, useAiQuota…
├─ stores/                       # Zustand: auth, settings, ui, study-session, advisor
├─ lib/                          # env, constants, format, errors, storage, permissions, navigation,
│                                # schemas, school, segments, study-clock, study-time, study-lock,
│                                # lecture-notes, media-url, youtube, code-draft,
│                                # ai-questions, ai-quota, ai-citations,
│                                # judge, judge-sim, hints, explain-guard, essay-precheck,
│                                # sm2, quiz-scoring, placement, roadmap, mastery, knowledge-gaps,
│                                # career, graph-layout, vn-date, monaco/ (điểm vào worker)
├─ i18n/                         # routing, navigation, request (next-intl)
├─ messages/                     # vi.json, en.json
├─ services/                     # Tầng dịch vụ (chọn mock/thật theo env)
│  ├─ judge/                     # JudgeProvider: mock (Worker/sql.js/mô phỏng) + http (Judge0)
│  └─ mock/                      # Dịch vụ giả lập + "DB" trong bộ nhớ + data/* + ai-router.ts
└─ types/                        # Mô hình miền dùng chung

docs/API_CONTRACT.md             # Hợp đồng API để nối backend thật
docs/screenshots/                # 40 ảnh sáng/tối × desktop/mobile (8c)
scripts/                         # split-messages, seed-demo-data, capture-screenshots,
                                 # copy-pdf-assets, copy-sqljs-assets
public/                          # manifest.webmanifest, sw.js, offline.html + offline.js, icons/,
                                 # messages/<locale>/<route>.json (8c),
                                 # sample/ (PDF + video + phụ đề mẫu), pdfjs/ (worker + fonts + cmaps),
                                 # sql-js/ (sql-wasm.wasm + sql-wasm-browser.wasm)
e2e/                             # Playwright: smoke, milestone2…milestone7c, milestone8c,
                                 # security-csp, accessibility
```

---

## 5. Kiến trúc: mọi truy cập dữ liệu đi qua `services`

```ts
// src/services/dashboard.service.ts
export const dashboardService = env.useMock ? mockDashboardService : httpDashboardService;
```

- Bật mock: mọi service đọc/ghi trên "DB" trong bộ nhớ (`src/services/mock/db.ts`) với dữ liệu
  giả lập phong phú, có **độ trễ giả** để thấy skeleton, và tạo dữ liệu **ổn định theo seed**
  nên không lệch giữa các lần render.
- Tắt mock: các service gọi backend thật qua `src/services/http-client.ts`
  (`credentials: 'include'`, bóc tách envelope `{ success, data }`, chuẩn hoá lỗi, timeout 20s).
- Component/hook **chỉ** import từ `@/services`, không bao giờ tự gọi `fetch`.
- Tầng chấm bài có một `JudgeProvider` riêng (`src/services/judge/index.ts`): bản demo dùng `mock`
  (Web Worker cho JavaScript, `sql.js` cho SQL, mô phỏng xác định cho C/C++/Java/Python), bản thật
  dùng `http` gọi `POST /judge/run` + `POST /judge/submit` — giao diện và luật điểm **không đổi**.

### Chuyển từ mock sang backend thật

1. Đặt `NEXT_PUBLIC_USE_MOCK=false` và `NEXT_PUBLIC_API_URL` trỏ tới backend.
2. Backend đặt cookie phiên **httpOnly** (`alh_session`); bật CORS `credentials: true`.
3. Hiện thực các endpoint trong [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

> Ở chế độ mock, phiên demo được lưu trong `sessionStorage` để F5 không mất đăng nhập.
> Đây là cách **không an toàn**, chỉ dùng cho mục đích demo — đã ghi chú rõ trong mã nguồn.
> Chế độ thật không lưu token trong JavaScript.

---

## 6. Theo dõi thời gian học thực tế

`src/hooks/use-study-tracker.ts` + `src/lib/study-time.ts` + `src/lib/study-lock.ts`.

| Quy tắc | Cách xử lý |
| --- | --- |
| Chỉ tính khi đang học | Dùng sự kiện `visibilitychange`/`blur`/`focus`; bật/tắt theo cài đặt "chỉ tính khi tab được chọn" |
| Phát hiện không tương tác | Sau `NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES` phút hiện hộp thoại **"Bạn còn đang học không?"** với đếm ngược 60 giây, không phản hồi thì tạm dừng |
| Tua lại không tăng thời gian | Lưu các đoạn `[start, end]` rồi **gộp** trước khi tính (`mergeSegments`) |
| Chỉ hoàn thành khi xem đủ | `coveragePercent ≥ 80%` (cấu hình được) mới cho đánh dấu hoàn thành |
| Nhiều tab cùng lúc | Khoá độc quyền giữa các tab qua `BroadcastChannel` + `localStorage` |
| Mất mạng / đóng tab | Nhịp tim xếp hàng ở `localStorage` và gửi lại theo lô; `navigator.sendBeacon` khi `beforeunload`/`pagehide` |
| Đồng hồ phiên học | Topbar hiển thị thời gian phiên đang chạy theo thời gian thực |

Lõi toán học (gộp đoạn, thời gian hiệu quả, % bao phủ, ngưỡng hoàn thành) nằm ở
`src/lib/segments.ts`, bộ quyết định "giây này có được tính không" nằm ở
`src/lib/study-clock.ts` (`src/lib/study-time.ts` chỉ còn là lớp re-export). Cả hai đều có
kiểm thử đơn vị: `src/lib/__tests__/segments.test.ts` và `src/lib/__tests__/study-clock.test.ts`
(giả lập đồng hồ bằng fake timer, đi qua đủ các nhánh ẩn tab, mất tiêu điểm, video tạm dừng,
rảnh 5 phút, chờ tương tác với PDF, tab khác đang học).

Thêm hai chi tiết riêng của mốc 2:

- **PDF chỉ tính khi có tương tác**: mỗi lần cuộn/đổi trang/zoom/click được coi là một lần
  tương tác, và thời gian chỉ được tính trong `READING_INTERACTION_WINDOW_MS` (60 giây) gần
  nhất — tránh việc mở tab PDF rồi bỏ đi mà vẫn được tính là đang học.
- **Huy hiệu lý do tạm dừng**: thanh trên cùng hiển thị `Đang ghi nhận` hoặc
  `Tạm dừng (lý do)` với lý do cụ thể (`video-paused`, `hidden-tab`, `no-interaction`,
  `other-tab-active`, `offline`…).

---

## 7. Mốc 2 — thư viện học liệu, trình xem/trình phát, ghi nhớ & thống kê

### 7.1. Các trang mới

| Route | Nội dung chính |
| --- | --- |
| `/library` | Thư viện học liệu: 3 tab (**Tài liệu nhà trường** có huy hiệu "Chính thống" + phiên bản + mức bắt buộc/tham khảo, **Tài liệu của tôi**, **Cộng đồng**), bộ lọc (môn, học kỳ, loại, độ khó, tag, sắp xếp) + tìm từ khoá/tìm ngữ nghĩa, **bộ lọc được ghi nhớ**, danh sách **ảo hoá** (lưới/danh sách), hộp thoại **Thêm tài liệu** với 4 cách |
| `/documents/[id]` | Trình xem PDF/slide: `react-pdf` **nạp chậm**, zoom, điều hướng trang, mục lục, tìm trong tài liệu (server), **ghi chú neo theo đoạn** khi bôi đen, 4 tab Ghi chú · Hỏi AI · Flashcard · Tóm tắt; có ghi nhận thời gian đọc. Nhận `?page=N` để mở đúng trang khi bấm trích dẫn của AI |
| `/video/[id]?t=giây` | Trình phát video thống nhất: **YouTube IFrame API** (script tự nạp) **hoặc** `<video>` với thanh điều khiển tự vẽ; 3 panel Chương · Phụ đề · Ghi chú theo thời điểm + tab **Hỏi AI** dùng đúng ngữ cảnh video; tốc độ phát, chế độ rạp hát, PiP, phụ đề bấm để tua (kèm nút "Hỏi AI về đoạn này") |
| `/bookmarks` | Điểm ghi nhớ (Bổ sung C) nhóm theo môn, tìm kiếm, sắp xếp theo mới nhất/thời điểm/tên; bấm để mở `/video/{id}?t=` đúng giây |
| `/stats` | Thống kê học tập: tổng/ngày/trung bình/phiên dài nhất/điểm tập trung, biểu đồ theo ngày · môn · loại tài liệu · khung giờ · thứ, danh sách phiên học có bộ lọc, **xuất CSV** |

### 7.2. Phím tắt trình phát video

| Phím | Hành động |
| --- | --- |
| `Space` / `K` | Phát / tạm dừng |
| `←` / `→` | Tua lùi / tiến 5 giây |
| `J` / `L` | Tua lùi / tiến 10 giây |
| `N` | Thêm ghi chú tại thời điểm hiện tại |
| `B` | Tạo điểm ghi nhớ tại thời điểm hiện tại |
| `M` | Tắt / bật tiếng |

Phím tắt **bị bỏ qua** khi con trỏ đang ở trong ô nhập liệu hoặc trình soạn thảo; `Ctrl/⌘ + K`
vẫn là tìm kiếm toàn cục.

### 7.3. Quy tắc kỹ thuật cần biết

- **Trục thời gian chuẩn**: `document.durationSeconds` là mốc duy nhất dùng chung cho chương,
  phụ đề, ghi chú, điểm ghi nhớ và phần trăm bao phủ. Tham số `?t=` được ưu tiên hơn vị trí
  đã lưu; nếu không có `?t=` thì tự động học tiếp từ vị trí cũ.
- **YouTube**: nếu IFrame API không sẵn sàng sau ~8 giây (máy không có mạng, video bị chặn),
  trình phát tự chuyển sang **chế độ minh hoạ** (có huy hiệu) và vẫn mô phỏng thời gian để
  minh hoạ giao diện và việc đo thời gian học.
- **Học liệu mẫu nằm trong repo** nên demo chạy được cả khi không có mạng:
  `public/sample/video-bai-giang-mau.mp4` (+ phụ đề `phu-de-bai-giang.vtt`, video 10 giây để
  minh hoạ đủ luồng phát · đo thời gian · đạt ngưỡng 80% · tạo điểm ghi nhớ) và
  `public/sample/tai-lieu-mau.pdf`.
- **pdf.js**: `scripts/copy-pdf-assets.mjs` chép worker + `standard_fonts` + `cmaps` vào
  `public/pdfjs/`; script chạy tự động trước `npm run build` (`prebuild`) và có thể gọi tay
  bằng `npm run assets:sample`. Phiên bản `pdfjs-dist` **phải khớp** với bản mà `react-pdf`
  yêu cầu (hiện tại `4.8.69`) — lệch phiên bản sẽ báo
  `The API version ... does not match the Worker version ...`.
- **Nội dung bài giảng (Bổ sung B)**: mảng block JSON có `version`, giảng viên/quản trị soạn
  tại chỗ (5 loại block: đoạn văn, khối code có chọn ngôn ngữ/tên tệp/tô sáng dòng/mở trình
  luyện code, hình ảnh, bảng, lưu ý–cảnh báo–mẹo), kéo–thả sắp xếp, tự lưu nháp, **Xuất bản**
  tạo phiên bản mới, khôi phục được phiên bản cũ. Sinh viên chỉ đọc; **không tốn lượt AI**.
- **Chế độ minh hoạ (mock)**: "DB" nằm trong bộ nhớ của tab đang mở, nên dữ liệu bạn tạo
  (điểm ghi nhớ, tài liệu mới, phiên bản nội dung bài giảng) chỉ tồn tại trong phiên đó —
  điều hướng trong ứng dụng vẫn giữ nguyên, còn **tải lại trang (F5) sẽ trở về dữ liệu mẫu**
  (riêng dữ liệu của AI cố vấn được lưu theo tài khoản nên **vẫn còn** sau khi tải lại — xem mục 8.5).

---

## 8. Mốc 3 — AI cố vấn học tập

Nguồn chính: `src/services/mock/ai-router.ts` (phân luồng), `src/lib/ai-questions.ts`
(chuẩn hoá + khoá cache), `src/lib/ai-quota.ts` (quota theo ngày giờ Việt Nam),
`src/lib/ai-citations.ts` (trích dẫn `[n]` + deep link), giao diện ở
`src/components/features/advisor/`.

### 8.1. Trang & điểm tích hợp

| Route / thành phần | Nội dung |
| --- | --- |
| `/advisor` | Ba cột: **danh sách hội thoại** (tạo mới, đổi tên, xoá có xác nhận, ghim, tìm kiếm) · **khung chat** · **bảng nguồn tham khảo** (xem trước đúng đoạn được trích dẫn kèm vị trí và độ liên quan, có nút mở đúng trang/giây) |
| Tiện ích nổi (mọi trang trừ `/advisor`) | Mở dạng bảng ngay trong trang, **nhớ hội thoại đang dùng**, tự nhận ngữ cảnh trang (môn, tài liệu, video + giây đang xem), nút "Mở rộng" sang `/advisor` |
| Tab **Hỏi AI** trong `/documents/[id]` | Hỏi ngay trong ngữ cảnh tài liệu; bôi đen đoạn văn ⇒ nút "Hỏi AI về đoạn này" |
| Tab **Hỏi AI** trong `/video/[id]` | Ngữ cảnh video + giây đang xem; mỗi dòng phụ đề có nút "Hỏi AI về đoạn này" điền sẵn câu hỏi kèm mốc thời gian |
| `Ctrl/⌘ + K` | Tìm kiếm toàn cục bổ sung nhóm **hội thoại** và **câu hỏi trong FAQ** |

**Bốn chế độ** (chip ngay trên ô nhập, đổi được giữa cuộc trò chuyện):

| Chế độ | Dùng khi | Đặc điểm |
| --- | --- | --- |
| `rag` | Hỏi đáp thường | Trả lời dựa trên học liệu, **luôn kèm trích dẫn** |
| `socratic` | Muốn tự suy nghĩ trước | Chưa đủ 2 lượt gợi ý thì **chỉ hỏi ngược**, không tiết lộ đáp án; khi người học xin xem đáp án mới trả lời trực tiếp |
| `code-explain` | Dán code để hiểu | Ô dán code + chọn ngôn ngữ, tối đa `AI_CODE_MAX_LINES = 120` dòng; chỉ ra lỗi và hướng sửa, **không** đưa lời giải hoàn chỉnh |
| `career-advice` | Hỏi hướng nghề/lộ trình | Gợi ý kỹ năng và lộ trình gắn với môn đang học |

**Năm phạm vi truy xuất**: toàn bộ · chỉ học liệu nhà trường · chỉ tài liệu/ghi chú của tôi ·
một môn · một tài liệu/video. Chip hiện phạm vi hiện tại và đổi được giữa cuộc trò chuyện.
Nội dung bài giảng (Bổ sung B) và ghi chú của chính sinh viên cũng là nguồn truy xuất hợp lệ.

### 8.2. Kiến trúc đường ống (`ai-router.ts`)

Dừng ở **bước đầu tiên đủ tin cậy**; mọi ngưỡng đọc từ `AiConfig`:

| Bước | Nguồn | Điều kiện dừng | Tốn lượt | Nhãn |
| --- | --- | --- | --- | --- |
| 1 | FAQ giảng viên đã xác nhận | `similarity ≥ faqSimilarityThreshold` | Không | `Từ FAQ` |
| 2 | Cache ngữ nghĩa dùng chung | `similarity ≥ cacheSimilarityThreshold` | Không | `Từ cache` |
| 3 | Câu hỏi đã có trên diễn đàn | `similarity ≥ forumSimilarityThreshold` | Không | `Từ diễn đàn` |
| 4 | Truy xuất tài liệu (top 3–5 đoạn) | `maxScore ≥ documentRetrievalThreshold` | Không (chưa gọi model) | — |
| 5 | Model nhỏ (tra cứu) **hoặc** model mạnh (suy luận/gỡ lỗi) | — | **Có (1)** | `Từ tài liệu (model nhỏ)` / `Model mạnh` |
| 4′ | Không đủ ngữ cảnh | `maxScore < documentRetrievalThreshold` | Không | `Không tìm thấy trong tài liệu` |

- Câu hỏi được **chuẩn hoá giống nhau ở client lẫn mock server** (bỏ dấu tiếng Việt, viết thường,
  bỏ từ dừng) trước khi so khớp, nhờ đó cache/FAQ không lệch nhau.
- Điểm truy xuất = `max(similarity(câu hỏi, đoạn văn), 0.95 × keywordScore)`.
- Chỉ bước 5 tạo nội dung mới ⇒ kết quả được **ghi lại vào cache dùng chung kèm trích dẫn**, lần
  hỏi sau miễn phí.
- Mỗi lượt xử lý ghi một `AiUsageLog` (nguồn dữ liệu cho bảng chi phí AI ở mốc 7).

### 8.3. Bảng nhãn nguồn (minh bạch từng câu trả lời)

| Nhãn | Tốn lượt | Ý nghĩa |
| --- | --- | --- |
| `Từ FAQ` | Không | Câu hỏi đã được giảng viên trả lời và xác nhận |
| `Từ cache` | Không | Câu tương tự đã có người hỏi và được trả lời trước đó |
| `Từ diễn đàn` | Không | Câu hỏi đã có người trả lời trên diễn đàn môn học |
| `Từ tài liệu (model nhỏ)` | **Có** | Model nhỏ trả lời dựa trên đoạn tài liệu truy xuất được |
| `Model mạnh` | **Có** | Câu hỏi cần suy luận/gỡ lỗi, dùng model mạnh |
| `Không tìm thấy trong tài liệu` | Không | Từ chối trả lời vì thiếu ngữ cảnh trong học liệu |
| `Từ tài liệu (miễn phí)` | Không | Đã hết lượt: chỉ liệt kê các đoạn tài liệu liên quan |
| `Từ chối trả lời` | Không | Câu hỏi ngoài phạm vi cho phép |

Mỗi nhãn có **màu và icon riêng** (không chỉ dựa vào màu sắc) kèm tooltip giải thích nguồn và
**có tốn lượt hay không**; metadata nằm ở `AI_ORIGIN_META` (`src/lib/constants.ts`).

### 8.4. Quota và tiết kiệm lượt

- Chip **"Còn 18/30 lượt hôm nay"** + thanh tiến trình, cập nhật tức thời sau mỗi câu trả lời;
  đổi màu khi còn ≤20% và khi còn ≤5 lượt.
- Lượt được **làm mới lúc 00:00 giờ Việt Nam** (UTC+7), giới hạn theo vai trò trong `AiConfig`.
- Chỉ câu trả lời do model sinh mới trừ lượt. FAQ / cache / diễn đàn / truy xuất tài liệu luôn
  miễn phí ⇒ khi hết lượt, nút gửi đổi thành **"Tìm trong tài liệu và câu hỏi đã có (miễn phí)"**
  và kết quả là danh sách đoạn tài liệu liên quan kèm trích dẫn.
- **Gợi ý tức thời khi đang gõ** (chờ 400 ms, từ 8 ký tự, tối đa 3 câu) luôn miễn phí — người học
  thấy câu hỏi tương tự đã có trước khi quyết định tốn lượt.
- Mọi thao tác tốn lượt khác (mốc 2: "Tóm tắt chương", "Flashcard từ trang") dùng **cùng** bộ đếm
  và cùng biểu tượng tia sét + chú thích "Tốn 1 lượt AI".

### 8.5. Quy tắc kỹ thuật cần biết (mốc 3)

- **Streaming**: câu trả lời hiện dần theo từng đoạn, có nút **Dừng**; vùng trả lời dùng
  `aria-live` để trình đọc màn hình đọc dần. Khi người dùng bật "giảm chuyển động", streaming
  tự tắt và câu trả lời hiện một lần.
- **Trích dẫn `[n]`** trong nội dung khớp đúng thứ tự mảng `citations`; bấm chip hoặc thẻ nguồn sẽ
  mở `/documents/{id}?page=45` hoặc `/video/{id}?t=750`. Nguồn đã bị xoá ⇒ thẻ ở trạng thái vô hiệu
  hoá kèm dòng **"Nguồn không còn khả dụng"**; câu trả lời dựa trên tài liệu mà **thiếu** trích dẫn
  hợp lệ bị coi là lỗi và hiện cảnh báo cho người học.
- **Video đang mở sẵn**: bấm trích dẫn chỉ phát sự kiện nội bộ `alh:seek-to` để tua **tại chỗ**
  (không tải lại trang), nhờ đó không mất thời gian học đang ghi nhận.
- **Bảng nguồn chỉ xem trước đoạn văn bản** (kèm trang/giây và độ liên quan) và có nút mở đúng vị
  trí, **không** nhúng sẵn trình phát/PDF trong bảng để tránh tải hai lần cùng một tệp nặng.
- **Chế độ mock**: hội thoại, tin nhắn, cache, quota, phiếu chuyển giảng viên và nhật ký sử dụng
  được lưu theo **từng tài khoản** trong `localStorage` (`alh:ai-state:{userId}`) nên **F5 vẫn còn
  dữ liệu**; nút **"Đặt lại dữ liệu demo"** trong Cài đặt xoá sạch. Chế độ API thật **không** dùng
  `localStorage` cho dữ liệu này (server là nguồn sự thật duy nhất).
- **Dữ liệu mock**: 17 câu FAQ, 25 câu trả lời trong cache dùng chung, 10 chủ đề diễn đàn và kho
  truy xuất ~48 đoạn phủ 9 môn (C, CTDL&GT, CSDL, Mạng, HĐH, OOP Java, Web, Python, AI) kèm số
  trang PDF và mốc giây video.
- **Câu hỏi minh hoạ** (dùng cho cả kiểm thử đầu-cuối):
  `Vì sao effect trong useEffect chạy hai lần?` → FAQ, **miễn phí**;
  `Cây nhị phân tìm kiếm là gì?` → model nhỏ, **−1 lượt**, trích dẫn giáo trình;
  `Giải phóng bộ nhớ khi xoá node trong danh sách liên kết` → trích dẫn **video tại 40:00**;
  `Thời tiết Hà Nội hôm nay thế nào?` → **Không tìm thấy trong tài liệu** + 3 lựa chọn.

---

## 9. Mốc 4 — Học tập thích ứng và luyện tập

Mốc 4 biến "ôn tập" thành một vòng lặp khép kín: **kiểm tra đầu vào** → biết mình yếu gì →
**lộ trình** cá nhân hoá → **flashcard** và **trắc nghiệm** để luyện → **sơ đồ kiến thức** cập nhật
mức thành thạo → gợi ý vá lỗ hổng → (tuỳ chọn) **cố vấn nghề nghiệp**.

Toàn bộ logic thích ứng ở mốc này là **luật thuần, có unit test, KHÔNG gọi AI**. Chỉ hai nút được
đánh dấu rõ mới tốn lượt AI và chúng dùng **chung** bộ đếm quota với mốc 2/mốc 3.

### 9.1. Trang mới

| Route | Nội dung chính |
| --- | --- |
| `/flashcards` | Bộ thẻ theo môn/tài liệu (số thẻ mới/đang học/tới hạn), tạo bộ thẻ, kho **thẻ do AI sinh sẵn**, lịch ôn 14 ngày |
| `/flashcards/[deckId]` | Quản lý thẻ trong bộ (Markdown + khối code), sửa/xoá, nhập/xuất CSV, danh sách **ảo hoá** |
| `/flashcards/review` | Phiên ôn: lật thẻ, 4 nút đánh giá có **xem trước khoảng ôn**, phím tắt, hoàn tác, tổng kết |
| `/quiz` | Ngân hàng câu hỏi theo môn/chương/độ khó · **luyện tập** (hiện đáp án ngay) · **thi thử** (đồng hồ) · lịch sử · danh sách ôn lại |
| `/quiz/session/[attemptId]` | Bảng câu hỏi, đánh dấu xem lại, tự lưu nháp (sống qua F5), tự nộp khi hết giờ |
| `/quiz/result/[attemptId]` | Điểm, **radar theo chủ đề**, chủ đề mạnh/yếu, "Thêm câu sai vào flashcard", "Đưa vào danh sách ôn lại", xem lại từng câu kèm giải thích |
| `/placement` | Danh sách bài kiểm tra đầu vào theo môn + kết quả đã lưu |
| `/placement/[testId]` | Bài kiểm tra **thích ứng** từng câu một, làm tiếp sau khi thoát, kết quả có radar + điểm yếu + nút tạo lộ trình |
| `/roadmap` | Lộ trình theo mốc tuần, mỗi mục nối tới tài liệu/video/flashcard/bài tập, kéo–thả sắp xếp, tiến độ, đổi mục tiêu |
| `/knowledge-graph` | Sơ đồ khái niệm (React Flow, nạp chậm) tô màu theo mức thành thạo **kèm biểu tượng + nhãn**, lọc theo môn/mức, chế độ **lỗ hổng kiến thức**, tab **bảng dữ liệu** thay thế cho trình đọc màn hình |
| `/career` | Khảo sát sở thích, biểu đồ độ phù hợp từng hướng nghề, kỹ năng còn thiếu, tạo lộ trình cho hướng nghề |

Tích hợp với các mốc trước: **thẻ tới hạn** và **lộ trình** hiện trên Dashboard, chip **số thẻ tới hạn**
ở Topbar, **Ctrl+K** tìm được bộ thẻ/thẻ/đề thi/khái niệm, và **thời gian học** của phiên flashcard/trắc
nghiệm/kiểm tra đầu vào đi qua đúng cơ chế heartbeat nên `/stats` khớp với thời gian hiển thị trong phiên.

### 9.2. Thuật toán thuần (đều có unit test)

| File | Thuật toán |
| --- | --- |
| `src/lib/sm2.ts` | **SM-2 thật**: `Quên→1 · Khó→3 · Được→4 · Dễ→5`; `q<3` ⇒ mất chuỗi + ôn lại sau 1 ngày; lần 1 = 1 ngày, lần 2 = 6 ngày, từ lần 3 = `round(interval × EF)`; `EF' = EF + (0.1 − (5−q)(0.08 + (5−q)·0.02))`, sàn `1.3`, khởi tạo `2.5`; **mọi mốc ngày theo ranh giới giờ Việt Nam (UTC+7)**; hàm thuần nhận `now` từ ngoài |
| `src/lib/quiz-scoring.ts` | Chấm điểm + trộn câu hỏi/đáp án theo `seed` cố định (mỗi lượt làm **tái lập được**) |
| `src/lib/placement.ts` | Chọn câu thích ứng: bắt đầu mức **trung bình**, đúng ⇒ khó hơn, sai ⇒ dễ hơn, **bảo đảm phủ hết chủ đề**, tính điểm theo chủ đề/khái niệm |
| `src/lib/roadmap.ts` | Xếp lộ trình: khái niệm theo mục tiêu → **thứ tự tô-pô** tiên quyết → bỏ/giảm phần đã vững → ước lượng giờ → chia tuần **không vượt giờ rảnh** → ưu tiên điểm yếu từ kiểm tra đầu vào |
| `src/lib/mastery.ts` | Mức thành thạo `chưa học / đang học / vững / yếu` từ **độ chính xác có trọng số thời gian** + kết quả kiểm tra đầu vào + tỉ lệ nhớ đúng flashcard + % học liệu đã bao phủ |
| `src/lib/knowledge-gaps.ts` | Truy ngược đồ thị tiên quyết để tìm khái niệm **đang chặn** khái niệm đích; **từ chối dữ liệu có chu trình** |
| `src/lib/graph-layout.ts` | Bố cục đồ thị tự viết (phân tầng Kahn + longest-path, thứ tự barycenter, tie-break xác định) — **không** dùng thư viện ngoài |
| `src/lib/career.ts` | Điểm phù hợp nghề = sở thích (khảo sát) + mức thành thạo các khái niệm **yêu cầu** của hướng nghề; trả lí do + kỹ năng còn thiếu |

### 9.3. Bảng nút tốn lượt AI (mốc 4)

| Nút | Vị trí | Lượt AI | Ghi chú |
| --- | --- | --- | --- |
| **Sinh mới** (flashcard từ tài liệu) | `/flashcards` (kho AI) | ⚡ **1 lượt** | Chỉ khi tài liệu **chưa** có bộ thẻ AI; tài liệu đã có ⇒ dùng kho **dùng chung, miễn phí** |
| **Tinh chỉnh bằng AI** (lộ trình) | `/roadmap` | ⚡ **1 lượt** | Chỉ trả **gợi ý**; người học tự chọn áp dụng (áp dụng lại **miễn phí**, bằng luật) |
| *Tất cả phần còn lại* | mốc 4 | **0** | Ôn thẻ, luyện tập, thi thử, kiểm tra đầu vào, tạo/tạo lại lộ trình, sắp xếp lại, sơ đồ kiến thức, khảo sát nghề, tạo lộ trình theo hướng nghề |

### 9.4. Quy tắc kỹ thuật cần biết (mốc 4)

- **XP/streak không được tính ở mốc 4.** Mọi hoạt động phát sự kiện qua `learningEventsService`
  (`flashcard-review`, `quiz-submit`, `placement-complete`, …) với `processed: false`; **mốc 6** sẽ
  tiêu thụ để cộng XP và dựng lịch.
- **Nháp làm bài** (trắc nghiệm, kiểm tra đầu vào) lưu tự động nên **F5 không mất bài**; luyện tập
  hiện đáp án + giải thích **lưu sẵn trong ngân hàng câu hỏi** nên hiển thị giải thích **không** gọi AI.
- **Kéo–thả sắp xếp lộ trình** luôn giữ đúng thứ tự người học chọn nhưng **cảnh báo** khi vi phạm
  tiên quyết (nút "Tạo lại lộ trình" và "Áp dụng gợi ý" đều miễn phí, chạy bằng luật).
- **Màu sắc không bao giờ là tín hiệu duy nhất**: nút khái niệm trên sơ đồ có **biểu tượng + nhãn**
  mức thành thạo; radar lộ trình/kết quả đều kèm **bảng dữ liệu `sr-only`**.
- **Lưu trữ ở chế độ mock**: dữ liệu mốc 4 lưu theo tài khoản trong `localStorage`
  (`alh:learning-state:{userId}`) nên F5 vẫn còn; nút **"Đặt lại dữ liệu demo"** trong Cài đặt xoá
  **cả** dữ liệu mốc 4 **và** dữ liệu AI cố vấn (mốc 3). Chế độ API thật **không** dùng `localStorage`.
- **Dữ liệu mock mốc 4**: 76 khái niệm có quan hệ tiên quyết, 168 câu hỏi tiếng Việt (có câu code và
  KaTeX), 8 bộ thẻ, 9 hướng nghề với 12 câu khảo sát, cùng lượt làm bài/kết quả kiểm tra đầu vào mẫu (lưu ý: ngân hàng 168 câu hỏi, bộ thẻ, học liệu và diễn đàn là dữ liệu mẫu soạn cho demo, chưa được giảng viên duyệt chính thức).
- **Dùng chung khoá "khái niệm"**: câu hỏi, flashcard (qua `concept.deckIds`), tài liệu, video và bài
  luyện code (mốc 5) đều gắn `conceptId` — nhờ vậy mức thành thạo và sơ đồ kiến thức gộp được mọi
  nguồn bằng chứng.

---

## 10. Mốc 5 — Luyện code, chấm tự động, AI giải thích lỗi & tự luận

Mốc 5 khép vòng "học → luyện" bằng **bài luyện code có test case chấm tự động** và **bài tự luận
theo rubric**. Nguyên tắc quan trọng nhất: **đúng/sai do test case quyết định, KHÔNG bao giờ do AI**.
AI chỉ xuất hiện ở đúng hai nút được đánh dấu ⚡, và cả hai dùng **chung** bộ đếm quota theo ngày
giờ Việt Nam với mốc 2–4.

### 10.1. Trang mới

| Route | Nội dung chính |
| --- | --- |
| `/code` | Danh sách bài luyện code: lọc theo môn/chương/khái niệm/độ khó/ngôn ngữ/trạng thái, tìm kiếm, nhãn, tỉ lệ đạt, **bộ lọc đã lưu**, danh sách **ảo hoá** |
| `/code/[problemId]` | Đề bài (Markdown + KaTeX) · Gợi ý theo tầng · Bài nộp (lịch sử + so sánh 2 lần nộp) · Thảo luận; **Monaco** (nạp chậm) + console/kết quả từng test ở dưới |
| `/code/playground` | Trình soạn mã tự do (**không chấm điểm**) — nơi mốc 2 mở tới bằng "Mở trong trình luyện code" |
| `/essays` | Danh sách bài tự luận theo môn (đề bài, hạn nộp, rubric, trạng thái, số lần nộp) |
| `/essays/[assignmentId]` | Trình soạn Markdown có xem trước, đếm từ, tự lưu nháp, tệp đính kèm; tự kiểm tra miễn phí; phản hồi AI theo rubric; điểm chính thức của giảng viên |
| `/essays/review` | Hàng đợi chấm của giảng viên: bài nộp + điểm AI song song, sửa điểm từng tiêu chí, nhận xét, **Chốt điểm** |

Tích hợp với các mốc trước: **Ctrl+K** tìm được bài code và bài tự luận; **Dashboard** có thẻ
"Bài code nên làm tiếp" + số bài đã giải; **lộ trình** trỏ tới bài code và **tự hoàn thành mục** khi
bài được chấp nhận; **AI cố vấn** trả thêm liên kết bài luyện code liên quan; **thời gian học** của
phiên luyện code/viết tự luận đi qua đúng cơ chế heartbeat nên `/stats` khớp.

### 10.2. Ba kiểu chấm trong bản demo

| Kiểu (`judgeKind`) | Ngôn ngữ (bản demo) | Cách chạy | Nhãn hiển thị |
| --- | --- | --- | --- |
| `worker` | JavaScript | **THẬT** trong Web Worker bị giới hạn (không DOM, không mạng, tự ngắt khi quá 4 giây) | "Chạy thật (Worker)" |
| `sql` | SQL | **THẬT** bằng SQLite (`sql.js` / WASM) ngay trên trình duyệt, không cần mạng | "Chạy thật (SQLite)" |
| `simulated` | C, C++, Java, Python | **Mô phỏng xác định** (kiểm tra cú pháp cơ bản + giữ nguyên hàm bắt buộc) | "Chấm mô phỏng (demo)" |

Bản thật thay `simulated` bằng sandbox thật (Judge0/Docker) mà **không phải sửa giao diện**: mọi
thành phần gọi chấm chỉ biết interface `JudgeProvider` (`run`/`submit`). Hợp đồng chi tiết, ánh xạ
trạng thái sang Judge0, chính sách test ẩn/lời giải nằm ở `docs/API_CONTRACT.md` **mục 14**.

### 10.3. Luật thuần (đều có unit test)

| File | Nội dung |
| --- | --- |
| `src/lib/judge.ts` | Chuẩn hoá đầu ra (`15\n` = `15`), so kết quả SQL (theo thứ tự dòng hoặc đa tập), gộp trạng thái `compile_error > runtime_error > time_limit > wrong_answer > accepted`, điểm theo trọng số từng test, giới hạn kích thước mã, cooldown nộp bài |
| `src/lib/judge-sim.ts` | Chấm **mô phỏng xác định** cho C/C++/Java/Python: bắt lỗi cú pháp thường gặp (thiếu `;`, thiếu ngoặc, `int main` sai…) và yêu cầu giữ nguyên hàm bắt buộc |
| `src/lib/hints.ts` | Cổng mở gợi ý theo tầng + điều kiện xem lời giải (đã mở Gợi ý 2 và nộp đủ số lần) |
| `src/lib/explain-guard.ts` | Chính sách đầu ra của "AI giải thích lỗi": chỉ ra lỗi, giải thích nguyên nhân, gợi ý hướng sửa — **không** viết lại bài, cắt tối đa 12 dòng |
| `src/lib/essay-precheck.ts` | Tự kiểm tra tự luận **miễn phí**: độ dài, từ khoá bắt buộc, số nguồn tham chiếu, các phần bắt buộc |
| `src/lib/mastery.ts` | Nhận thêm nguồn bằng chứng **`code`** (`codeSolvedRatio`, `codeAttempts`, `codeSolutionViewed`) để tính mức thành thạo và vẽ sơ đồ kiến thức |

### 10.4. Bảng nút tốn lượt AI (mốc 2 → mốc 5)

| Mốc | Nút | Vị trí | Lượt AI | Ghi chú |
| --- | --- | --- | --- | --- |
| 2 | **Tóm tắt chương** | `/documents/[id]` | ⚡ **1 lượt** | Chương đã có tóm tắt ⇒ dùng lại **miễn phí** |
| 2 | **Tạo flashcard từ trang** | `/documents/[id]` | ⚡ **1 lượt** | Trang đã sinh thẻ ⇒ dùng lại **miễn phí** |
| 3 | **Hỏi AI** khi phải dùng model | `/advisor`, trình phát video | ⚡ **1 lượt** | FAQ / cache / diễn đàn / truy xuất tài liệu **miễn phí**; "Tạo lại câu trả lời" cũng tốn 1 lượt |
| 4 | **Sinh mới** (flashcard AI) | `/flashcards` | ⚡ **1 lượt** | Tài liệu đã có bộ thẻ AI ⇒ kho **dùng chung, miễn phí** |
| 4 | **Tinh chỉnh lộ trình bằng AI** | `/roadmap` | ⚡ **1 lượt** | Chỉ trả gợi ý để người học tự chọn |
| 5 | **AI giải thích lỗi** | `/code/[problemId]` | ⚡ **1 lượt** | Chỉ khi lỗi là biên dịch/chạy/sai kết quả; **lặp lại đúng lỗi cũ ⇒ "Giải thích có sẵn", miễn phí** |
| 5 | **Nhận phản hồi AI theo rubric** | `/essays/[assignmentId]` | ⚡ **1 lượt** | Chỉ chấm **tham khảo**; điểm chính thức vẫn do giảng viên chốt |
| — | *Tất cả phần còn lại* | mốc 2–5 | **0** | Nộp bài, chạy thử, xem lại kết quả, mở gợi ý, xem lời giải, tự kiểm tra tự luận, lưu nháp, tải tệp đính kèm, danh sách/bộ lọc, thống kê |

Mọi nút tốn lượt đều có biểu tượng **tia sét** + chú thích "Tốn 1 lượt AI", xác nhận trước khi chạy
và dùng **cùng** bộ đếm quota (làm mới lúc 00:00 giờ Việt Nam). Khi hết lượt, ứng dụng chuyển sang
đường **miễn phí** (FAQ/tài liệu/gợi ý/cache) thay vì báo lỗi.

### 10.5. Quy tắc kỹ thuật cần biết (mốc 5)

- **Mã người học không bao giờ chạy trên luồng chính**: JavaScript chỉ chạy trong Web Worker bị
  giới hạn (che `fetch`/`XMLHttpRequest`/`WebSocket`/`document`/`window`), bị `terminate()` khi quá
  thời gian ⇒ vòng lặp vô hạn **không** treo giao diện (đã có kiểm thử đầu-cuối).
- **Giới hạn an toàn**: tối đa 20 000 ký tự / 500 dòng mã nguồn, đầu ra cắt ở 4 000 ký tự, cooldown
  nộp bài 10 giây, tối đa 40 test/bài; mã C/Java có nhãn **"Chấm mô phỏng (demo)"** để không gây
  hiểu nhầm về kết quả.
- **Không rò rỉ test ẩn và lời giải**: test ẩn chỉ hiện `*` (kể cả trong lịch sử nộp bài); gợi ý trả
  theo tầng và **mỗi tầng đều phải xác nhận**; lời giải chỉ mở khi đã mở Gợi ý 2 và nộp đủ số lần;
  đã xem lời giải trước khi đạt thì bài bị đánh dấu để **mốc 6 không cộng điểm thưởng**.
- **AI giải thích lỗi gửi rất ít dữ liệu**: thông báo lỗi đã cắt + tối đa 40 dòng mã quanh vị trí
  lỗi + ngôn ngữ + tiêu đề bài, kèm **bản xem trước chính xác** trước khi gửi; kết quả bị chặn nếu
  cố viết lại cả bài. Lần gọi lại đúng lỗi cũ dùng **kho chung** nên **không** tốn thêm lượt.
- **Tự luận hai tầng**: tự kiểm tra bằng luật là **miễn phí**; phản hồi AI theo rubric tốn 1 lượt và
  luôn gắn nhãn **"Điểm tham khảo do AI"**; giảng viên sửa từng tiêu chí rồi **Chốt điểm** — điểm
  chính thức **không** bị ghi đè trừ khi giảng viên **mở lại** (mọi lần sửa đều ghi vào lịch sử).
- **Tệp đính kèm**: chỉ nhận `.pdf`/`.docx`, tối đa 20 MB, kiểm tra loại/kích thước trước khi tải.
- **Phím tắt**: `Ctrl+Enter` chạy thử, `Ctrl+Shift+Enter` nộp bài — không xung đột với phím tắt của
  trình phát video (mốc 2) và không lặp lại của sổ tìm kiếm `Ctrl+K`.
- **Lưu trữ ở chế độ mock**: trạng thái mốc 5 lưu theo tài khoản trong `localStorage`
  (`alh:learning-state:{userId}`). Vì **bài nộp tự luận là dữ liệu dùng chung** giữa sinh viên và
  giảng viên nên chúng nằm ở khoá riêng `alh:learning-state:__shared`; đổi vai trò sẽ **xoá bộ nhớ
  đệm truy vấn** để tránh hiển thị dữ liệu cũ của tài khoản trước. Chế độ API thật **không** dùng
  `localStorage` — server là nguồn sự thật duy nhất.
- **Dữ liệu mock mốc 5**: 33 bài luyện code tiếng Việt (24 bài mô phỏng cho C/C++/Java/Python, 3 bài
  JavaScript chạy thật, 6 bài SQL chạy thật) với đề bài Markdown + KaTeX, ràng buộc, ví dụ, mã khung
  theo từng ngôn ngữ, test công khai + test ẩn, lời giải tham khảo và 3 tầng gợi ý; 5 đề tự luận có
  rubric 4 tiêu chí và 4 bài nộp mẫu. Tài khoản demo `2300273` khởi đầu với **0 bài code đã giải**.

---

## 11. Mốc 6 — Cộng đồng & công cụ bổ trợ

Mốc 6 mở vòng "học cùng người khác" bằng **diễn đàn hỏi–đáp, nhóm học tập, đóng góp học liệu
có giảng viên duyệt**, kèm **cụm công cụ cá nhân** (ghi chú riêng tư, lịch & deadline, đồng hồ
Pomodoro, thành tích & XP) và **tìm kiếm toàn cục Ctrl+K**. Toàn bộ trải nghiệm dùng chung
hợp đồng `services` của mốc 1; chi tiết ánh xạ endpoint nằm ở `docs/API_CONTRACT.md` **mục 16**.

### 11.1. Trang mới

| Route | Nội dung chính |
| --- | --- |
| `/forum`, `/forum/[id]` | Danh sách câu hỏi (tab Tất cả / Của tôi / Chưa được trả lời, lọc môn & tag, tìm kiếm), **gợi ý câu hỏi tương tự TRƯỚC khi đăng** (miễn phí), chi tiết câu hỏi + trả lời + bình chọn + **Chọn đáp án** |
| `/groups`, `/groups/[id]` | Nhóm học tập: tạo, tham gia bằng mã mời, rời nhóm; phòng thảo luận có **tin nhắn chưa đọc**, kiểm duyệt **từ bị cấm** |
| `/contributions` | Nộp tài liệu (tải file hoặc liên kết ngoài), 4 tab trạng thái (Chờ duyệt / Đã duyệt / Từ chối / Cần chỉnh sửa), **giảng viên duyệt / yêu cầu chỉnh sửa / từ chối** qua hộp thoại xác nhận, **bình chọn ⭐** học liệu đã duyệt |
| `/notes` | **Ghi chú riêng tư** theo người dùng: lọc theo nguồn (tổng quát/video/PDF/môn học), tag, ghim lên đầu, màu thẻ, xoá qua hộp thoại xác nhận |
| `/calendar` | Bảng nổi gợi ý **deadline gần nhất**, chips tổng hợp (Quá hạn / Trong 7 ngày / Đã hoàn thành), lọc loại sự kiện, đánh dấu hoàn thành, tạo sự kiện cá nhân và **Xuất .ics** dùng `lib/ics` (Google/Outlook/Apple Calendar) |
| `/search` | Trang tìm kiếm toàn cục: chế độ **từ khoá / ngữ nghĩa**, lọc theo nguồn, gợi ý dựa trên lịch sử, **xoá lịch sử** |
| `/notifications`, `/achievements` | Sổ thông báo (đánh dấu đã đọc toàn bộ) và **Thành tích & XP**: tổng XP, chuỗi ngày liền, huy hiệu mở khoá, **bảng xếp hạng ẩn danh** (giảng viên không vào bảng xếp hạng) |
| **Ctrl+K** | Bảng lệnh cũ + nhóm **"Kết quả toàn hệ thống"** (`searchService`, ≥ 2 ký tự): tài liệu/video, bộ thẻ, bài code, câu hỏi diễn đàn, ghi chú, nhóm… |

Dashboard bổ sung thẻ **"Gợi ý hôm nay"** (lịch deadline của tuần); các thẻ XP/chuỗi ngày/mở
huy hiệu **trỏ thẳng tới `/achievements`**; cố vấn AI có nút
**"Đăng lên diễn đàn"** điền sẵn câu hỏi vào `/forum` (prefill).

### 11.2. Luật cộng đồng (đều có unit test)

- **Chọn đáp án** chỉ chủ câu hỏi được thực hiện, **không tự chọn chính bài của mình**, và
  **đáp án AI** (`isAiGenerated`) không được chọn — XP `answer-accepted` thuộc về **tác giả đáp án**.
- **"Để AI trả lời"** là nút ⚡ tốn **1 lượt AI** (giữ nguyên cơ chế quota của mốc 3) và mở qua
  hộp thoại xác nhận; gợi ý câu hỏi tương tự trước khi đăng **miễn phí**.
- **Duyệt/từ chối/yêu cầu chỉnh sửa** đóng góp **chỉ giảng viên (admin)**; sinh viên không thấy
  nút duyệt. Duyệt cộng +40 XP cho **người đóng góp** một lần (XP cấp cho người khác
  **do server sinh** — xem ghi chú g ở `docs/API_CONTRACT.md` mục 16.7). Không tự
  đánh giá bài của chính mình.
- **Tin nhắn nhóm** lọc từ bị cấm (`MODERATION.bannedWords`, ví dụ "mua điểm").
- **Pomodoro** đếm phiên 25/5 riêng biệt — không cộng XP cho thời gian học video/PDF
  (tránh "treo video + chạy Pomodoro").

### 11.3. Tài khoản demo của mốc 6

Giữ nguyên danh sách đăng nhập ở **mục 2** (mật khẩu chung `123456`: sinh viên `2300273`,
giảng viên `GV0219`, quản trị `AD0001`) — hoặc dùng **chuyển vai trò nhanh** trên topbar ở
chế độ mock. Luồng mốc 6 nên kiểm bằng hai vai trò:

1. Đăng nhập `2300273`: đặt câu hỏi diễn đàn, gửi tin nhóm, nộp đóng góp, tạo ghi chú,
   xuất `/calendar` ra `.ics`, thử `Ctrl+K`;
2. Chuyển `GV0219`: duyệt đóng góp qua hộp thoại xác nhận (+40 XP thuộc về sinh viên
   `2300273`), kiểm tra giảng viên **không xuất hiện** trong bảng xếp hạng ẩn danh.

---

## 12. Phân quyền & trạng thái phát triển

- Ma trận quyền ở `src/lib/permissions.ts`; kiểm tra bằng `can()` / `canAny()` / `canAll()`.
- Bảo vệ route: `src/middleware.ts` (cookie, chế độ thật) + `<RequireAuth>` (client, cả hai chế độ).
- Menu sidebar hiển thị **toàn bộ** hạng mục của dự án. Hạng mục thuộc mốc sau được làm mờ kèm
  nhãn mốc (ví dụ `M2`) và khi bấm sẽ hiện thông báo thay vì dẫn tới trang trống — bản demo
  **trung thực** về phạm vi từng mốc (`src/components/common/route-link.tsx`).

---

## 13. Đa ngôn ngữ & giao diện

- `next-intl` với `localePrefix: 'always'`: mọi URL đều có `/vi` hoặc `/en`. Truy cập `/` sẽ
  được chuyển tới `/vi` (ngôn ngữ mặc định).
- Toàn bộ chuỗi hiển thị nằm trong `src/messages/vi.json` và `src/messages/en.json`.
  **Giữ hai tệp khoá đồng bộ** khi thêm chữ mới.
- Dark mode bằng `next-themes` (class `dark` trên `<html>`), hỗ trợ "theo hệ thống".
- Cài đặt giao diện được lưu lại (`localStorage`): cỡ chữ, giảm chuyển động, thu gọn sidebar.

---

## 14. Kiểm thử

```bash
npm test                # 1.007 test đơn vị + component (93 tệp): luật thuần/mock mốc 1–8c,
                        # chấm code, chống gian lận, UI forum/nhóm/ghi chú/lịch/tìm kiếm...
npm run lint            # ESLint: 0 warning/error
npm run typecheck       # tsc --noEmit
npm run test:e2e        # Playwright 53 test / 11 tệp, production build, 1 worker
```

- **Vitest**: cấu hình ở `vitest.config.ts`, thiết lập chung ở `vitest.setup.ts`
  (jest-dom + giả lập `matchMedia`, `IntersectionObserver`, `ResizeObserver`).
  `study-clock.test.ts` dùng **fake timer** để mô phỏng vòng lặp 1 giây của
  `use-study-tracker`. Kiểm thử mốc 3 gồm: chuẩn hoá/khoá cache câu hỏi, quota theo ngày giờ
  Việt Nam, bộ đọc–hiển thị trích dẫn `[n]`, **thứ tự và ngưỡng của `ai-router`** (chỉ hai bước
  model mới tốn lượt, hết lượt thì chuyển đường miễn phí, chế độ gia sư gợi mở), mock service
  (chỉ model trừ lượt, ghi cache rồi hỏi lại miễn phí, phản hồi/báo lỗi/chuyển giảng viên) và
  kiểm thử component (`ChatComposer`, nhãn nguồn, thẻ trích dẫn, chip quota) qua
  `src/test/render-with-providers.tsx`.
- Kiểm thử mốc 4 gồm:
  - **Thuật toán thuần**: `sm2` (chuỗi khoảng cách chuẩn, khi quên mất chuỗi, sàn `EF = 1.3`,
    ranh giới ngày giờ UTC+7, hàm thuần/không sửa đầu vào), `quiz-scoring` (chấm đúng/sai, trộn
    tái lập theo `seed`), `placement` (chọn câu thích ứng, phủ hết chủ đề, điều kiện dừng),
    `roadmap` (không vi phạm tiên quyết, không vượt giờ/tuần, mục tiêu khác nhau cho lộ trình khác
    nhau, đầu vào rỗng), `mastery` (thiếu dữ liệu ⇒ *chưa học*, dữ liệu mâu thuẫn, suy giảm theo
    thời gian), `knowledge-gaps` (chu trình bị từ chối, nhiều đường tiên quyết, khái niệm cô lập),
    `career` (điểm phù hợp, lí do, kỹ năng còn thiếu), `graph-layout` (phân tầng, tie-break xác định).
  - **Mock service mốc 4** (`src/services/mock/__tests__/learning-services.test.ts`): flashcard +
    ôn SM-2 + CSV, ngân hàng câu hỏi + chấm lượt làm, kiểm tra đầu vào, lộ trình, mức thành thạo,
    lỗ hổng, nghề nghiệp, cùng quy tắc **chỉ hai nút tốn lượt AI**.
  - **Component** (`src/components/features/flashcards/__tests__/`): phiên ôn thẻ (Space lật,
    1–4 chấm điểm, Z hoàn tác, nhãn khoảng ôn dưới 4 nút), khung câu hỏi trắc nghiệm (hiện đáp án
    đúng/sai) và biểu đồ radar (có bảng dữ liệu `sr-only`).
  - Kiểm thử mốc 5 gồm:
    - **Luật chấm thuần**: `judge` (chuẩn hoá đầu ra, so kết quả SQL theo thứ tự dòng/đa tập, gộp
      trạng thái `compile_error > runtime_error > time_limit > wrong_answer > accepted`, điểm theo
      trọng số từng test, giới hạn kích thước mã, cooldown nộp bài), `judge-sim` (bắt lỗi cú pháp
      C/Java, buộc giữ nguyên hàm bắt buộc), `hints` (cổng mở gợi ý theo tầng + điều kiện xem lời
      giải), `explain-guard` (không viết lại bài, cắt 12 dòng, suy vị trí lỗi), `essay-precheck`
      (độ dài/từ khoá/nguồn tham chiếu/các phần bắt buộc), `mastery` (bằng chứng `code` +
      phạt "đã xem lời giải").
    - **Mock service mốc 5** (`services/mock/__tests__/code-services.test.ts`,
      `essay-services.test.ts`, `services/judge/__tests__/mock-judge.test.ts`): SQL chấm bằng
      `sql.js` thật, JavaScript chạy trong Worker, mô phỏng C, kết quả rỗng ⇒
      `compile_error`/`runtime_error`, ưu tiên trạng thái, điểm theo trọng số, AI giải thích lỗi
      (tốn 1 lượt, kho chung miễn phí, hết lượt ⇒ `outOfQuota`), gợi ý/xem lời giải theo điều kiện,
      nộp tự luận + phản hồi AI + chốt điểm.
    - **Component** (`src/components/features/code/__tests__/`, `.../essays/__tests__/`): bảng kết
      quả từng test (**test ẩn chỉ hiện `*`**), panel gợi ý theo tầng (cổng + xác nhận), form tự
      luận (đếm từ, tự kiểm tra miễn phí, gửi kèm xác nhận chi phí) và `ConfirmDialog` (mở được với
      **cả hai** dạng mô tả — chuỗi/phần tử React — và khoá nút khi đang xử lý).
  - **"Mở mọi hộp thoại xác nhận của ứng dụng"** (`src/components/common/__tests__/confirm-dialog.test.ts`):
    quét **tĩnh** toàn bộ thẻ `<ConfirmDialog>` trong `src/` (30 hộp thoại), chắc chắn mỗi hộp đều có
    tiêu đề + hành động xác nhận, `description` không bao giờ là mảng/đối tượng (lỗi Radix Slot đã
    từng làm vỡ hộp thoại ở mốc 4), và số lượng phải khớp con số đã ghi ⇒ thêm hộp thoại mới bắt
    buộc phải cập nhật test.
- **Playwright**: cấu hình ở `playwright.config.ts`, chạy trên **production
  build** (`next start`) với dữ liệu mock, **1 worker**, không retry khi chạy tay.
  Cài trình duyệt lần đầu: `npx playwright install chromium`.
  - `e2e/smoke.spec.ts` — chuyển hướng khi chưa đăng nhập, đăng nhập sinh viên/giảng viên
    (từ mốc 6, toàn bộ mục trong điều hướng sinh viên đều khả dụng — test kiểm tra
    nav không còn mục khoá và các mục cộng đồng/công cụ đều là link thật).
  - `e2e/milestone2.spec.ts` — luồng đầy đủ **đăng nhập bằng mã sinh viên → thêm link YouTube
    → chờ trạng thái "Sẵn sàng" → mở video → tạo điểm ghi nhớ → mở lại từ `/bookmarks` đúng
    giây**; video tải lên phát bằng tệp mẫu nội bộ (phụ đề + cổng hoàn thành đúng ngưỡng);
    giảng viên soạn nội dung bài giảng (khối, KaTeX/code, lịch sử phiên bản) và sinh viên chỉ
    đọc; trang thống kê + xuất CSV.
  - `e2e/milestone3.spec.ts` — **hỏi FAQ (miễn phí, nhãn `Từ FAQ`) → hỏi câu theo tài liệu
    (−1 lượt, có trích dẫn) → bấm trích dẫn video mở đúng giây (`?t=2400`) → hỏi câu ngoài phạm
    vi (`Không tìm thấy trong tài liệu` + 3 lựa chọn) → tải lại trang vẫn thấy hội thoại**; và
    panel "Hỏi AI" trong trình phát video nhận đúng ngữ cảnh tài liệu, nút "Hỏi AI về đoạn này"
    trên dòng phụ đề điền sẵn câu hỏi.
  - `e2e/milestone4.spec.ts` — **đăng nhập bằng mã sinh viên → ôn 3 thẻ tới hạn (mỗi nút đánh giá
    hiện khoảng ôn, khoảng ôn đổi theo trạng thái từng thẻ) → kết thúc phiên → số thẻ tới hạn giảm
    đúng 3**; và **vào thi thử → nộp bài → xem lại từng câu (đáp án đúng + giải thích) → làm bài
    kiểm tra đầu vào → xem radar theo chủ đề → tạo lộ trình từ kết quả → mở sơ đồ kiến thức thấy
    khái niệm lỗ hổng trong bảng dữ liệu → tải lại trang (F5) dữ liệu vẫn còn**.*
  - `e2e/milestone5.spec.ts` — **bài SQL chạy thật: nộp sai (bảng kết quả từng test, test ẩn chỉ
    hiện `*`) → sửa → "Đã đạt" + lịch sử 2 lần nộp → mở Gợi ý 1 rồi Gợi ý 2 qua hộp thoại xác
    nhận**; **bài C mô phỏng: lỗi biên dịch kèm nhãn "Chấm mô phỏng (demo)" → "AI giải thích lỗi"
    (−1 lượt) → lặp lại đúng lỗi cũ dùng "Giải thích có sẵn" (số lượt không đổi)**; **tự luận: nộp
    miễn phí → tự kiểm tra miễn phí → phản hồi AI (−1 lượt) → đăng nhập giảng viên sửa điểm rồi
    "Chốt điểm" → quay lại sinh viên thấy điểm chính thức → F5 dữ liệu vẫn còn**; **JavaScript chạy
    THẬT trong Web Worker: mã đúng được "Đã đạt", vòng lặp vô hạn bị dừng vì quá thời gian mà
    giao diện vẫn dùng được**. Nội dung Monaco được thay bằng cách **dán** (cấp quyền
    `clipboard-read`/`clipboard-write`) vì Monaco tự đóng ngoặc/tự thụt lề khi gõ nhiều dòng.
  - `e2e/milestone6.spec.ts` — **diễn đàn: đặt câu hỏi có gợi ý câu hỏi tương tự trước khi đăng,
    người lạ không chọn được đáp án**; **nhóm: gửi tin nhắn bình thường, từ bị cấm bị chặn**;
    **đóng góp: sinh viên không có nút duyệt → giảng viên duyệt qua hộp thoại xác nhận**;
    **ghi chú: tạo qua dialog**; **lịch: Xuất .ics tải được tệp VEVENT**; **Ctrl+K: nhóm
    "Kết quả toàn hệ thống"**; smoke cụm công cụ (thành tích, thông báo, Pomodoro).
  - Vì chạy trên production build, không cần “làm nóng” route như dev server.
    Cấu hình hiện dùng **1 worker** để tránh tranh CPU giữa Web Worker chấm
    JavaScript và bài Pomodoro dài; thời gian chờ `expect` mặc định 30 giây.
    Ba lần chạy 8c liên tiếp: **53/53 pass, 0 flaky** (`TESTING.md`).

---

## 15. Lộ trình phát triển (8 mốc)

| Mốc | Phạm vi | Trạng thái |
| --- | --- | --- |
| 1 | Nền tảng: design system, layout, xác thực & phân quyền, i18n/theme, tầng dịch vụ, DB mock, **trang tổng quan sinh viên (6.1)**, trang cá nhân, cài đặt, hợp đồng API | ✅ Hoàn thành |
| 2 | Thư viện học liệu (`/library`), trình xem PDF (`/documents/[id]`), trình phát video (`/video/[id]`), ghi chú neo theo đoạn & theo thời điểm, **ghi nhận thời gian học thực** cho video/PDF, thống kê học tập + xuất CSV (`/stats`), trang **Ghi nhớ** (`/bookmarks`). Kèm **Bổ sung B** (nội dung bài giảng dạng block dưới video/PDF, soạn thảo tại chỗ, tự lưu nháp, lịch sử phiên bản) và **Bổ sung C** (điểm ghi nhớ theo thời điểm video, mở lại đúng giây) | ✅ Hoàn thành |
| 3 | AI cố vấn học tập (`/advisor`): hội thoại + tiện ích nổi, 4 chế độ (RAG · gia sư gợi mở · giải thích code · hướng nghiệp), 5 phạm vi truy xuất, đường ống tiết kiệm (FAQ → cache → diễn đàn → truy xuất tài liệu → model nhỏ/mạnh), **trích dẫn bắt buộc** mở đúng trang/giây, nhãn nguồn minh bạch, quota theo ngày giờ Việt Nam, gợi ý câu hỏi miễn phí, tích hợp vào trình xem PDF/trình phát video và `Ctrl+K` | ✅ Hoàn thành |
| 4 | Học tập thích ứng & luyện tập: flashcard SM-2 (`/flashcards`), trắc nghiệm & thi thử (`/quiz`), kiểm tra đầu vào thích ứng (`/placement`), lộ trình cá nhân hoá (`/roadmap`), sơ đồ kiến thức + lỗ hổng (`/knowledge-graph`), cố vấn nghề nghiệp (`/career`); toàn bộ logic thích ứng là **luật thuần có unit test, không gọi AI** | ✅ Hoàn thành |
| 5 | Luyện code & tự luận: trang **Luyện code** (`/code`) + trình soạn **Monaco**, chạy thử (`Ctrl+Enter`) & nộp bài (`Ctrl+Shift+Enter`), **chấm tự động** theo 3 kiểu (JavaScript trong Web Worker · SQL qua `sql.js` · C/C++/Java/Python mô phỏng có nhãn demo), test ẩn không lộ dữ liệu, gợi ý theo tầng + lời giải có điều kiện, **AI giải thích lỗi** (1 lượt), **tự luận** (`/essays`) với tự kiểm tra miễn phí + phản hồi AI theo rubric (1 lượt) + **chốt điểm chính thức** của giảng viên | ✅ Hoàn thành |
| 6 | Cộng đồng & công cụ bổ trợ: diễn đàn hỏi–đáp (`/forum`), nhóm học (`/groups`), đóng góp học liệu có duyệt (`/contributions`), ghi chú riêng tư (`/notes`), lịch & deadline + xuất `.ics` (`/calendar`), Pomodoro + thành tích & XP + thông báo, **tìm kiếm toàn cục Ctrl+K + `/search`** — luật cộng đồng đều có unit test | ✅ Hoàn thành |
| 7 | Bảng điều khiển giảng viên & quản trị: tổng quan lớp, sinh viên nguy cơ, duyệt nội dung, ticket → FAQ, quản lý người dùng/khoá, **chi phí AI**, đánh giá RAG, cấu hình tính năng | ✅ Hoàn thành |
| 8 | Kiểm thử, tối ưu hiệu năng, bảo mật, dữ liệu demo, ảnh chụp và tài liệu bàn giao. Gồm **8b** (route-level lazy loading, dọn hợp đồng mock) và **8c** (tách message theo tuyến, skeleton/CLS, facade YouTube, chống gian lận, seed demo, audit, 3 lần E2E) | ✅ Hoàn thành |

---

## 16. Yêu cầu phi chức năng đã xử lý (mốc 1–6)

- Nạp chậm (lazy) các thư viện nặng bằng `next/dynamic`: Monaco (trình luyện code), `react-pdf`
  (trình đọc tài liệu), React Flow (sơ đồ kiến thức).
- Danh sách dài được **ảo hoá** bằng `@tanstack/react-virtual` (thư viện học liệu, danh sách
  phiên học, danh sách hội thoại AI) để cuộn mượt với hàng trăm mục.
- Nội dung Markdown của nội dung bài giảng **và của câu trả lời AI** đều được **làm sạch**
  (`rehype-sanitize`, không bật `rehype-raw`) trước khi render KaTeX/highlight; khối code tô sáng
  theo từng dòng bằng `highlight.js/lib/core` với danh sách ngôn ngữ giới hạn
  (C/C++/Java/Python/SQL/JavaScript).
- Bộ lọc của thư viện, trang ghi nhớ và tuỳ chọn của AI cố vấn (hội thoại đang mở, chế độ, phạm vi,
  bản nháp) được lưu lại giữa các lần truy cập (`localStorage`).
- Xuất CSV ở client bằng `Blob` kèm BOM `\uFEFF` để Excel đọc đúng tiếng Việt
  (`thoi-gian-hoc-<khoảng>.csv`).
- Chia nhỏ mã theo route (Next.js App Router) và dùng skeleton cho mọi trạng thái tải.
- Ranh giới lỗi: `global-error.tsx`, `[locale]/error.tsx`, và `ErrorBoundary` cho từng trang.
- Băng-rôn ngoại tuyến + hàng đợi gửi lại khi có mạng.
- Không lưu token nhạy cảm trong `localStorage` (chế độ thật dùng cookie httpOnly).
- Xác thực loại/kích thước tệp tải lên tập trung ở `src/lib/constants.ts` (`FILE_LIMITS`).
- Sẵn sàng PWA: `manifest.webmanifest`, `sw.js` (bỏ qua `/api` và payload RSC để tránh
  phục vụ dữ liệu cũ), `offline.html`, bộ icon SVG.
- Truy cập (a11y): điều hướng bàn phím, `aria-*`, liên kết "chuyển tới nội dung chính",
  vòng focus thống nhất, tôn trọng lựa chọn "giảm chuyển động".
- **AI cố vấn (mốc 3)**: giới hạn ký tự ở ô nhập, chặn gửi trùng câu hỏi, khoá gửi trong lúc
  đang trả lời, `aria-live` để đọc dần câu trả lời khi streaming, chip quota cập nhật tức thời,
  nút "Dừng" huỷ được dòng đang phát, và **hết lượt vẫn dùng được** các kênh miễn phí.
- **Học tập thích ứng (mốc 4)**: React Flow và Recharts chỉ được nạp khi vào trang (dynamic import);
  danh sách thẻ trong bộ thẻ **ảo hoá**; **màu không bao giờ là tín hiệu duy nhất** (nút sơ đồ có
  biểu tượng + nhãn, radar có bảng dữ liệu `sr-only`); phiên ôn thẻ và khung trắc nghiệm chạy hoàn
  toàn bằng **bàn phím** (Space lật, 1–4 chấm, Z hoàn tác, phím tắt đánh dấu/nộp bài); nháp làm bài
  và bộ lọc sơ đồ/trạng thái lộ trình được lưu giữa các lần truy cập.
- **Luyện code & tự luận (mốc 5)**: Monaco và `sql.js` (WASM) chỉ được nạp khi vào trang luyện code;
  mã JavaScript chỉ chạy trong **Web Worker bị giới hạn** (không DOM, không mạng) và bị
  `terminate()` khi quá thời gian nên không treo giao diện; danh sách bài code **ảo hoá**; bảng kết
  quả từng test có `aria-label` + dòng mô tả và **không** dùng màu làm tín hiệu duy nhất (mỗi trạng
  thái có nhãn riêng); Monaco bật chế độ đọc màn hình (`accessibilitySupport: 'auto'` + `ariaLabel`).
- **An toàn dữ liệu (mốc 5)**: test ẩn chỉ hiện `*` (kể cả trong lịch sử nộp bài); lời giải và gợi ý
  cấp 3 không bao giờ trả về khi chưa đủ điều kiện; câu trả lời AI ("AI giải thích lỗi", "phản hồi AI
  theo rubric") và nhật ký sử dụng AI đều có nhãn nguồn rõ ràng; đề bài/nội dung tự luận/đề bài khi
  render đều đi qua **làm sạch Markdown** (`rehype-sanitize`, không bật `rehype-raw`) và khối code chỉ
  hiển thị **dưới dạng văn bản** có tô sáng.

---

## 17. Tài liệu liên quan

- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) — hợp đồng API đầy đủ để nối backend thật:
  quy ước chung, mã lỗi, phân trang, và từng endpoint theo module (mốc 3 ở **mục 12**, gồm
  streaming SSE, quota, phân luồng tiết kiệm, trích dẫn và phiếu chuyển giảng viên; mốc 4 ở
  **mục 13**, gồm flashcard/review, ngân hàng câu hỏi & lượt làm bài, kiểm tra đầu vào, lộ trình,
  mức thành thạo & sơ đồ kiến thức, cố vấn nghề nghiệp, sự kiện học tập và bảng *"ai tính gì"*;
  mốc 5 ở **mục 14**, gồm `JudgeProvider`, ba kiểu chấm, trạng thái/điểm/giới hạn, chính sách test
  ẩn & lời giải, gợi ý theo tầng, "AI giải thích lỗi" kèm kho chung, tự luận & chốt điểm của
  giảng viên, và tích hợp mốc 4/6).
- Mục **8** của tài liệu này mô tả kiến trúc AI cố vấn: bảng thứ tự phân luồng, bảng nhãn nguồn
  và các quy tắc kỹ thuật cần biết (streaming, `alh:seek-to`, lưu trữ mock theo tài khoản).
  Mục **9** mô tả mốc 4 (thuật toán thuần có unit test và bảng nút tốn lượt AI). Mục **10** mô tả
  mốc 5: các trang mới, ba kiểu chấm trong bản demo, luật chấm thuần và **bảng nút tốn lượt AI từ
  mốc 2 tới mốc 5**.
- `src/messages/vi.json` + `src/messages/en.json` — nguồn chuỗi hiển thị (hai tệp phải
  **đồng bộ khoá**; hiện tại 3.602 khoá mỗi tệp). Build sinh
  `public/messages/<locale>/<route>.json`; core dùng 23 namespace.
- `e2e/*.spec.ts` — kịch bản kiểm thử đầu-cuối, đọc như tài liệu luồng người dùng thực tế.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — kiến trúc và quyết định kỹ thuật.
- [`TESTING.md`](TESTING.md) — chiến lược test và kết quả 8c.
- [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) — kịch bản trình diễn.
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md), [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md),
  [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

---

## 18. Bàn giao Mốc 8b–8c

### 18.1. Tóm tắt kết quả

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---:|
| First Load JS 9 route nặng (8b) | 5.706 → 900 kB (−84,2%) | `docs/perf/build-final-8b-5.log` |
| First Load JS 9 route (8c) | 900 → 909 kB (+1 kB/route do i18n) | `docs/perf/build-after-8c-5.log` |
| Tổng JS thực tế (Lighthouse) | video −58,6%; dashboard −4,9%; code −3,5%; advisor −1,3% | `docs/perf/lighthouse-after-8c-comparison.json` |
| Video mobile | P 0,31 → 0,44; TBT 45,7 → 3,9 s; CLS 0,169 → **0,064** | cùng tệp |
| Dashboard mobile | P 0,43 → 0,45; TBT 6,4 → 3,4 s | cùng tệp |
| Advisor mobile | P 0,44 → 0,44; TBT 5,6 → 4,1 s | cùng tệp |
| Code mobile | P 0,42 → 0,45; TBT 11,3 → 3,2 s | cùng tệp |
| Vitest | **93 tệp / 1.007 test pass** | `docs/perf/vitest-after-8c.log` |
| Playwright | **53/53 pass × 3 lần**, 1 worker, **0 flaky** | `docs/perf/e2e-run{1,2,3}-8c.log` |
| CSP/header | 6/6 pass; script không `unsafe-inline`/`unsafe-eval` | `e2e/security-csp.spec.ts` |
| Axe | 8/8 tổ hợp pass; 0 serious/critical | `e2e/accessibility.spec.ts` |
| Chống gian lận | 7/7 tình huống | `src/services/mock/__tests__/anti-cheat-integration.test.ts` |
| Seed demo | 13 SV, DH12–DH15, 2.302 log AI (60 ngày/SV), 30 câu hỏi, 6 nhóm, 12 bài nộp | `docs/perf/demo-seed.json` |
| Ảnh chụp | 40 ảnh sáng/tối × desktop/mobile | `docs/screenshots/index.json` |
| Audit | 19 finding (3 Critical, 6 High); production 10 (1 Critical) | `docs/SECURITY_AUDIT.md` |

### 18.2. Điều đã làm trong 8c

- **Tách bản dịch theo tuyến**: `public/messages/<locale>/<route>.json` +
  `RouteMessagesBoundary`, chỉ nạp namespace lõi và namespace của route; sửa lỗi
  thiếu bản dịch khi chuyển trang phía client.
- **Skeleton giữ chỗ**: dashboard, video 16:9, advisor, code, panel chat; đạt
  CLS < 0,1 cho video/advisor.
- **YouTube facade**: iframe chỉ tạo sau click; giảm mạnh TBT/JS transfer của
  video.
- **Chống gian lận ở tầng mock**: fast-forward, tab treo, hai tab, ôn thẻ lặp,
  nộp trùng, tự vote; 7 test tích hợp.
- **Dữ liệu demo có chủ đích**: seed 13 sinh viên đủ 4 khoá, 60 ngày log AI,
  diễn đàn, nhóm, bài nộp; nút đặt lại dữ liệu demo có E2E.
- **Mốc 8c E2E**: đăng ký mã mới, hành trình sinh viên đầy đủ, giảng viên →
  quản trị, đặt lại demo.
- **Bảo mật**: CSP static/dynamic ghi lại nguyên văn; nonce mới mỗi request;
  offline.html có CSP riêng; audit từng gói Critical/High và kế hoạch major.
- **Bàn giao**: README, `ARCHITECTURE.md`, `TESTING.md`, `DEMO_SCRIPT.md`,
  `docs/PERFORMANCE.md`, `docs/SECURITY_AUDIT.md`, `docs/KNOWN_LIMITATIONS.md`,
  `docs/screenshots/`.

### 18.3. Điều chưa đạt (nói thẳng)

- **Điểm Lighthouse mobile vẫn 0,44–0,45**, LCP 7,9–9,0 s. TBT/CLS/byte đã cải
  thiện nhưng chưa đủ để gọi là “nhanh” trên mobile.
- **First Load JS 101 kB không phải tổng JS**: view động tải thêm ~500 kB; còn
  **32 route > 450 kB** vì barrel service/mock DB. Kế hoạch ở
  `docs/PERFORMANCE.md` §4.
- **`unused-javascript` không giảm** (dashboard/code/advisor +84/+85 B).
- **Audit còn 3 Critical/6 High**, tất cả fix là major; chưa nâng vì rủi ro phá
  vỡ. Chi tiết và lộ trình ở `docs/SECURITY_AUDIT.md`.
- **Chưa có backend thật/CI**: E2E và Lighthouse đo mock trình duyệt; chống gian
  lận mới ở client.
- **Ảnh dark mode**: một số biểu đồ có thể tương phản thấp; chưa có visual
  regression.

### 18.4. Tài liệu bàn giao

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — kiến trúc, luồng dữ liệu, quyết định.
- [`TESTING.md`](TESTING.md) — chiến lược test, kết quả 3 lần E2E, Lighthouse.
- [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) — kịch bản trình diễn 12–15 phút.
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) — số đo, 32 route nặng, 689/729.
- [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) — CSP, audit, major plan.
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — giới hạn và việc
  backend cần làm.
- [`docs/screenshots/index.json`](docs/screenshots/index.json) — chỉ mục 40 ảnh.


