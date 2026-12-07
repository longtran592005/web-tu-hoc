# Hiệu năng — Mốc 8c

Cập nhật: 2026-10-28. Báo cáo này chỉ dùng số đo **có thể tái lập**:

- Build baseline 8b: `docs/perf/build-before-8b.log` (UTF-16) và bản cuối 8b
  `docs/perf/build-final-8b-5.log`.
- Build sau 8c: `docs/perf/build-after-8c-5.log` (114/114 trang tĩnh). Các build
  `3`/`4` chỉ khác tập namespace bản dịch (không đổi shell JS); build `3` là bản
  dùng cho phép đo Lighthouse bên dưới.
- Lighthouse mobile sau 8c: `docs/perf/lighthouse-mobile-*-after-8c.json`;
  bảng so sánh máy đọc: `docs/perf/lighthouse-after-8c-comparison.json`.
- Ảnh chụp giao diện: `docs/screenshots/` (40 ảnh, sáng/tối × desktop/mobile).

> **Cách đọc số "First Load JS"**: đây là JS mà Next.js **tính vào lần tải đầu
> của route**, không phải tổng JS trang thực sự tải. Các view đặt trong
> `next/dynamic(..., { ssr: false, loading })` bị **loại khỏi con số này** và được
> tải ngay sau hydrate. Vì vậy 9 route dưới đây ghi 100/101 kB nhưng Lighthouse
> vẫn thấy 592–621 kB JS transfer. Không được dùng "100 kB" để nói trang nhẹ.

---

## 1. Vì sao 9 route đều đúng 100 kB?

Chín route được tách view ở cấp tuyến bằng cùng một mẫu:

```tsx
const DashboardView = dynamic(() => import('@/components/...').then(...), {
  ssr: false,
  loading: () => <DashboardSkeleton />,
});
```

Server chỉ render **app shell + skeleton**. Phần còn lại của route là một entry
chunk rất nhỏ (1,3–2,3 kB) cộng với layout/provider chung. Vì cùng một mẫu, cùng
layout và cùng phần chung, Next.js làm tròn tất cả về cùng một số:

| Build | Shared First Load JS | Entry chunk mỗi route | Phần layout/provider còn lại | Kết quả bảng build |
|---|---:|---:|---:|---:|
| 8b (`build-final-8b-5.log`) | 89,8 kB | 2,3–2,34 kB | ~7,9 kB | **100 kB** |
| 8c (`build-after-8c-5.log`) | 91,2 kB | 1,34–1,39 kB | ~8,5 kB | **101 kB** |

Con số 100/101 **không phải** 89,8 + 2,3. Next chỉ xếp một số chunk vào mục
“shared by all”; phần chênh ~8 kB là chunk layout/provider (root layout, provider,
app shell) mà bảng không liệt kê riêng. Vì cả 9 route dùng cùng layout và cùng
mẫu dynamic wrapper, phần chênh này giống nhau và bảng làm tròn về cùng một số.

Mốc 8c tăng 1 kB mỗi route vì thêm `RouteMessagesBoundary` (+1,4 kB shared).
Đây là thay đổi có chủ đích để nạp bản dịch theo tuyến; không phải route nặng
thêm 1 kB nghiệp vụ.

### 1.1. Bảng First Load JS (đúng như log build)

| Tuyến | Trước 8b | Sau 8b | Sau 8c | Ghi chú |
|---|---:|---:|---:|---|
| `/[locale]/dashboard` | 579 | 100 | 101 | View động + `DashboardSkeleton` |
| `/[locale]/library` | 529 | 100 | 101 | View động + skeleton danh sách |
| `/[locale]/video/[id]` | 729 | 100 | 101 | Player động + `VideoSkeleton` 16:9 |
| `/[locale]/advisor` | 689 | 100 | 101 | Chat động + `AdvisorSkeleton` |
| `/[locale]/code/[problemId]` | 671 | 100 | 101 | Workspace động + `CodeSkeleton` |
| `/[locale]/admin/ai` | 474 | 100 | 101 | Dashboard quản trị động |
| `/[locale]/documents/[id]` | 729 | 100 | 101 | PDF viewer động |
| `/[locale]/essays/review` | 655 | 100 | 101 | Hàng đợi chấm động |
| `/[locale]/quiz` | 651 | 100 | 101 | Quiz view động |
| **Tổng 9 route** | **5.706** | **900** | **909** | 8b giảm 84,2%; 8c +9 kB do i18n |

