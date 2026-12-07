"""Unit tests for AI Router pure functions (normalization, similarity, classification, guards).

Uses golden vectors identical to frontend tests:
  - src/lib/__tests__/ai-questions.test.ts
  - src/lib/__tests__/explain-guard.test.ts
"""

from app.services.ai_router import (
    EXPLAIN_REFUSAL_NOTE,
    best_similarity,
    classify_question,
    compute_cache_key,
    guard_code_explanation,
    normalize_question,
    similarity,
    tokenize,
    trigrams,
)


def test_normalize_question_accents_and_punctuation() -> None:
    # Golden case from frontend
    raw = "  Vì sao   EFFECT trong useEffect chạy HAI lần?  "
    expected = "vi sao effect trong useeffect chay hai lan"
    assert normalize_question(raw) == expected


def test_normalize_question_vietnamese_d() -> None:
    raw = "Độ phức tạp của đệ quy"
    expected = "do phuc tap cua de quy"
    assert normalize_question(raw) == expected


def test_tokenize_filters_stopwords() -> None:
    tokens = tokenize("Vì sao effect chạy hai lần trong useEffect?")
    assert "vi" not in tokens
    assert "sao" not in tokens
    assert "trong" not in tokens
    assert "effect" in tokens
    assert "useeffect" in tokens


def test_trigrams_generation() -> None:
    assert trigrams("abc") == {"abc"}
    assert len(trigrams("ab")) == 1
    assert len(trigrams("")) == 0


def test_similarity_golden_cases() -> None:
    same = similarity("Cây nhị phân tìm kiếm là gì?", "Cây nhị phân tìm kiếm là gì ??")
    different = similarity("Cây nhị phân tìm kiếm là gì?", "Thời tiết Hà Nội hôm nay thế nào?")
    assert same > different
    assert same > 0.90

    # Empty string handling
    assert similarity("", "cây nhị phân") == 0.0
    assert similarity("cây nhị phân", "") == 0.0


def test_best_similarity() -> None:
    score = best_similarity(
        "Cây nhị phân tìm kiếm là gì?",
        ["Không liên quan gì cả", "Cây nhị phân tìm kiếm là gì"],
    )
    assert score > 0.80


def test_cache_key_deterministic() -> None:
    key1 = compute_cache_key("Cây nhị phân tìm kiếm là gì?", mode="rag", scope="all")
    key2 = compute_cache_key("  cây NHỊ PHÂN tìm kiếm là gì  ", mode="rag", scope="all")
    assert key1 == key2

    # Different mode or scope gives different keys
    key_socratic = compute_cache_key("Cây nhị phân tìm kiếm là gì?", mode="socratic", scope="all")
    assert key1 != key_socratic


def test_classify_question_lookup_vs_reasoning() -> None:
    assert classify_question("Cây nhị phân tìm kiếm là gì?") == "lookup"
    assert classify_question("Định nghĩa đệ quy") == "lookup"

    assert classify_question("Vì sao effect chạy hai lần?") == "reasoning"
    assert classify_question("So sánh mảng và danh sách liên kết") == "reasoning"
    assert classify_question("Đoạn code này bị lỗi ở đâu?") == "reasoning"

    # Very long questions are treated as reasoning
    long_q = " ".join([f"tukhoa{i}" for i in range(25)])
    assert classify_question(long_q) == "reasoning"


def test_guard_code_explanation_short_code() -> None:
    text = "Lý do: biến chưa khởi tạo.\n```js\nlet x;\n```"
    guarded, refused = guard_code_explanation(text, max_code_lines=15)
    assert not refused
    assert guarded == text


def test_guard_code_explanation_long_code_refusal() -> None:
    long_code = "\n".join(["console.log(1);" for _ in range(20)])
    text = f"Phân tích:\n```js\n{long_code}\n```"
    guarded, refused = guard_code_explanation(text, max_code_lines=15)
    assert refused
    assert EXPLAIN_REFUSAL_NOTE in guarded
    assert "console.log(1);" not in guarded
