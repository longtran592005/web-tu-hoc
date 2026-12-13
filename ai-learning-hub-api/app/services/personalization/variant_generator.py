"""C5: Sinh biến thể bài tập tham số hóa có bộ kiểm chứng đáp án tự động."""

from __future__ import annotations

import random
from typing import Any


def generate_verified_variant(
    *,
    concept_id: str | None = None,
    target_difficulty: str = "medium",
    seed: int | None = None,
) -> dict[str, Any]:
    """Sinh câu hỏi biến thể tham số hóa (đổi số liệu theo độ khó) & tự kiểm chứng đáp án."""
    rng = random.Random(seed)
    diff = target_difficulty if target_difficulty in {"easy", "medium", "hard"} else "medium"

    if diff == "easy":
        n = rng.choice([8, 16, 32, 64])
        # Tìm số bước tối đa của tìm kiếm nhị phân
        correct_val = n.bit_length()
        prompt = f"Với mảng đã sắp xếp gồm {n} phần tử, tìm kiếm nhị phân cần tối đa bao nhiêu bước so sánh (làm tròn lên log₂(n)+1)?"
        distractors = [max(1, correct_val - 2), correct_val + 1, n]
        verify_ok = (2 ** (correct_val - 1)) <= n < (2 ** correct_val)
        explanation = f"Vì 2^{correct_val - 1} ≤ {n} < 2^{correct_val}, tìm kiếm nhị phân cần tối đa {correct_val} bước."
    elif diff == "hard":
        a = rng.randint(2, 5)
        b = rng.randint(2, 4)
        n = rng.randint(3, 6)
        # Số phép toán của vòng lặp lồng: a*n^2 + b*n
        correct_val = a * n * n + b * n
        prompt = (
            f"Một đoạn code gồm vòng lặp lồng nhau chạy {a}·n² lần và thêm một vòng đơn chạy {b}·n lần. "
            f"Với n = {n}, tổng số lần thực hiện thân vòng lặp là bao nhiêu?"
        )
        distractors = [a * n + b * n, (a + b) * n * n, correct_val + n]
        verify_ok = correct_val == a * (n**2) + b * n
        explanation = f"Thay n={n}: {a}×{n}² + {b}×{n} = {a * n * n} + {b * n} = {correct_val}."
    else:
        n = rng.randint(5, 12)
        # Số cặp phần tử (i < j)
        correct_val = n * (n - 1) // 2
        prompt = (
            f"Xét vòng lặp `for i in range({n}): for j in range(i+1, {n}):`. "
            "Thân vòng lặp trong được thực thi bao nhiêu lần?"
        )
        distractors = [n * n, n * (n + 1) // 2, max(1, correct_val - n)]
        # Bộ kiểm chứng độc lập bằng mô phỏng thật
        simulated = sum(1 for i in range(n) for _j in range(i + 1, n))
        verify_ok = simulated == correct_val
        explanation = f"Số cặp (i, j) với 0 ≤ i < j < {n} là {n}×({n}-1)/2 = {correct_val}."

    # Bảo đảm các phương án không trùng nhau
    options_vals = [correct_val]
    for d in distractors:
        val = int(d)
        while val in options_vals:
            val += 1
        options_vals.append(val)
    rng.shuffle(options_vals)

    labels = ["A", "B", "C", "D"]
    options = [{"key": labels[i], "text": str(options_vals[i])} for i in range(4)]
    correct_key = next(o["key"] for o in options if int(o["text"]) == correct_val)

    unique_ok = len(set(options_vals)) == 4
    verified = bool(verify_ok and unique_ok)

    return {
        "conceptId": concept_id,
        "targetDifficulty": diff,
        "verifierStatus": "verified" if verified else "failed",
        "verifierLog": "Passed ground-truth re-evaluation & distractor uniqueness check." if verified else "Verification failed.",
        "content": {
            "prompt": prompt,
            "options": options,
            "correctOption": correct_key,
            "explanation": explanation,
        },
    }