**Kết luận trung thực:** 8b giảm First Load JS bảng build từ 5.706 → 900 kB
(−84,2%). 8c thêm 9 kB (900 → 909) vì loader bản dịch. Nhưng đây chỉ là phần
shell; **tổng JS thực tế không giảm 84%**. Xem mục 2.

---

## 2. Tổng JS thực tế trước/sau 8c (Lighthouse mobile)

Đo trên production build `build-after-8c-3` (iPhone 13 giả lập, 4× CPU, Slow 4G,
đã đăng nhập, service worker đã huỷ, Cache Storage đã xoá, HTTP cache đã xoá).
"Trước" là build 8b, "sau" là build 8c. Các build `4`/`5` chỉ bổ sung namespace
bản dịch (`lectureNotes` cho quiz/flashcards, `forbidden` cho admin/teacher) —
đều là route không đo ở đây — nên không đổi shell JS của
dashboard/video/code/advisor. Đơn vị byte; kB trong ngoặc là quy đổi thập phân.

| Tuyến | Chỉ số | Trước 8c | Sau 8c | Thay đổi |
|---|---|---:|---:|---:|
| Dashboard | `total-byte-weight` | 719.629 B | 652.150 B | −67.479 B (−9,4%) |
| | JS transfer | 623.120 B | 592.494 B | **−30.626 B (−4,9%)** |
| | JS resource (uncompressed) | 2.410.417 B | 2.319.483 B | −90.934 B |
| | `unused-javascript` | 34.576 B | 34.660 B | **+84 B (không giảm)** |
| | `bootup-time` | 7.439 ms | 5.221 ms | −2.218 ms (−29,8%) |
| | TBT | 6.377 ms | 3.427 ms | −46,3% |
| | LCP | 10,06 s | 8,98 s | −10,7% |
| | CLS | 0,0007 | 0,0007 | không đổi |
| Video | `total-byte-weight` | 1.963.725 B | 828.816 B | −1.134.909 B (−57,8%) |
| | JS transfer | 1.576.263 B | 652.849 B | **−923.414 B (−58,6%)** |
| | JS resource | 5.916.672 B | 2.721.593 B | −3.195.079 B |
| | `unused-javascript` | 37.437 B | 36.965 B | −472 B |
| | `bootup-time` | 19.464 ms | 4.280 ms | −78,0% |
| | TBT | 45.678 ms | 3.949 ms | −91,4% |
| | LCP | 10,28 s | 9,04 s | −12,1% |
| | CLS | 0,169 | **0,064** | đạt mục tiêu < 0,1 |
| Code | `total-byte-weight` | 732.160 B | 672.677 B | −59.483 B (−8,1%) |
| | JS transfer | 638.999 B | 616.557 B | **−22.442 B (−3,5%)** |
| | JS resource | 7.264.263 B | 2.610.215 B | −4.654.048 B |
| | `unused-javascript` | 37.444 B | 37.528 B | **+84 B (không giảm)** |
| | `bootup-time` | 12.449 ms | 3.800 ms | −69,5% |
| | TBT | 11.337 ms | 3.189 ms | −71,9% |
| | LCP | 10,03 s | 7,92 s | −21,0% |
| | CLS | 0,0007 | 0,0007 | không đổi |
| Advisor | `total-byte-weight` | 722.229 B | 674.481 B | −47.748 B (−6,6%) |
| | JS transfer | 629.147 B | 621.187 B | **−7.960 B (−1,3%)** |
| | JS resource | 2.650.312 B | 2.626.656 B | −23.656 B |
| | `unused-javascript` | 37.231 B | 37.316 B | **+85 B (không giảm)** |
| | `bootup-time` | 6.838 ms | 4.327 ms | −36,7% |
| | TBT | 5.613 ms | 4.060 ms | −27,7% |
| | LCP | 9,28 s | 7,95 s | −14,4% |
| | CLS | 0,0007 | 0,0007 | không đổi |

### 2.1. Diễn giải, không tô hồng

- **Tổng JS có giảm**, nhưng không đều: video giảm 58,6% nhờ thay iframe YouTube
  bằng facade; dashboard chỉ giảm 4,9%; code 3,5%; advisor 1,3%.
- **`unused-javascript` gần như không đổi** (thậm chí +84/+85 B ở dashboard,
  code, advisor). Không có tuyên bố "giảm unused JS".
- **Điểm Performance vẫn thấp**: dashboard 0,43 → 0,45; video 0,31 → 0,44;
  code 0,42 → 0,45; advisor 0,44 → 0,44. LCP còn 7,9–9,0 s vì vẫn phải tải và
  hydrate một lượng lớn JS, rồi mới hiện nội dung chính. TBT giảm mạnh nhưng
  không kéo LCP xuống đủ để điểm cao.
