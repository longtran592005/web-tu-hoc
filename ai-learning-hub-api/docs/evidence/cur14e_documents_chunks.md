# CUR-14e Mục 5: Giáo trình, TextChunks & Giải thích con số 88

- **Tổng số học phần (`curriculum_modules`)**: **88** = `77` học phần lộ trình 12 lĩnh vực (CUR-4..9) + `11` học phần khung CTĐT ĐH Thái Bình (`CTDT-*`, `total_weeks=0`, CUR-13 B2).
- **Vì sao trước đây chỉ có 30 tài liệu / 131 chương**: `seed_content.py` cũ giới hạn `modules[:40]` (trong 40 học phần đầu theo alphabet có 11 học phần `CTDT-*` 0 tuần nên chỉ tạo 29 giáo trình + 1 tài liệu ĐHTB = 30).
- **Sau khi bỏ giới hạn & chia chunk theo mục**:
  - Tài liệu (`documents`): **78** (toàn bộ học phần có tuần học + tài liệu ĐHTB)
  - Chương (`chapters`): **334** (đủ toàn bộ tuần học)
  - Chunks RAG (`text_chunks`): **667** (trung bình **608.0 từ/chunk**, có tiêu đề mục & nguồn `module.code / Tuần X`)
