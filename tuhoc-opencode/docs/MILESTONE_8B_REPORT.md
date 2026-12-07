# Tổng kết Mốc 8b

Cập nhật: 2026-10-27. Báo cáo chi tiết: [PERFORMANCE.md](PERFORMANCE.md),
[ACCESSIBILITY.md](ACCESSIBILITY.md), [SECURITY_AUDIT.md](SECURITY_AUDIT.md),
[ROBUSTNESS.md](ROBUSTNESS.md), [PWA.md](PWA.md).

## A. Năm việc dọn dẹp trước 8b

### 1. Nháp bài giảng đi qua service, debounce 2 giây

- `src/components/features/lecture-notes/lecture-notes-editor.tsx` dùng
  `documentsService.saveLectureNotes` sau `setTimeout(..., 2_000)`.
- Khi `pagehide` hoặc `visibilitychange` → `hidden`, gửi nốt bản nháp bằng
  `saveLectureNotes(..., { keepalive: true })`.
- Không đọc/ghi `localStorage`; test F5 còn kiểm tra
  `window.localStorage.getItem('alh:lecture-note:<id>') === null`.
- Test: `lecture-notes-autosave.test.tsx` — **2 test pass** (debounce + F5).
- Nháp code và câu hỏi AI dùng `sessionStorage` có chủ đích:
  `src/lib/code-draft.ts` (`alh:lecture-note-draft:code`) và
  `src/stores/advisor.store.ts` (`alh:ai-draft`). Đây là cầu nối UI, không phải
  dữ liệu nghiệp vụ; xem `docs/KNOWN_LIMITATIONS.md` §1.

### 2. Mười phương thức mock-only đã có HTTP + hợp đồng

`docs/API_CONTRACT.md` §14.9.1 ghi 10 phương thức:

- `codeService`: `createProblem`, `updateProblem`, `removeProblem`,
  `getProblemForTeacher`.
- `quizService`: `createQuestion`, `listAiGeneratedQuestions`,
  `reviewAiQuestion`, `removeBank`.
- `essaysService`: `createAssignment`, `updateRubric`.

Mỗi phương thức có trong `httpXxxService` tương ứng. `OPTIONAL_HTTP_METHODS`
chỉ còn `auth:switchRole` (demo-only).

### 3. Đối chiếu hợp đồng HTTP ↔ tài liệu

`src/services/__tests__/api-contract-paths.test.ts` quét tất cả
`*.service.ts`, chuẩn hoá `${...}` / `:param` / `{param}` thành `:id`, rồi so
với các bảng trong `docs/API_CONTRACT.md`.

Kết quả lần chạy cuối: **28 service files, 319 lời gọi HTTP, 316 endpoint duy
nhất, 0 endpoint thiếu dòng tài liệu**. Tài liệu có 340 dòng endpoint được quét;
**24 dòng docs-only** là tài liệu dự phòng, không làm test fail.

### 4. Câu hỏi bị từ chối

Tệp: `src/services/mock/__tests__/admin-security-and-features.test.ts` —
**19 test**. Trong đó có **1 test riêng** cho `refusedQuestions`:

- chỉ trả `topic`, `reason`, `count`, `lastAt`;
- không có `question`, `promptPreview`, `studentCode`, `courseName`,
  `timestamp`;
- `reason` chỉ là `out_of_corpus` hoặc `policy_violation`;
- mỗi cặp `(topic, reason)` là duy nhất;
- tổng `count` > 0.

### 5. Vì sao 2 worker làm test JavaScript chấp nhận bài flaky

Bài chấm code chạy trong Web Worker có giới hạn CPU/thời gian; bài Pomodoro
cũng dùng timer thật. Khi Playwright chạy 2 worker, hai Chromium cùng giành CPU
với worker chấm bài, làm mốc “Quá thời gian” đến muộn/không kịp và test
`milestone5.spec.ts:313` fail. Chạy lại một mình thì pass. Vì vậy
`playwright.config.ts` mặc định **1 worker** (`E2E_WORKERS` có thể override).
Trong 8c sẽ chạy **toàn bộ E2E ba lần liên tiếp** trên cấu hình 1 worker.

## B. Kết quả 8b

- First Load JS 9 tuyến nặng: **100 kB mỗi tuyến**, tổng **5.706 → 900 kB**
  (**−4.806 kB / −84,2%**).
- Lighthouse Accessibility **100/100** cả 12 lượt; axe **8/8 test** pass.
- Desktop Performance: dashboard **61**, library **67**, video **48**,
  advisor **64**, code **62**, admin AI **87**.
- Mobile Performance: dashboard **46**, library **63**, video **33**,
  advisor **56**, code **51**, admin AI **79**. Best Practices 77 ở video mobile
  do YouTube; các trang còn lại 96–100. SEO **100** toàn bộ.
- CSP + header bảo mật: **4/4** test pass; YouTube, Monaco, sql.js, PDF.js hoạt
  động.
- PWA: manifest hợp lệ, service worker active, **0 installability error** trên
  Chromium; Cache Storage chỉ có `offline.html`, manifest và 2 icon, không cache
  trang cá nhân/API.
- Robustness: error boundary toàn cục + locale, banner offline, session expiry,
  empty/error/skeleton có test.
- `npm audit`: **19** lỗ hổng (3 critical, 6 high, 6 moderate, 4 low); production
  **10** (1 critical). Chưa nâng major trong 8b; xem `SECURITY_AUDIT.md` §6–7.

## C. Cổng kiểm thử cuối

Chạy trên production build cuối `docs/perf/build-final-8b-5.log`:

- `npm run typecheck` — pass.
- `npm run lint` — 0 warning/error.
- `npm run build` — 114/114 static pages.
- Vitest — **90 tệp / 990 test pass** (`docs/perf/vitest-final-8b-2.log`).
- Playwright E2E — **47/47 test pass** trong 7,4 phút với 1 worker
  (`docs/perf/e2e-final-8b-3.log`), gồm axe 8/8 và CSP 4/4.
- Lighthouse — **12 báo cáo JSON** trong `docs/perf/`, tổng hợp tại
  `lighthouse-summary.json`.
- PWA — `docs/perf/pwa-check.json`: manifestErrors `[]`,
  installabilityErrors `[]`, service worker `activated`.