- **CLS video đạt mục tiêu**: 0,169 → 0,064 nhờ khung 16:9 cố định và facade.
  Advisor/dashboard/code đã ở mức 0,0007 từ trước; skeleton cố định giữ mức đó.

### 2.2. Vì sao TBT giảm mạnh nhưng LCP vẫn cao?

Ba nguyên nhân đã kiểm tra:

1. **Bản dịch đầy đủ vi+en** trước đây được nạp vào client. 8c tách
   `public/messages/<locale>/<route>.json` và chỉ nạp namespace lõi + namespace
   tuyến (`RouteMessagesBoundary`). Việc này giảm công việc parse/merge, nhưng
   không xoá chi phí hydrate của app shell.
2. **Mock DB/AI log khởi tạo đồng bộ** khi module service được import. 8c làm
   AI log 60 ngày theo seed cố định nhưng không chạy trong hot path render;
   dashboard/advisor vẫn phải dựng dữ liệu khi view mở.
3. **Hydrate toàn app**: sidebar, command palette, theme, i18n provider, study
   tracker, offline provider. Đây là phần chiếm nhiều main-thread nhất và là lý
   do LCP còn ~8 s dù skeleton hiện sớm.

Hướng tiếp theo (chưa làm trong 8c): tách service barrel theo domain, chỉ nạp
mock DB ở server hoặc sau tương tác, và đo lại bằng bundle analyzer trước khi
tiếp tục cắt.

---

## 3. Vì sao số cũ 658/698 khác 689/729?

Hai cặp số chênh **đúng 31 kB**:

- advisor: 689 − 658 = **31 kB**
- video: 729 − 698 = **31 kB**

Điều này chứng minh chênh lệch nằm ở **chunk chung**, không phải code riêng của
từng route. Tuy nhiên:

- `docs/perf/build-before-8b.log` là log build chính thức của baseline 8b và ghi
  **advisor 689 kB, video 729 kB**.
- Không còn log build lưu lại cho snapshot 658/698. Vì vậy **không thể chứng
  minh từng file** đã thêm 31 kB; chỉ có thể nói đó là thay đổi chunk chung
  (có thể từ provider/layout/i18n) giữa hai lần đo.
- Báo cáo 8b/8c dùng **689/729** làm baseline. Không trộn 658/698 với 689/729
  trong cùng một bảng.

Nếu cần điều tra tiếp: dựng lại đúng commit của snapshot cũ, chạy
`next build` và so `First Load JS shared by all` + danh sách chunk. Không có
commit/log đó thì mọi giải thích chi tiết hơn đều là phỏng đoán.

---

## 4. Vì sao 8c vẫn còn 32 route > 450 kB?

Đây là **First Load JS của bảng build**, tức phần được tính vào lần tải đầu,
không phải tổng JS sau khi view động tải xong. 32 route dưới đây chưa được tách
view hoặc vẫn import nặng ngay từ đầu:

