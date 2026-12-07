# CUR-12b (B1 & B2): Kiểm kê & Nguyên nhân gốc Tìm kiếm / Bộ lọc

## B1 & B2: Bảng kiểm kê 20 thành phần tìm kiếm / lọc

| Trang | Thành phần | Client / Server | Tham số API | Trạng thái trước sửa & Gốc lỗi (`tệp:dòng`) |
|---|---|---|---|---|
| `/code` | Ô tìm kiếm + lọc chủ đề/độ khó/trạng thái/ngôn ngữ/sắp xếp | Server + Client | `search, difficulty, language, courseId, status, sortBy` | **Hỏng**: `code_service.py:189-200` không bỏ qua `'all'`, không lọc `status`/`sortBy`, không tìm `topic_tags`/`statement_md`, phân biệt dấu; `code-view.tsx:234` không debounce, không sync URL |
| `/library` | Ô tìm kiếm + lọc khóa học/loại/chính thức/sắp xếp | Server | `search` vs `q`, `sortBy` vs `sort`, `sortDir` vs `order` | **Hỏng**: Contract mismatch — frontend gửi `search`/`sortBy`/`sortDir`, `documents.py:456` đọc `q`/`sort`/`order` nên `search` bị bỏ qua; thiếu debounce + sync URL |
| `/essays` | Ô tìm kiếm + lọc khóa học/trạng thái/sắp xếp | Server | `courseId, status, search, sortBy` | **Hỏng**: `essays.py:90-103` chỉ đọc `courseId`/`status`, bỏ qua hoàn toàn `search` và `sortBy`; không lọc `'all'` |
| `/forum` | Ô tìm kiếm + lọc khóa/tab | Server | `courseId, tab, search, page, limit` | **Hỏng một phần**: `forum.py:117` dùng `ilike` phân biệt dấu và chỉ tìm `title`, bỏ qua `content`; thiếu debounce + sync URL |
| `/groups` | Ô tìm kiếm + lọc cấp độ/của tôi | Server | `courseId, level, search, page, pageSize` | **Hỏng một phần**: `groups.py:129-130` dùng `.lower()` phân biệt dấu tiếng Việt; thiếu debounce + sync URL |
| `/notes` | Ô tìm kiếm + lọc khóa/loại/sắp xếp | Server | `courseId, targetType, search, sortBy` | **Thiếu UX**: Backend đã dùng `text_matches_query` (không dấu), frontend thiếu debounce + sync URL |
| `/bookmarks` | Ô tìm kiếm + lọc khóa học/sắp xếp | Server | `courseId, sortBy, search` | **Hỏng một phần**: `study.py` dùng `ilike` phân biệt dấu; thiếu debounce + sync URL |
| `/search` (Ctrl+K) | Tìm kiếm toàn cục | Server | `q, mode` | **Thiếu UX**: Backend `search.py:89` đã dùng `remove_accents`, frontend chưa debounce + sync URL `?q=` |
| `/quiz` | Bộ lọc danh sách | Client | — | **Client-only**: thiếu debounce + sync URL |
| `/flashcards` | Tìm bộ thẻ | Client + Server (`/cards?q=`) | `q` | **Hoạt động cơ bản**: thiếu debounce đồng bộ |
| `/roadmap` | Theo dõi lộ trình tuần | Client | — | **Không có ô tìm kiếm** (chỉ xem theo tuần) |
| `/notifications` | Lọc loại/chưa đọc | Server | `unreadOnly, types, page` | **Hoạt động**: lọc server theo tab/type |
| `/achievements` | Lọc huy hiệu/lịch sử điểm | Client | — | **Thiếu lọc/tìm kiếm lịch sử điểm** (sẽ bổ sung đầy đủ ở Pha C5) |
| `/admin/users` | Tìm kiếm + lọc vai trò/trạng thái | Server | `search, role, status` | **Hỏng một phần**: `admin.py:170` dùng `User.full_name.ilike` phân biệt dấu; thiếu debounce + sync URL |
| `/admin/audit` | Tìm kiếm + lọc level/action/role | Server | `level, action, search, actor_role` | **Hoạt động cơ bản**: thiếu debounce + sync URL + `unaccent` |
| `/admin/courses` | Tìm kiếm học phần | Server | `semesterId, majorId, search` | **Cần chuẩn hóa `unaccent`** ở `courses.py` + debounce + sync URL |
| `/teacher/library` | Quản lý học liệu | Server | `q` / `search` | **Dùng chung `/documents`** (sẽ tự sửa khi sửa `documents.py`) |
| `/teacher/essays` | Hàng đợi chấm tự luận | Server | `courseId, status` | **Hoạt động**: lọc theo `courseId`/`status` |
| `/teacher/problems` | Quản lý bài code | Server | `difficulty, language, search` | **Dùng chung `/code/problems`** |
| `/teacher/questions` | Quản lý câu hỏi diễn đàn | Server | `courseId, search` | **Dùng chung `/forum/questions`** |
