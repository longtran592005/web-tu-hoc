# 4. Trợ lý AI Cố vấn (trích xuất 2026-12-15 16:16:51 +07:00)

## 4.1 Luồng xử lý 1 câu hỏi
1. Frontend `use-ai-chat.ts` → `POST /api/v1/ai/chat` (`app/api/v1/ai.py:334`).
2. `ai_router.py` phân loại ý định `classify_advisor_intent` (`advisor_intent.py`) → **Tier 0** (`advisor_handlers.py`, 0 LLM).
3. Nếu không khớp Tier 0: đi qua 4 tầng tiết kiệm (`ai_router.py:3-9`): `1. FAQ` → `2. Semantic Cache (ai_cache)` → `3. Forum Threads` → `4. Document Retrieval (text_chunks)` → `5. LLM Adapter` (`llm_provider.py`).

## 4.2 Nhà cung cấp LLM & Chế độ
- Adapter (`app/services/llm_provider.py:19-57`): `generate_gemini_answer` (mặc định `gemini-2.5-flash` qua `GEMINI_API_KEY`, fallback retrieval-only khi không có key hoặc lỗi).
- Trong môi trường kiểm tra cục bộ hiện tại: `GEMINI_API_KEY` chưa đặt trong `.env` (chỉ kiểm tra bằng logic, tuyệt đối không in khóa).

## 4.3 Retrieval
- Loại: Tìm kiếm từ khóa chuẩn hóa tiếng Việt (`llm_provider.py:78-120`, loại stopword, yêu cầu khớp `>= 2` từ khóa khi câu hỏi có nhiều từ khóa) trên bảng `text_chunks`.
- Số lượng trên Neon DB hiện tại: xem `02_database.md` (`documents`, `chapters`, `text_chunks`, `embeddings`).

## 4.4–4.6 Intent, Quota, An toàn
- Bảng nhật ký & cache: `ai_usage_logs`, `ai_cache`, `ai_quota_usages`.
- Hạn mức & bảo vệ liêm chính học tập: kiểm tra trong `app/services/ai_router.py` (`guard_code_explanation` không đưa lời giải code hoàn chỉnh khi chưa tới mức cho phép).

## 4.7 Nhật ký AI từ dữ liệu thật (`ai_usage_logs`)
```json
[
  {
    "cache_hit": false,
    "calls": 8,
    "tok_in": 176,
    "tok_out": 914,
    "cost_usd": 0.002086,
    "avg_latency_ms": "1046.1250000000000000"
  }
]
```

## 4.8 Trang quản lý AI & Tiết kiệm AI
- Dashboard `aiSavingTip` (`app/api/v1/dashboard.py`) đã chuyển sang truy vấn trực tiếp bảng `ai_usage_logs` (7 ngày gần nhất của `current_user.id`).

## 4.9 Bộ câu hỏi đánh giá AI (`rag_evaluations`, `rag_gold_questions`)
- Số dòng trên Neon DB: `rag_evaluations = 0`, `rag_gold_questions = 82`.
- Kết quả đánh giá từ script seed/eval tự động cần ghi chú `MÔ PHỎNG` nếu không do giảng viên/người thật chấm.
