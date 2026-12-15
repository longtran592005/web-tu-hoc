# 3. Hệ thống Cá nhân hóa (CUR-16 — trích xuất 2026-12-15 16:16:51 +07:00)

## 3.1 Mô hình người học theo khái niệm (A1)
- **Có trong mã**: CÓ (`app/services/personalization/bkt.py`, `elo.py`, `confidence.py`, `updater.py`).
- **Thuật toán & Công thức chính xác**:
  - **Suy giảm theo thời gian** (`bkt.py:31-43`): `retention = exp(-elapsed_days / (max(1.0, stability_days) * 3.0))`; `decayed = 0.08 + (p_know - 0.08) * retention` (clamp `[0.01, 0.99]`).
  - **BKT Posterior & Transition** (`bkt.py:53-98`):
    - Tham số mặc định (`BktParams`, `bkt.py:11-18`): `p_init=0.20`, `p_learn=0.15`, `p_slip=0.10`, `p_guess=0.20`.
    - Dự đoán trước cập nhật: `pred_correct = p * (1 - p_slip) + (1 - p) * p_guess`.
    - `post_c = (prior * (1 - p_slip)) / (prior * (1 - p_slip) + (1 - prior) * p_guess)`
    - `post_w = (prior * p_slip) / (prior * p_slip + (1 - prior) * (1 - p_guess))`
    - `posterior = obs * post_c + (1 - obs) * post_w`
    - `p_after = posterior + (1 - posterior) * p_learn`
  - **Elo + RD** (`elo.py:34-55`): `expected = 1 / (1 + 10^((item_rating - user_rating)/400))`; `K = 16 + ((rd - 50)/300)*48` (clamp `[16, 64]`); `rating_after = user_rating + K * (score - expected)`; `rd_after = max(50, rd * 0.90)`.
  - **Độ tin cậy** (`confidence.py:12-27`): `raw = 0.45*(1-exp(-obs/5)) + 0.25*((350-rd)/300) + 0.15*min(1, div/3) + 0.15*exp(-days/60)`. Nếu `obs < 3` hoặc `score < 0.40` → `"low"` (*"Chưa đủ dữ liệu"*).
  - **Nguồn cập nhật tự động**: Hook trực tiếp tại `quiz.py:692-698` (`submit_attempt`); cập nhật theo lô từ quiz qua `POST /api/v1/personalization/recompute`. Code/Flashcard/Placement chưa gắn hook tự động từng phát một.
  - **Test**: `tests/test_personalization_core.py` (6 tests pass).

## 3.2 Hồ sơ hành vi (A2)
- **Có trong mã**: CÓ (`app/services/personalization/behavior.py`, bảng `learner_behavior_profiles`).
- **Chỉ số tính từ `study_sessions`, `quiz_attempts`, `flashcard_reviews`, `code_submissions` (30 ngày)**: `preferred_hours_hist` (24 bucket giờ UTC+7), `avg_session_minutes`, `completion_rate`, `avg_response_seconds`, `abandon_rate`, `modality_completion`, `active_days_30d`.

## 3.3 Mục tiêu & ràng buộc (A3)
- **Có trong mã**: CÓ (`learner_goals` trong `app/models/personalization.py`, API `GET/PUT /api/v1/personalization/goals`, UI `/mastery`).
- **Trường**: `goal_type` (`pass_course|internship|job_role|certificate|custom`), `weekly_hours`, `deadline_date`, `self_level`, `preferred_language`.

## 3.4 "Việc nên làm tiếp theo" (B1 + F2)
- **Có trong mã**: CÓ (`app/services/personalization/next_best_action.py:36-96`).
- **Công thức**: `total = 0.40 * (1 - p_know) + 0.25 * (descendant_count / max_desc) + 0.20 * urgency + 0.15 * max(0, 1 - |p_know - 0.55|/0.55)`.
- **Ghi nhận phản hồi**: `POST /api/v1/personalization/recommendations/<built-in function id>/respond` (`accepted | dismissed | snoozed`), lưu vào `adaptive_recommendations`.
- **Giao diện**: `NextBestActionsCard` trên `/dashboard` (nút *"Tại sao?"* hiện 4 trọng số).