| # | Route | First Load (kB) | Nguyên nhân chính | Hướng xử lý |
|---:|---|---:|---|---|
| 1 | `knowledge-graph` | 527 | Đồ thị React Flow/custom layout + service barrel | Dynamic import graph; tách dữ liệu graph khỏi bundle |
| 2 | `settings` | 518 | Nhiều tab form, schema, dialog | Tách từng tab thành chunk; chỉ tải tab đang mở |
| 3 | `flashcards/[deckId]` | 515 | Deck + SM-2 + dialog + service barrel | Dynamic phần chi tiết deck; tách service |
| 4 | `register` | 511 | Form đăng ký, suy lớp, validation | Tách form; giảm service import |
| 5 | `flashcards` | 505 | Danh sách deck + thống kê + AI | Dynamic phần thống kê/AI |
| 6 | `roadmap` | 503 | Sinh lộ trình + nhiều card | Dynamic generator/chi tiết |
| 7 | `login` | 502 | Auth form + provider | Tách form khỏi shell; audit provider |
| 8 | `flashcards/review` | 500 | Phiên ôn + phím tắt + service | Dynamic session view |
| 9 | `quiz/session/[attemptId]` | 493 | Quiz runner + chấm + service | Dynamic runner |
| 10 | `forgot-password` | 490 | Form + validation | Tách form |
| 11 | `profile` | 487 | Form cá nhân + avatar | Dynamic form |
| 12 | `placement/[testId]` | 486 | Bài kiểm tra thích ứng | Dynamic test view |
| 13 | `code` | 484 | Danh sách bài + workspace | Dynamic workspace/editor |
| 14 | `essays/[assignmentId]` | 481 | Form tự luận + Markdown | Dynamic editor/Markdown |
| 15 | `bookmarks` | 479 | Danh sách + dialog + service | Tách service/dialog |
| 16 | `groups` | 479 | Chat nhóm + thành viên | Dynamic chat |
| 17 | `forum` | 478 | Danh sách + soạn câu hỏi | Dynamic composer |
| 18 | `notes` | 478 | Editor/ghi chú | Dynamic editor |
| 19 | `code/playground` | 475 | Monaco + chấm | Monaco đã lazy; tách phần còn lại |
| 20 | `forum/[id]` | 475 | Thread + trả lời + Markdown | Dynamic thread |
| 21 | `achievements` | 470 | Nhiều card/thống kê | Dynamic phần biểu đồ |
| 22 | `notifications` | 470 | Danh sách + realtime giả lập | Dynamic list/provider |
| 23 | `contributions` | 468 | Form upload + tabs | Dynamic form |
| 24 | `calendar` | 466 | Lịch + sự kiện | Dynamic calendar |
| 25 | `career` | 464 | Biểu đồ/đề xuất | Dynamic chart |
| 26 | `search` | 464 | Tìm kiếm tổng hợp | Tách index/service |
| 27 | `admin/users` | 463 | Bảng người dùng + filter | Dynamic table |
| 28 | `essays` | 463 | Danh sách + filter | Dynamic list |
| 29 | `stats` | 461 | Biểu đồ + CSV | Dynamic chart |
| 30 | `admin/ai/config` | 455 | Form cấu hình AI | Dynamic form |
| 31 | `placement` | 455 | Danh sách bài | Dynamic list |
| 32 | `admin/evaluation` | 452 | Bảng đánh giá | Dynamic table |

**Nguyên nhân chung (áp dụng cho gần như mọi route):** `src/services/index.ts`
là barrel re-export toàn bộ service và mock DB. Một trang chỉ cần
`studyService` cũng kéo theo module graph của DB mock và nhiều domain khác.
Đây là khoản ~300–400 kB (uncompressed) mà bảng build không tách ra. Kế hoạch
đúng là **tách barrel theo domain** và import trực tiếp, đo lại bằng
`@next/bundle-analyzer`; chỉ dynamic import thêm sẽ che số chứ không giảm bytes.

---

## 5. Tối ưu đã làm trong 8c

1. **Tách bản dịch theo tuyến**: `public/messages/vi|en/<route>.json`, chỉ nạp
   namespace lõi + namespace của tuyến; `RouteMessagesBoundary` giữ AppShell và
   hiện skeleton trong lúc tải. Không còn nạp toàn bộ 3.600+ khoá mỗi route.
2. **Skeleton giữ chỗ cố định**: `DashboardSkeleton`, `VideoSkeleton` (16:9 +
   panel 34 rem), `AdvisorSkeleton` (chiều cao viewport), `CodeSkeleton`,
   `AdvisorPanelSkeleton`. Mục tiêu là CLS, không phải giảm byte.
3. **YouTube facade**: ảnh thumbnail + nút phát; iframe chỉ được tạo sau click.
   Đây là lý do chính khiến video giảm 923 kB JS transfer và TBT từ 45,7 s
   xuống 3,9 s trong phép đo.
4. **AI log mô phỏng 60 ngày** dùng seed cố định, không ghi localStorage; dữ
   liệu demo được tạo bằng script có chủ đích thay vì random mỗi lần render.
5. **Route-level lazy loading** cho 9 route nặng (từ 8b, giữ nguyên trong 8c).

---

## 6. Cách tái lập phép đo

```powershell
npm run build
npm start
$env:PORT=3000
npm run lighthouse:mobile   # hoặc lệnh Lighthouse trong TESTING.md
```

Yêu cầu bắt buộc để số hợp lệ:

- đăng nhập trước khi đo route bảo vệ;
- `serviceWorkers: 'block'` hoặc huỷ đăng ký SW;
- xoá Cache Storage và HTTP cache;
- `disableStorageReset: true`, `skipAboutBlank: true`;
- chạy trên production build, không dùng dev server;
- ghi cả `total-byte-weight`, `unused-javascript`, `bootup-time`, không chỉ
  điểm Performance.

Các báo cáo cũ có `total-byte-weight` 8–13 KiB là **không hợp lệ** (trang lỗi
hoặc chưa đăng nhập) và đã bị loại khỏi mọi bảng trong tài liệu này.



