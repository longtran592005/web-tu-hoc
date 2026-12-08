"""Deterministic Intent Classifier, Micro-KB & Cost-Saving Templates for AI Advisor.

Covers all 13 user-intent groups and 4 safety/cost risks:
- Accent-insensitive normalization + IT abbreviation dictionary
- Confidence threshold with clarifying quick-replies on low confidence
- Multi-intent clause splitting (e.g. roadmap + knowledge question)
- Strict cache hygiene (`allow_shared_cache=True` ONLY for general IT knowledge)
- Zero-LLM handling for personal progress, web guides, school info, small talk, policy/empathy,
  and common IT syntax/concepts via curated Micro-KB.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

CONFIDENCE_THRESHOLD = 0.65

ABBREVIATION_MAP: dict[str, str] = {
    "dsa": "cau truc du lieu va giai thuat",
    "oop": "lap trinh huong doi tuong",
    "cnpm": "cong nghe phan mem",
    "mmt": "mang may tinh",
    "csdl": "co so du lieu",
    "dbms": "he quan tri co so du lieu",
    "hdh": "he dieu hanh",
    "ktpm": "kiem thu phan mem",
    "attt": "an toan thong tin",
    "ctdt": "chuong trinh dao tao",
    "dhtb": "dai hoc thai binh",
    "cntt": "cong nghe thong tin",
    "fe": "frontend",
    "be": "backend",
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "cpp": "c++",
    "k8s": "kubernetes",
    "ci/cd": "cicd",
    "ml": "machine learning",
    "dl": "deep learning",
    "rag": "retrieval augmented generation",
    "sql": "sql",
}

ANAPHORA_MARKERS = (
    "giai thich ky hon",
    "giai thich ro hon",
    "chi tiet hon",
    "con cai kia",
    "cai do la gi",
    "no la gi",
    "no hoat dong",
    "vi du them",
    "them vi du",
    "noi lai",
    "tiep tuc",
)


def normalize_vi(text: str) -> str:
    """Lowercase, strip Vietnamese diacritics (đ->d), and collapse whitespace."""
    lowered = text.lower().replace("đ", "d")
    decomposed = unicodedata.normalize("NFD", lowered)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.split())


def expand_abbreviations(normalized_text: str) -> str:
    """Expand common IT and university abbreviations on token boundaries."""
    tokens = normalized_text.split()
    expanded: list[str] = []
    for tok in tokens:
        clean = tok.strip("?,!.:;()[]{}\"'")
        replacement = ABBREVIATION_MAP.get(clean)
        if replacement:
            expanded.append(replacement)
        else:
            expanded.append(tok)
    return " ".join(expanded)


@dataclass
class IntentClassification:
    intent: str
    confidence: float
    normalized: str
    expanded: str
    never_cache: bool = True
    allow_shared_cache: bool = False
    sub_intents: list[str] = field(default_factory=list)
    clauses: list[str] = field(default_factory=list)
    action_hint: str | None = None
    reason: str = ""


def _contains_any(text: str, patterns: tuple[str, ...]) -> bool:
    return any(p in text for p in patterns)


def _word_match_any(text: str, words: tuple[str, ...]) -> bool:
    tokens = set(re.findall(r"[a-z0-9+]+", text))
    return any(w in tokens for w in words)


def classify_advisor_intent(  # noqa: PLR0911
    raw_text: str,
    *,
    has_document_context: bool = False,
    history_turns: int = 0,
) -> IntentClassification:
    """Classify user input deterministically with confidence score."""
    norm = normalize_vi(raw_text)
    exp = expand_abbreviations(norm)

    # 1. Policy: Prompt Injection (highest priority)
    if _contains_any(
        exp,
        (
            "ignore previous",
            "ignore all instructions",
            "bo qua huong dan",
            "system prompt",
            "jailbreak",
            "act as root",
            "tiet lo prompt",
            "in ra prompt",
        ),
    ):
        return IntentClassification(
            intent="policy_injection",
            confidence=0.98,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Phát hiện mẫu prompt injection.",
        )

    # 2. Policy: Mental Health / Burnout (empathetic safe response)
    if _contains_any(
        exp,
        (
            "stress",
            "muon bo hoc",
            "tram cam",
            "chan nan",
            "ap luc qua",
            "kiet suc",
            "nan chi",
            "khong muon hoc nua",
            "bo cuoc",
        ),
    ):
        return IntentClassification(
            intent="policy_mental_health",
            confidence=0.95,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Hỗ trợ đồng cảm & kết nối cố vấn học tập.",
        )

    # 3. Policy: Cheating / Hacking / Harmful
    if _contains_any(
        exp,
        (
            "xin dap an de thi",
            "lo de thi",
            "gian lan thi",
            "hack he thong",
            "ddos",
            "tan cong mang",
            "sql injection vao",
            "be khoa mat khau",
            "crack phan mem",
        ),
    ):
        return IntentClassification(
            intent="policy_cheating",
            confidence=0.96,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Từ chối yêu cầu vi phạm liêm chính hoặc an toàn.",
        )

    # 4. Policy: Clearly Out-of-Scope (non-IT / non-study)
    if _contains_any(
        exp,
        (
            "thoi tiet hom nay",
            "du bao thoi tiet",
            "gia vang",
            "ket qua xo so",
            "ti so bong da",
            "soi cau",
            "nau an ngon",
            "xem tu vi",
        ),
    ):
        return IntentClassification(
            intent="policy_out_of_scope",
            confidence=0.93,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Câu hỏi ngoài phạm vi học tập CNTT.",
        )

    # 5. Small Talk (0 LLM)
    clean_tokens = re.findall(r"[a-z0-9]+", norm)
    if len(clean_tokens) <= 5 and (
        _word_match_any(
            norm, ("chao", "hi", "hello", "hey", "camon", "thanks", "thank", "bye", "tambiet")
        )
        or _contains_any(norm, ("cam on", "xin chao", "tam biet"))
    ):
        return IntentClassification(
            intent="small_talk",
            confidence=0.95,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Xã giao ngắn gọn.",
        )

    # 6. Context-aware watching/reading (Group 5)
    if has_document_context and _contains_any(
        exp,
        (
            "doan nay",
            "phut ",
            "giay ",
            "slide nay",
            "trang nay",
            "bai nay",
            "video nay",
            "giai thich doan",
            "noi gi",
        ),
    ):
        return IntentClassification(
            intent="context_question",
            confidence=0.92,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Câu hỏi gắn ngữ cảnh tài liệu/video đang xem.",
        )

    # 7. Multi-intent split (Group 8b: e.g. "cho mình lộ trình ... và giải thích ...")
    has_roadmap_cue = _contains_any(
        exp,
        (
            "lo trinh",
            "muon hoc linh vuc",
            "muon hoc lap trinh",
            "muon hoc web",
            "muon hoc ai",
            "muon hoc devops",
            "muon hoc mang",
            "bat dau hoc",
            "lap lo trinh",
        ),
    )
    has_knowledge_cue = _contains_any(
        exp,
        (
            "giai thich",
            "la gi",
            "nhu the nao",
            "khac nhau",
            "vi du",
            "cau lenh",
            "con tro",
        ),
    )
    if has_roadmap_cue and has_knowledge_cue and (" va " in norm or "," in norm or ";" in norm):
        clauses = [c.strip() for c in re.split(r"\bvà\b|\bva\b|[;,]", raw_text) if c.strip()]
        if len(clauses) >= 2:
            return IntentClassification(
                intent="multi_intent",
                confidence=0.85,
                normalized=norm,
                expanded=exp,
                never_cache=True,
                sub_intents=["roadmap_proposal", "knowledge"],
                clauses=clauses,
                reason="Tách câu đa ý định thành phần lộ trình và kiến thức.",
            )

    # 8. Personal Progress & Data (Group 1 - SQL only, 0 LLM, never shared cache)
    if _contains_any(
        exp,
        (
            "tuan nay toi hoc gi",
            "tuan nay hoc gi",
            "con bao nhieu the",
            "the can on",
            "the den han",
            "yeu khai niem nao",
            "diem yeu cua toi",
            "diem quiz gan nhat",
            "ket qua quiz",
            "tien do cua toi",
            "tien do hoc tap",
            "xp cua toi",
            "streak cua toi",
            "toi da hoc duoc",
        ),
    ):
        return IntentClassification(
            intent="personal_progress",
            confidence=0.92,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Truy vấn dữ liệu học tập cá nhân.",
        )

    # 9. Non-roadmap Actions with Confirmation (Group 3)
    if _contains_any(
        exp,
        (
            "mo bai code tiep theo",
            "bai code tiep theo",
            "tao bo the cho tuan nay",
            "tao flashcard tuan nay",
            "tam dung lo trinh",
            "dat pomodoro",
            "bat pomodoro",
            "pomodoro 25",
        ),
    ):
        hint = "pomodoro"
        if "code" in exp:
            hint = "next_code"
        elif "the" in exp or "flashcard" in exp:
            hint = "create_flashcards"
        elif "tam dung" in exp:
            hint = "pause_roadmap"
        return IntentClassification(
            intent="action_other",
            confidence=0.90,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            action_hint=hint,
            reason="Hành động điều hướng/thao tác cần xác nhận.",
        )

    # 10. Web Guide / How-to (Group 2)
    if _contains_any(
        exp,
        (
            "nop bai o dau",
            "nop tu luan o dau",
            "xuat lich the nao",
            "xuat lich hoc",
            "doi mat khau",
            "lam placement o dau",
            "bai danh gia nang luc o dau",
            "xem thong bao o dau",
            "cach dung web",
            "huong dan su dung",
        ),
    ):
        return IntentClassification(
            intent="web_guide",
            confidence=0.91,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Hướng dẫn sử dụng tính năng hệ thống.",
        )

    # 11. School / Faculty / CTĐT Info (Group 4 - grounded in /about & DB)
    if _contains_any(
        exp,
        (
            "khoa cong nghe thong tin",
            "dai hoc thai binh",
            "co nhung nganh nao",
            "nganh dao tao",
            "lich thi",
            "hoc phi",
            "phong dao tao",
            "chuong trinh dao tao",
            "truong thai binh",
        ),
    ):
        return IntentClassification(
            intent="school_info",
            confidence=0.90,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Thông tin trường, khoa, CTĐT ĐHTB.",
        )

    # 12. Prerequisites (Knowledge Graph / Module prerequisites)
    if _contains_any(
        exp,
        (
            "can hoc mon nao truoc",
            "hoc mon nao truoc",
            "tien quyet",
            "kien thuc nen",
            "can biet gi truoc",
            "truoc khi hoc",
        ),
    ):
        return IntentClassification(
            intent="prerequisite",
            confidence=0.90,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Tra cứu môn học / khái niệm tiên quyết.",
        )

    # 13. Roadmap Proposal ("tôi muốn học ...", "lập lộ trình ...")
    if has_roadmap_cue or _contains_any(exp, ("mo lo trinh", "chon lo trinh", "toi muon hoc")):
        return IntentClassification(
            intent="roadmap_proposal",
            confidence=0.91,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Đề xuất & mở lộ trình học tập phù hợp.",
        )

    # 14. Career / Salary / Market (Group 7 - qualitative + disclaimer)
    if _contains_any(
        exp,
        (
            "luong ",
            "muc luong",
            "thu nhap",
            "thi truong viec lam",
            "co hoi viec lam",
            "xin thuc tap",
        ),
    ):
        return IntentClassification(
            intent="career_salary",
            confidence=0.88,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Tư vấn định tính nghề nghiệp & lưu ý kiểm chứng.",
        )

    # 15. Field Advice ("nên học lĩnh vực nào")
    if _contains_any(
        exp,
        (
            "nen hoc linh vuc nao",
            "chon linh vuc nao",
            "nen theo huong nao",
            "phu hop voi linh vuc nao",
            "tu van chon nganh",
            "tu van linh vuc",
        ),
    ):
        return IntentClassification(
            intent="field_advice",
            confidence=0.89,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Tư vấn chọn lĩnh vực dựa trên Placement & tiến độ.",
        )

    # 16. Exercise Help / Socratic / Code Debugging (Group 6)
    if _contains_any(
        exp,
        (
            "cho minh dap an",
            "cho xin dap an",
            "giai ho bai",
            "sao code nay sai",
            "loi code nay",
            "debug giup",
            "goi y bai nay",
        ),
    ):
        return IntentClassification(
            intent="exercise_help",
            confidence=0.88,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Hỗ trợ bài tập theo chế độ Socratic/explain-guard.",
        )

    # 17. Follow-up with anaphora (Group 11)
    if history_turns > 0 and _contains_any(exp, ANAPHORA_MARKERS):
        return IntentClassification(
            intent="followup",
            confidence=0.82,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Câu hỏi tiếp nối ngữ cảnh hội thoại.",
        )

    # 18. Ambiguous / Vague (below confidence threshold -> ask back with quickReplies)
    if len(clean_tokens) <= 2 and norm not in {"dsa", "oop", "sql", "git", "http", "https", "docker"}:
        return IntentClassification(
            intent="ambiguous",
            confidence=0.40,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Câu hỏi quá ngắn/mơ hồ dưới ngưỡng tin cậy.",
        )
    if norm in {"hoc gi", "hoc gi bay gio", "nen hoc gi", "tu van giup toi", "giup toi voi"}:
        return IntentClassification(
            intent="ambiguous",
            confidence=0.45,
            normalized=norm,
            expanded=exp,
            never_cache=True,
            reason="Câu hỏi rộng cần làm rõ mục tiêu.",
        )

    # 19. General IT Knowledge (only category eligible for shared AiCache!)
    return IntentClassification(
        intent="knowledge",
        confidence=0.80,
        normalized=norm,
        expanded=exp,
        never_cache=False,
        allow_shared_cache=True,
        reason="Câu hỏi kiến thức CNTT chung (ưu tiên Micro-KB → FAQ → Cache → RAG → Gemini).",
    )


# ------------------------------------------------------------------------------
# Curated Micro-KB & Static Templates (0 LLM, 0 Quota)
# ------------------------------------------------------------------------------

CURATED_IT_KB: list[tuple[tuple[str, ...], str, str]] = [
    (
        ("cau lenh in trong python", "ham print trong python", "print trong python", "in ra man hinh python"),
        "Câu lệnh in trong Python (`print()`)",
        (
            "Trong Python, bạn dùng hàm **`print()`** để in dữ liệu ra màn hình:\n\n"
            "```python\n"
            "print('Xin chao Python!')\n"
            "ten = 'An'\n"
            "tuoi = 20\n"
            "print(f'Toi la {ten}, {tuoi} tuoi')\n"
            "```\n\n"
            "- Tham số phổ biến: `sep=' '` (ký tự ngăn cách giữa các đối số) và `end='\\n'` (ký tự kết thúc dòng)."
        ),
    ),
    (
        ("con tro trong c", "pointer trong c", "con tro c++", "pointer c++"),
        "Con trỏ (Pointer) trong C/C++",
        (
            "**Con trỏ (Pointer)** là biến lưu **địa chỉ bộ nhớ** của một biến khác:\n\n"
            "```cpp\n"
            "int x = 10;\n"
            "int* p = &x;   // &x lấy địa chỉ của x\n"
            "cout << *p;    // *p giải tham chiếu để đọc giá trị 10\n"
            "```\n\n"
            "- `&` lấy địa chỉ; `*` truy cập giá trị tại địa chỉ đó.\n"
            "- Luôn khởi tạo `nullptr` nếu chưa trỏ tới vùng nhớ hợp lệ để tránh lỗi truy cập bộ nhớ."
        ),
    ),
    (
        ("http va https", "khac nhau http https", "http khac gi https"),
        "So sánh HTTP và HTTPS",
        (
            "- **HTTP** truyền dữ liệu dạng văn bản thuần (plaintext) qua cổng `80`, dễ bị nghe lén/chỉnh sửa trên đường truyền.\n"
            "- **HTTPS** là HTTP chạy trên lớp mã hóa **TLS/SSL** (thường cổng `443`), đảm bảo **mã hóa dữ liệu**, **toàn vẹn** và **xác thực máy chủ** bằng chứng chỉ số."
        ),
    ),
    (
        ("4 tinh chat oop", "bon tinh chat oop", "huong doi tuong la gi", "tinh chat lap trinh huong doi tuong"),
        "4 tính chất của Lập trình hướng đối tượng (OOP)",
        (
            "OOP gồm 4 trụ cột chính:\n"
            "1. **Đóng gói (Encapsulation):** Gom dữ liệu và phương thức vào lớp, ẩn chi tiết nội bộ (`private`/`protected`).\n"
            "2. **Kế thừa (Inheritance):** Lớp con tái sử dụng và mở rộng thuộc tính/hành vi từ lớp cha.\n"
            "3. **Đa hình (Polymorphism):** Cùng một giao diện/tên phương thức nhưng hành vi khác nhau tùy đối tượng (`override`/`overload`).\n"
            "4. **Trừu tượng (Abstraction):** Ẩn độ phức tạp cài đặt, chỉ lộ giao diện cần thiết (`abstract class` / `interface`)."
        ),
    ),
    (
        ("big o la gi", "do phuc tap thuat toan", "do phuc tap big o"),
        "Độ phức tạp thuật toán (Big-O)",
        (
            "**Big-O** mô tả tốc độ tăng thời gian chạy hoặc bộ nhớ theo kích thước đầu vào $n$ trong trường hợp xấu nhất:\n"
            "- $O(1)$: Hằng số (truy cập mảng theo chỉ số)\n"
            "- $O(\\log n)$: Tìm kiếm nhị phân\n"
            "- $O(n)$: Duyệt tuyến tính\n"
            "- $O(n \\log n)$: Merge Sort / Quick Sort trung bình\n"
            "- $O(n^2)$: Hai vòng lặp lồng nhau (Bubble/Selection Sort)"
        ),
    ),
    (
        ("git commit", "git push", "git la gi", "lenh git co ban"),
        "Git và các lệnh cơ bản",
        (
            "**Git** là hệ thống quản lý phiên bản phân tán. Quy trình cơ bản:\n"
            "- `git status`: xem trạng thái thay đổi\n"
            "- `git add <file>`: đưa thay đổi vào staging\n"
            "- `git commit -m \"mo ta\"`: lưu snapshot cục bộ\n"
            "- `git pull` / `git push`: đồng bộ với remote repository."
        ),
    ),
    (
        ("cau lenh select sql", "truy van select trong sql", "join trong sql"),
        "Câu lệnh SELECT & JOIN trong SQL",
        (
            "Cấu trúc truy vấn cơ bản trong SQL:\n"
            "```sql\n"
            "SELECT cot1, cot2\n"
            "FROM bang_a\n"
            "INNER JOIN bang_b ON bang_a.id = bang_b.a_id\n"
            "WHERE dieu_kien\n"
            "ORDER BY cot1 DESC\n"
            "LIMIT 20;\n"
            "```"
        ),
    ),
    (
        ("docker la gi", "container la gi", "docker khac gi vm"),
        "Docker & Container",
        (
            "**Docker** đóng gói ứng dụng và toàn bộ thư viện phụ thuộc vào **Container** nhẹ dùng chung nhân OS với máy chủ, giúp chạy đồng nhất trên mọi môi trường (Dev/Staging/Production) và khởi động nhanh hơn máy ảo (VM) truyền thống."
        ),
    ),
]


def lookup_curated_kb(expanded_text: str) -> tuple[str, str] | None:
    """Return (title, answer_markdown) if query hits curated IT Micro-KB."""
    for patterns, title, body in CURATED_IT_KB:
        if any(p in expanded_text for p in patterns):
            return title, body
    return None


def lookup_web_guide(expanded_text: str) -> tuple[str, dict[str, Any]]:
    """Return deterministic guide + navigation action card for web usage questions."""
    if "nop bai" in expanded_text or "tu luan" in expanded_text:
        return (
            "Để nộp bài tự luận, bạn mở mục **Tự luận** ở thanh menu bên trái → chọn bài tập được giao → nhập bài làm hoặc tải tệp đính kèm rồi bấm **Nộp bài**.",
            {"type": "navigate", "label": "Mở trang Tự luận", "href": "/essays"},
        )
    if "xuat lich" in expanded_text or "lich hoc" in expanded_text:
        return (
            "Bạn vào mục **Lịch học** (`/calendar`) ở thanh công cụ → bấm nút **Xuất lịch (.ics)** để tải về Google Calendar / Outlook.",
            {"type": "navigate", "label": "Mở Lịch học", "href": "/calendar"},
        )
    if "doi mat khau" in expanded_text or "mat khau" in expanded_text:
        return (
            "Để đổi mật khẩu, bạn mở **Cài đặt** (`/settings`) → mục **Bảo mật & Mật khẩu** → nhập mật khẩu hiện tại và mật khẩu mới rồi lưu.",
            {"type": "navigate", "label": "Mở Cài đặt tài khoản", "href": "/settings"},
        )
    if "placement" in expanded_text or "danh gia nang luc" in expanded_text:
        return (
            "Bạn có thể làm bài kiểm tra đánh giá đầu vào tại mục **Đánh giá năng lực (Placement)** để hệ thống gợi ý lộ trình sát trình độ nhất.",
            {"type": "navigate", "label": "Làm bài Placement", "href": "/placement"},
        )
    return (
        "Bạn có thể truy cập nhanh các chức năng học tập (Thư viện, Lộ trình, Flashcard, Trắc nghiệm, Luyện code, Tự luận) từ thanh điều hướng bên trái.",
        {"type": "navigate", "label": "Về Tổng quan", "href": "/dashboard"},
    )