## 3.5 Lộ trình tự điều chỉnh & Kế hoạch ngược (B2 + B4)
- **Có trong mã**: CÓ (`living_roadmap.py:16-86`, `backward_planner.py:10-77`).
- **Ngưỡng chính xác**: `dynamic_skip` khi `>= 3` khái niệm `p_know >= 0.85` (`confidence != low`); `insert_prerequisite` khi khái niệm nền `p_know < 0.50`; `deadline_shift` khi `lag_weeks / standard_weeks >= 0.15`.
- **Test**: `tests/test_personalization_wave2.py` (4 tests pass).

## 3.6 Kiểm tra đầu vào thích ứng (C1)
- **Có trong mã**: CÓ (`cat_engine.py:25-100`, API `POST /api/v1/personalization/cat/next-question` + luồng cũ `placement.py`).
- **Thuật toán**: IRT 2PL `P = 1 / (1 + exp(-a*(theta - b)))`, Fisher Info `I = a^2 * P * (1-P)`, ước lượng EAP trên grid `[-3.0, +3.0]` (bước `0.1`). Dừng khi `bank_exhausted` hoặc `num_answered >= 12` hoặc (`num_answered >= 5` và `SE <= 0.35`).

## 3.7 ZPD & Ôn tập trộn theo khái niệm (C2 + C3)
- **Có trong mã**: CÓ (`zpd_selector.py:18-47`, `concept_review_scheduler.py:18-45`).
- **Dải ZPD**: `[0.60, 0.80]`, `elo_expected_prob = 1 / (1 + 10^((item_elo - user_elo)/400))`, phạt nhân `0.45` nếu `recently_seen`.

## 3.8 Chẩn đoán lỗi & Hiểu nhầm (C4)
- **Có trong mã**: CÓ (`error_analyzer.py:15-75`, bảng `question_misconceptions` & `learner_error_patterns`).
- **Số mẫu lỗi code nhận diện**: 5 mẫu (`assign_vs_eq`, `off_by_one`, `division_or_bounds_runtime`, `wrong_complexity_tle`, `missing_edge_case`).
- **Số câu `quiz_questions` gắn `concept_id` hiện tại**: xem `06_content.md` (`168` / `1544` câu). Bảng `question_misconceptions` hiện có `0` dòng seed sẵn.

## 3.9 Học liệu (B3), Nhiệm vụ/Nhắc/Nhóm ẩn danh/Cảnh báo sớm (E1–E4)
- **B3 (`resource_ranker.py:19-62`)**: Bayesian shrinkage `shrunk_gain = (n * avg_quiz_gain + 5 * 0.08) / (n + 5)`, `score = 0.50*max(0, shrunk_gain+0.2) + 0.25*completion_rate + 0.15*dur_fit + lang_bonus` (không dùng VARK).
- **E1–E4 (`social_motivation.py:10-108`)**: 3 nhiệm vụ cá nhân/ngày; giờ nhắc peak + backoff `2^(ignored-2)` ngày; so sánh nhóm bắt buộc **k-anonymity `min_k = 10`**; nâng cấp cảnh báo sớm theo `avg_p_know < 0.40`, `abandon_rate >= 0.40`, `dismissed >= 3`.

## 3.10 Giao diện Hồ sơ năng lực & Giải thích
- Route: `/vi/mastery` (`src/app/[locale]/(app)/mastery/page.tsx`, `MasteryProfileView`).

