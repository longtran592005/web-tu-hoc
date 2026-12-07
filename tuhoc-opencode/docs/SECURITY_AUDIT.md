# Kiểm tra bảo mật — Mốc 8c

Cập nhật: 2026-10-28. Đây là báo cáo của bản demo/mock, **chưa phải chứng nhận
production**. Bằng chứng header, audit và test nằm trong `docs/perf/` và `e2e/`.

## 1. Header bảo mật

Mẫu thật lấy từ production build (`next start`) ngày 2026-10-28:
`docs/perf/csp-headers-after-8c.{txt,json}`.

| Header | Giá trị |
|---|---|
| `Content-Security-Policy` | nonce mới mỗi request + hash theme; xem mục 2 |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `X-Powered-By` | không có (`poweredByHeader: false`) |

`Strict-Transport-Security` cố ý **không** đặt ở localhost; khi triển khai HTTPS
phải bật HSTS tại reverse proxy hoặc thêm header production.

## 2. CSP thật — static và dynamic

### 2.1. Trang động (`/vi/login`, `/vi/dashboard`)

Dán **nguyên văn** header của request `/vi/login` lúc chụp (nonce này chỉ dùng
một lần; request sau có nonce khác):

```text
default-src 'self'; script-src 'self' 'nonce-ZDJiZDgyNjctMWFmMC00NzU0LThhNjAtNjM0Y2VkNGI5Njhm' 'strict-dynamic' 'wasm-unsafe-eval' 'sha256-4sLjVttpz+zGl8p8I3/zPpMstbjMhCQKRgvgAtxjmbk='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://img.youtube.com https://i.ytimg.com https://images.unsplash.com https://ui-avatars.com https://picsum.photos https://fastly.picsum.photos; font-src 'self' data:; connect-src 'self' blob: data: https://www.youtube.com https://i.ytimg.com http://localhost:8080; media-src 'self' blob: data:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; worker-src 'self' blob:; child-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

Hai request thật cho nonce khác nhau:

```text
/vi/login     nonce-ZDJiZDgyNjctMWFmMC00NzU0LThhNjAtNjM0Y2VkNGI5Njhm
/vi/dashboard nonce-YjI2NzFlMGItMWU4Yy00MDQyLWI4N2QtODI1OTdmY2MxY2Uy
```

### 2.2. Trang tĩnh `public/offline.html`

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

Trang offline **không có nonce** (không thể có nonce cho tệp tĩnh). Script được
chuyển ra `/offline.js` để `script-src 'self'` vẫn chặt, không cần
`'unsafe-inline'`.

### 2.3. `script-src` có gì?

| Token | Có? | Vì sao |
|---|---:|---|
| `'unsafe-inline'` | **Không** | Không cho script inline; theme script được hash |
| `'unsafe-eval'` | **Không** | Không dùng `eval`/`new Function` |
| `'wasm-unsafe-eval'` | **Có** | sql.js/SQLite WASM cần biên dịch WebAssembly |
| `'strict-dynamic'` | **Có** | Cho phép script do script có nonce nạp tiếp |
| `'sha256-4sLjV…'` | **Có** | Hash script chống nháy theme của `next-themes` |

`style-src` **có** `'unsafe-inline'` vì Radix/Tailwind chèn inline style; đây
là nới lỏng cho CSS, không cấp quyền chạy script.

**Đính chính báo cáo cũ:** báo cáo 8b ghi "nonce + hash theme" là đúng, nhưng
không nên gọi chung là "hash/unsafe-inline". Thực tế chỉ **style** dùng
`'unsafe-inline'`; **script-src không dùng** cả `'unsafe-inline'` lẫn
`'unsafe-eval'`.

### 2.4. Nonce với SSG — hành vi thật

- Layout locale khai báo `export const dynamic = 'force-dynamic'`.
- Vì vậy dù bảng build đánh dấu `●` (SSG), các trang locale được render lại
  theo request: nonce đổi mỗi lần, nonce trong HTML khớp nonce trong header,
  và **không có** `x-nextjs-cache: HIT`.
- Bằng chứng: `docs/perf/csp-headers-after-8c.txt` có hai nonce khác nhau cho
  hai request; script trong HTML dùng đúng nonce đó.
- `public/offline.html` là ngoại lệ tĩnh có chủ đích: CSP riêng, không nonce,
  `script-src 'self'`.

Nếu sau này bỏ `force-dynamic`, nonce sẽ bị đóng băng vào HTML tĩnh và CSP sẽ
hỏng. Đây là ràng buộc kiến trúc, đã ghi ở `docs/KNOWN_LIMITATIONS.md`.

### 2.5. Test header

`e2e/security-csp.spec.ts` hiện có **6 test**:

1. header bảo mật trên trang công khai (gồm assert `script-src` không có
   `unsafe-inline`/`unsafe-eval`, có nonce);
2. trang tĩnh `offline.html` dùng CSP tĩnh, không nonce;
3. nonce mới giữa hai request (việc nonce trong HTML khớp header được kiểm tra
   thủ công và ghi ở `docs/perf/csp-headers-after-8c.txt`);
4. YouTube IFrame;
5. Monaco + sql.js/WASM;
6. PDF.js worker + text layer.

## 3. XSS và sanitize

- Mọi nội dung Markdown người dùng (bài giảng, câu trả lời AI, diễn đàn, ghi
  chú, bài tự luận) đi qua `MarkdownContent` → `react-markdown` +
  `rehype-sanitize` + `DOMPurify`.
- `CodeBlock` escape HTML trước khi tô sáng cú pháp.
- Không còn `dangerouslySetInnerHTML` ngoài `CodeBlock` đã escape (test quét
  toàn bộ `src`).
- `src/components/common/__tests__/markdown-xss.test.tsx`: **3 test pass**, dùng
  payload `script`, `onerror`, `iframe`, `javascript:` và kiểm tra cả ảnh/liên kết.
- `DOMPurify` được ghim trực tiếp `3.4.17` và override `"$dompurify"` để bản
  lồng trong Monaco cũng dùng bản đã vá.

## 4. Bí mật và biến môi trường

`src/lib/__tests__/security-secrets.test.ts` — **3 test pass**:

- quét `src` tìm OpenAI/Google/AWS/GitHub/Slack key, private key, JWT-looking
  secret;
- chỉ cho phép `process.env.NEXT_PUBLIC_*` (và `NODE_ENV`) trong client;
- `.env.example` chỉ chứa biến công khai, không có giá trị bí mật.

Không có token phiên trong JavaScript: chế độ thật dùng cookie `httpOnly` +
`credentials: 'include'`. Chế độ mock lưu phiên demo trong `sessionStorage` và
được ghi rõ là không an toàn cho production.

## 5. Cách ly dữ liệu và đáp án ẩn

- `withUserState` xoá `solutionCode`/`solutionApproach` khỏi payload mặc định;
  chỉ API giảng viên hoặc API lời giải sau khi đủ điều kiện mới thêm lại.
- Test ẩn trả `input`, `expectedOutput`, `actualOutput` bằng `null`; sinh viên
  không gọi được `getProblemForTeacher` (`FORBIDDEN`).
- `src/services/__tests__/student-data-isolation.test.ts`: **2 test pass** —
  không lộ test ẩn/lời giải qua list/get/submissions; đăng xuất xoá phiên khỏi
  bộ nhớ và `sessionStorage`.
- `src/services/mock/__tests__/admin-security-and-features.test.ts`: **19 test**,
  kiểm tra admin không đọc được hội thoại AI, không thấy prompt, nhóm câu hỏi bị
  từ chối chỉ còn `topic/reason/count/lastAt`.
- HTTP 401 phát `SESSION_EXPIRED_EVENT`; listener xoá phiên và đưa về đăng nhập.
- PWA không cache trang sau đăng nhập/API (xem `docs/PWA.md`).

## 6. `npm audit` — từng lỗ hổng Critical & High

Chạy ngày 2026-10-28 trên lockfile hiện tại:

| Phạm vi | Critical | High | Moderate | Low | Tổng |
|---|---:|---:|---:|---:|---:|
| Toàn bộ dependency | 3 | 6 | 6 | 4 | **19** |
| Chỉ production (`--omit=dev`) | 1 | 2 | 3 | 4 | **10** |

Bằng chứng: `docs/perf/npm-audit-8c-final.json` và
`docs/perf/npm-audit-8c-prod-final.json`. Tổng cộng **9 mục Critical/High**
(npm audit gộp 9 package entry):

| # | Package | Phiên bản cài | Mức | Production? | Mô tả ngắn | Khai thác trong dự án | Fix khả dụng |
|---:|---|---|---|---|---|---|---|
| 1 | `next` | 14.2.35 | Critical | **Có** (`dependencies`) | Chuỗi advisory DoS Image Optimizer/RSC, request smuggling, cache poisoning, XSS CSP nonce, RCE Windows AVIF/SVG | Thấp trong demo: mock client, không Server Actions nhận input, ảnh chỉ host cấu hình, chạy Linux khi deploy. **Phải vá trước production.** | `next@16.4.3` (major) |
| 2 | `postcss` (lồng trong `next`) | 8.4.31 | High | **Có** (build-time, cây production) | XSS do `</style>` không escape trong CSS stringify; đọc tùy ý tệp `.map` qua `sourceMappingURL` (gồm biến thể vượt fix cũ) | Không: CSS build từ nguồn nội bộ, không parse CSS/`sourceMappingURL` của người dùng | Qua `next@16.4.3` (major). `postcss` top-level 8.5.30 không bị |
| 3 | `zod` | 3.25.76 | High | **Có** (`dependencies`) | Cạn kiệt bộ nhớ khi validate collection ràng buộc quá lớn | Rất thấp: schema form nhỏ, có giới hạn ký tự; không nhận webhook công khai | `zod@4.6.7` (major) |
| 4 | `vitest` | 2.1.9 | Critical | Không (dev) | Đọc/thực thi tệp qua Vitest UI; path traversal qua mock redirect | Không: chỉ chạy CLI `vitest run`, không mở UI server | `vitest@5.0.5` (major) |
| 5 | `tinypool` | 1.1.1 | Critical | Không (dev, qua vitest) | Prototype pollution → RCE trong worker options | Không: không có input mạng, chỉ test nội bộ | Qua `vitest@5` |
| 6 | `vite` | 5.4.21 | High | Không (dev, qua vitest) | Path traversal `.map`, bypass `server.fs.deny` trên Windows, chạy script cross-origin qua middleware | Không: Vite chỉ là runtime compiler nội bộ của test | Qua `vitest@5` |
| 7 | `glob` | 10.3.10 | High | Không (dev, qua `@next/eslint-plugin-next`) | Command injection qua CLI `-c/--cmd` | Không: chỉ gọi API hàm, không chạy CLI | Qua `eslint-config-next@16.4.3` (major) |
| 8 | `eslint-config-next` | 14.2.35 | High | Không (dev) | Kế thừa `glob` | Không | `16.4.3` (major) |
| 9 | `@next/eslint-plugin-next` | 14.2.35 | High | Không (dev long) | Kế thừa `glob` | Không | `16.4.3` (major) |

### 6.1. Kế hoạch patch/minor (an toàn)

Đã chạy `npm audit fix --dry-run`: chỉ đề xuất đổi
`postcss-selector-parser 6.1.4 → 6.1.5`, **không giải quyết mục Critical/High
nào**. Vì vậy:

- **Không có bản vá patch/minor** cho 9 mục trên trong lockfile hiện tại.
- Không chạy `npm audit fix --force`; lệnh này kéo major và sẽ làm gãy build.
- Việc cần làm ngay là tách các major upgrade thành nhánh riêng, có test hồi quy
  đầy đủ; không trộn với thay đổi tính năng.

### 6.2. Major upgrade — rủi ro riêng

| Nâng cấp | Vì sao phải major | Rủi ro chính | Cách giảm thiểu |
|---|---|---|---|
| Next 14 → 16 + React 18 → 19 | Advisory chỉ được vá ở nhánh mới | `params`/`cookies`/`headers` async, middleware, next-intl v4, React types, PWA, CSP nonce, ảnh | Nhánh riêng; chạy typecheck/lint/Vitest/E2E 3 lần; kiểm tra CSP nonce và `x-nextjs-cache` |
| Zod 3 → 4 | Thay đổi core/type inference | `@hookform/resolvers@3`, schema, thông báo lỗi | Nâng resolver cùng lúc; test toàn bộ form |
| Vitest 2 → 5 | API/config và Vite major | Mock API, fake timer, coverage, worker | Chạy lại 1.007 test; kiểm tra test chậm/flaky |
| ESLint config Next 14 → 16 | Kéo ESLint 9/flat config | Rule mới, script lint | Chuyển config riêng; không trộn Next upgrade |

## 7. Tồn đọng trước production

1. Nâng Next.js/next-intl/zod và dev toolchain theo mục 6.2, chạy lại toàn bộ
   test, đặc biệt CSP nonce và i18n routing.
2. Thay `style-src 'unsafe-inline'` bằng nonce/hash nếu framework cho phép;
   hiện chỉ là style, không phải script.
3. Thu hẹp `img-src`/`connect-src` theo domain thật; bỏ `localhost:8080` khỏi
   build production.
4. Bật HTTPS + HSTS, đặt CSP/headers tại reverse proxy nếu có.
5. Thay mock auth bằng backend thật, cookie `httpOnly` + CSRF; không dùng
   `sessionStorage` cho phiên thật.
6. Chạy secret scanner chuyên dụng trong CI.
7. Rà soát advisory Next liên quan CSP nonce trước khi public internet.

## 8. Tệp bằng chứng

- `src/middleware.ts`, `next.config.mjs`, `public/offline.html`, `public/offline.js`
- `docs/perf/csp-headers-after-8c.txt`, `docs/perf/csp-headers-after-8c.json`
- `docs/perf/npm-audit-8c-final.json`, `docs/perf/npm-audit-8c-prod-final.json`
- `docs/perf/npm-audit-fix-dryrun-8c.json`
- `e2e/security-csp.spec.ts`
- `src/components/common/__tests__/markdown-xss.test.tsx`
- `src/lib/__tests__/security-secrets.test.ts`
- `src/services/__tests__/student-data-isolation.test.ts`
- `src/services/__tests__/session-expiry.test.ts`
- `src/services/mock/__tests__/admin-security-and-features.test.ts`
- `public/sw.js`, `public/manifest.webmanifest`

## 9. Cập nhật Kiểm tra Bảo mật Toàn diện — FINISH-2 (2026-11-23)

Bằng chứng thực thi lưu tại `docs/evidence/`:

| Hạng mục | Công cụ / Lệnh | Kết quả | Tệp bằng chứng |
|---|---|---|---|
| **Sandbox Jailbreak & DoS** | `pytest tests/unit/test_finish1_sandbox.py` (25 ca) | **25/25 PASS** (Chặn AST, chặn cgroup, network blocked, fork bomb, OOM, timeout, pids) | `docs/evidence/c1_sandbox_attacks.txt` |
| **Python Dependencies** | `pip-audit` | **0 lỗ hổng đã biết** | `docs/evidence/c2_pip_audit.txt` |
| **Python Static Security** | `bandit -r app -ll` | **0 High**, 1 Medium (urllib runner nội bộ), 12 Low | `docs/evidence/c2_bandit.txt` |
| **Node Dependencies** | `npm audit --omit=dev` | 10 vulnerabilities (Next 14, zod, postcss - kế hoạch nâng major) | `docs/evidence/c2_npm_audit.txt` |
| **Git Secret Leaks** | `scripts/scan_git_secrets.py` (toàn bộ git log) | **0 secret committed**, 0 tracked `.env`/`.sql`/private keys | `docs/evidence/c2_git_secrets.txt` |
| **Sandbox Network Isolation** | `docker-compose.yml` inspection | **Không map port ra host**, `read_only: true`, `cap_drop: ALL`, `pids: 64` | `docs/evidence/c3_security_hardening.txt` |
| **Rate Limit 429 CORS** | HTTP TestClient (RateLimitError) | **Có CORS headers** (`Allow-Origin`, `Credentials`, `Retry-After: 45`) | `docs/evidence/c3_security_hardening.txt` |
| **Gating OpenAPI Production** | FastAPI OpenAPI schema verification | **0 route `/dev/*`** trong schema khi `ENVIRONMENT=production` | `docs/evidence/c3_security_hardening.txt` |

