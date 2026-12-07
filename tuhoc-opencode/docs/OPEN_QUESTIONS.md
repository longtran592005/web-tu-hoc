# Câu hỏi mở — cần giảng viên xác nhận

Tài liệu này ghi lại những điểm chưa được giảng viên môn học xác nhận.
Mỗi mục có mã định danh, mô tả, thành phần phụ thuộc và trạng thái.

---

## OQ-001 · Khái niệm thứ 76: `cpt_ai_llm` (AI/LLM)

| Trường | Giá trị |
|--------|---------|
| **Mã** | `cpt_ai_llm` |
| **Slug** | `ai-llm` |
| **Khóa học** | `crs_ai` |
| **Điều kiện tiên quyết** | `cpt_ai_nlp` |
| **Thẻ** | LLM, Transformer, GenAI |
| **Trạng thái** | ⚠️ Chưa xác nhận — do AI sinh ra, chưa có trong danh sách khái niệm ban đầu |

### Lịch sử

- Mốc 4 báo có 76 khái niệm, nhưng `git log -p --follow` trên
  `src/services/mock/data/concepts.ts` (commit gốc `d25ef88` / Mốc 8b) **không thấy** `cpt_ai_llm`.
- Backend `seed_data/concepts.json` tại commit B1c.2 (`d10a927`) có 75 khái niệm; `cpt_ai_llm` được thêm vào trong phiên B2.0 để đồng bộ frontend-backend.
- Kết luận: `cpt_ai_llm` là **khái niệm MỚI** chưa tồn tại trong lịch sử git, **không** phải khái niệm thứ 76 ban đầu.

### Thành phần phụ thuộc cần kiểm tra

| Thành phần | Tệp kiểm tra | Trạng thái |
|------------|--------------|------------|
| Sơ đồ kiến thức (knowledge graph) | `vitest` — `tests/unit/test_concepts_parity.py` | ✅ Pass (76 khái niệm đồng bộ) |
| Mastery / lộ trình (roadmap) | E2E milestone4.spec.ts | ✅ Pass |
| Flashcard gắn conceptId | E2E milestone4.spec.ts | ✅ Pass |
| Bộ câu hỏi vàng (golden questions) | Vitest unit | ✅ Pass |

### Hành động cần giảng viên

- [ ] Xác nhận `cpt_ai_llm` (Mô hình ngôn ngữ lớn / Transformer / GenAI) có thuộc đề cương môn `crs_ai` không.
- [ ] Nếu không: xóa khỏi `concepts.ts` và `concepts.json`, cập nhật `test_concepts_parity.py` về 75.
- [ ] Nếu có: bổ sung nội dung học (flashcard, câu hỏi), xác nhận điều kiện tiên quyết `cpt_ai_nlp`.

---

*Cập nhật lần cuối: B2.0 — 2026-11-01*