## 3.11 Mô phỏng có kiểm soát 3 hồ sơ (ví dụ minh họa, KHÔNG phải kết quả đánh giá, KHÔNG ghi DB)
```json
[
  {
    "profile": "novice",
    "input_observations": 2,
    "bkt_p_know": 0.17114,
    "stability_days": 3.43,
    "elo_rating": 917.21,
    "elo_rd": 283.52,
    "confidence": {
      "score": 0.454,
      "label": "low"
    },
    "cat": {
      "theta": -0.841,
      "se": 0.8256
    },
    "top_nba": {
      "title": "Ôn khái niệm: Con trỏ",
      "score": 0.7682,
      "factors": {
        "weakness": 0.829,
        "importance": 1.0,
        "urgency": 0.7,
        "zpdFit": 0.311
      }
    },
    "top_zpd": {
      "itemId": "q_easy",
      "title": "Câu dễ",
      "conceptId": "c_ptr",
      "difficulty": "easy",
      "itemElo": 850.0,
      "predictedSuccess": 0.596,
      "inZpd": false,
      "fitScore": 0.7911,
      "extra": {}
    },
    "living_roadmap_proposals": [
      {
        "type": "insert_prerequisite",
        "reason": "Khái niệm nền “Con trỏ” hiện chỉ đạt khoảng 17%. Đề xuất chèn 1 buổi ôn bổ sung trước khi sang bài tiếp theo."
      },
      {
        "type": "deadline_shift",
        "reason": "Tiến độ hiện chậm 3 tuần so với lịch gốc (25%). Đề xuất co dãn lại 10 tuần còn lại để giữ hạn chót mà không dồn bài quá tải."
      }
    ],
    "backward_plan": {
      "feasible": false,
      "shortfallHours": 12.0,
      "optionsCount": 3
    }
  },
  {
    "profile": "mixed_strong_base_weak_major",
    "input_observations": 5,
    "bkt_p_know": 0.650965,
    "stability_days": 10.45,
    "elo_rating": 1016.28,
    "elo_rd": 206.74,
    "confidence": {
      "score": 0.704,
      "label": "medium"
    },
    "cat": {
      "theta": 0.3301,
      "se": 0.7578
    },
    "top_nba": {
      "title": "Ôn khái niệm: Con trỏ",
      "score": 0.6521,
      "factors": {
        "weakness": 0.349,
        "importance": 1.0,
        "urgency": 0.7,
        "zpdFit": 0.816
      }
    },
    "top_zpd": {
      "itemId": "q_easy",
      "title": "Câu dễ",
      "conceptId": "c_ptr",
      "difficulty": "easy",
      "itemElo": 850.0,
      "predictedSuccess": 0.723,
      "inZpd": true,
      "fitScore": 0.9549,
      "extra": {}
    },
    "living_roadmap_proposals": [],
    "backward_plan": {
      "feasible": true,
      "shortfallHours": 0.0,
      "optionsCount": 0
    }
  },
  {
    "profile": "strong",
    "input_observations": 6,
    "bkt_p_know": 0.99,
    "stability_days": 65.05,
    "elo_rating": 1180.87,
    "elo_rd": 159.54,
    "confidence": {
      "score": 0.773,
      "label": "medium"
    },
    "cat": {
      "theta": 1.3919,
      "se": 0.7003
    },
    "top_nba": {
      "title": "Ôn khái niệm: Con trỏ",
      "score": 0.424,
      "factors": {
        "weakness": 0.01,
        "importance": 1.0,
        "urgency": 0.7,
        "zpdFit": 0.2
      }
    },
    "top_zpd": {
      "itemId": "q_med",
      "title": "Câu vừa",
      "conceptId": "c_ptr",
      "difficulty": "medium",
      "itemElo": 1000.0,
      "predictedSuccess": 0.739,
      "inZpd": true,
      "fitScore": 0.9218,
      "extra": {}
    },
    "living_roadmap_proposals": [
      {
        "type": "dynamic_skip",
        "reason": "Bạn đạt mức nắm vững cao (≥ 85%) ở 3 khái niệm liên tiếp. Đề xuất bỏ phần còn lại của tuần 2 và chuyển sang tuần 3."
      }
    ],
    "backward_plan": {
      "feasible": true,
      "shortfallHours": 0.0,
      "optionsCount": 0
    }
  }
]
```
