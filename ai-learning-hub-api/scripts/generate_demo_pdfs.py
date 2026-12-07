#!/usr/bin/env python3
"""DATA-1 mục 2: sinh 6 PDF giáo trình mẫu tiếng Việt (mỗi môn một tệp).

- Dùng reportlab + Arial (C:\\Windows\\Fonts\\arial.ttf) — hỗ trợ đầy đủ dấu tiếng Việt.
- Mỗi giáo trình: 1 trang bìa + 1 trang mỗi chương (nội dung thật: lý thuyết,
  bullet, câu hỏi tự kiểm tra) + 1 trang lệnh chạy lại script.
- Song song với mỗi giáo trình, xuất `seed_data/document_chapters_extra.json`
  (chương + trang bắt đầu) và `seed_data/document_assets.json` (bản đồ
  document_id → tệp PDF tương đối trong seed_data/assets) để scripts/seed_demo.py
  nạp vào storage + chapters + text_chunks theo trang.

Chạy:  $env:PYTHONUTF8='1'
       python scripts/generate_demo_pdfs.py
Kết quả ghi ra seed_data/assets/*.pdf (được commit vào repo, dev không cần chạy lại).
"""

from __future__ import annotations

import json
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "seed_data" / "assets"
FONT_DIR = Path(r"C:\Windows\Fonts")

# Bảng giáo trình: document_id → (tiêu đề, GV tác giả, các chương [tiêu đề, nội dung])
CHAPTER_PAGE_OFFSET = 2  # chương 1 nằm ở trang 2 (trang 1 là bìa)

TEXTBOOKS: dict[str, dict] = {
    "doc_dsa_textbook": {
        "title": "Giáo trình Cấu trúc dữ liệu và Giải thuật (bản mẫu)",
        "author": "TS. Nguyễn Thị Hồng Nhung",
        "course": "crs_dsa",
        "chapters": [
            (
                "Tổng quan và phân tích độ phức tạp",
                [
                    "Cấu trúc dữ liệu là cách tổ chức thông tin trong bộ nhớ để truy xuất và cập nhật hiệu quả. "
                    "Trước khi chọn cấu trúc, ta cần ước lượng chi phí bằng ký hiệu tiệm cận O lớn, mô tả mức tăng "
                    "của thời gian chạy khi kích thước dữ liệu n tăng lên.",
                    "Phân tích độ phức tạp xét ba trường hợp: tốt nhất, xấu nhất và trung bình. Với dữ liệu lớn, "
                    "sự khác nhau giữa O(n) và O(n log n) quyết định chương trình chạy trong vài giây hay vài giờ.",
                ],
                [
                    "O(1) — truy cập theo chỉ số của mảng.",
                    "O(log n) — tìm kiếm nhị phân trên mảng đã sắp xếp.",
                    "O(n) — duyệt một lần toàn bộ danh sách.",
                    "O(n log n) — sắp xếp trộn, sắp xếp vun đống.",
                    "O(n²) — sắp xếp nổi bọt, sắp xếp chọn.",
                ],
                [
                    "Vì sao ta quan tâm độ phức tạp xấu nhất hơn trường hợp tốt nhất?",
                    "Cho hai giải pháp cùng O(n log n), tiêu chí nào để chọn?",
                ],
            ),
            (
                "Danh sách liên kết",
                [
                    "Danh sách liên kết đơn lưu mỗi phần tử trong một node gồm trường dữ liệu và con trỏ tới node kế tiếp. "
                    "Khác mảng, danh sách liên kết không cần khối bộ nhớ liền kề và chèn/xóa O(1) khi đã có con trỏ tới vị trí.",
                    "Chi phí đổi lại là truy cập tuần tự O(n) và bộ nhớ thêm cho con trỏ. Danh sách liên kết kép thêm con trỏ "
                    "lùi giúp duyệt hai chiều; danh sách vòng phù hợp bộ đệm vòng (ring buffer).",
                ],
                [
                    "Chèn đầu danh sách: O(1).",
                    "Chèn giữa khi có con trỏ node trước: O(1).",
                    "Tìm phần tử theo giá trị: O(n).",
                    "Danh sách liên kết kép: tốn thêm một con trỏ mỗi node.",
                ],
                [
                    "Khi nào nên chọn mảng thay vì danh sách liên kết?",
                    "Trình bày các bước xóa node giữa danh sách liên kết đơn.",
                ],
            ),
            (
                "Ngăn xếp và hàng đợi",
                [
                    "Ngăn xếp (stack) hoạt động theo nguyên tắc LIFO: phần tử vào sau ra trước, với hai thao tác push và pop. "
                    "Ứng dụng điển hình là khử đệ quy, kiểm tra cặp ngoặc khớp, lưu dấu vết gọi hàm (call stack).",
                    "Hàng đợi (queue) hoạt động theo FIFO: phần tử vào trước ra trước, với enqueue và dequeue. "
                    "Hàng đợi ưu tiên cho phép lấy phần tử có độ ưu tiên cao nhất bằng cấu trúc vun đống nhị phân.",
                ],
                [
                    "Cả hai đều cài đặt được bằng mảng vòng hoặc danh sách liên kết.",
                    "Stack: đánh giá biểu thức hậu tố, duyệt cây theo chiều sâu.",
                    "Queue: duyệt cây theo chiều rộng, hàng chờ tác vụ.",
                    "Deque: chèn/lấy được ở cả hai đầu.",
                ],
                [
                    "Dùng ngăn xếp kiểm tra chuỗi ngoặc hợp lệ như thế nào?",
                    "Vì sao hàng đợi ưu tiên dùng vun đống thay vì mảng sắp xếp?",
                ],
            ),
            (
                "Cây và cây nhị phân tìm kiếm",
                [
                    "Cây nhị phân tìm kiếm (BST) đảm bảo với mỗi node, mọi khóa ở cây con trái nhỏ hơn và mọi khóa ở "
                    "cây con phải lớn hơn. Tìm kiếm, chèn, xóa đều O(h) với h là chiều cao cây.",
                    "Nếu chèn dãy đã sắp xếp, BST suy biến thành danh sách với h = n. Cây cân bằng (AVL, đỏ-đen) giữ "
                    "h = O(log n) bằng phép xoay sau mỗi lần chèn hoặc xóa.",
                ],
                [
                    "Duyệt giữa (in-order) của BST cho dãy tăng dần.",
                    "Xóa node có hai con: thay bằng node nhỏ nhất cây con phải.",
                    "AVL: chênh lệch chiều cao hai cây con không vượt 1.",
                    "Cây đỏ-đen: cây nhị phân tìm kiếm cân bằng gần tối ưu.",
                ],
                [
                    "Cài đặt duyệt giữa không đệ quy dùng ngăn xếp như thế nào?",
                    "Khi nào phép xoay kép cần thiết trong cây AVL?",
                ],
            ),
            (
                "Bảng băm",
                [
                    "Bảng băm ánh xạ khóa tới chỉ số mảng qua hàm băm, cho tra cứu trung bình O(1). Xung đột xảy ra khi "
                    "hai khóa cùng chỉ số: xử lý bằng chuỗi nối (chaining) hoặc thăm dò mở (open addressing).",
                    "Hệ số nạp (load factor) quá cao làm chuỗi dài và hiệu năng giảm; bảng băm mở rộng gấp đôi và băm lại "
                    "toàn bộ khi hệ số nạp vượt ngưỡng, thường là 0.75.",
                ],
                [
                    "Hàm băm tốt: phân bố đều, xác định, tính nhanh.",
                    "Chuỗi nối: xung đột nối vào danh sách cùng ô.",
                    "Thăm dò tuyến tính: nhảy sang ô kế tiếp khi trùng.",
                    "Băm kép: bước nhảy phụ thuộc hàm băm thứ hai.",
                ],
                [
                    "Vì sao kích thước bảng nên là số nguyên tố khi băm theo phép chia?",
                    "So sánh ưu nhược điểm chuỗi nối và thăm dò mở.",
                ],
            ),
            (
                "Đồ thị và thuật toán đồ thị",
                [
                    "Đồ thị G = (V, E) biểu diễn quan hệ giữa các đối tượng; lưu bằng ma trận kề (thích hợp đồ thị dày) "
                    "hoặc danh sách kề (đồ thị thưa, tiết kiệm bộ nhớ).",
                    "Tìm kiếm theo chiều rộng BFS cho đường đi ngắn nhất trên đồ thị không trọng số; Dijkstra giải bài toán "
                    "đường đi ngắn nhất trọng số dương; Kruskal và Prim xây dựng cây khung nhỏ nhất.",
                ],
                [
                    "BFS: hàng đợi, độ phức tạp O(V + E).",
                    "DFS: ngăn xếp hoặc đệ quy, O(V + E).",
                    "Dijkstra: hàng đợi ưu tiên, O((V + E) log V).",
                    "Sắp xếp tô pô: chỉ áp dụng cho đồ thị có hướng không có chu trình.",
                ],
                [
                    "Phát hiện chu trình trong đồ thị có hướng bằng DFS như thế nào?",
                    "Vì sao Dijkstra không đúng khi có trọng số âm?",
                ],
            ),
            (
                "Sắp xếp, tìm kiếm và quy hoạch động",
                [
                    "Sắp xếp trộn và sắp xếp vun đống đạt O(n log n) mọi trường hợp; sắp xếp nhanh trung bình O(n log n) "
                    "nhưng xấu nhất O(n²) và là lựa chọn nhanh nhất trong thực tế nhờ tính cục bộ bộ nhớ.",
                    "Quy hoạch động chia bài toán thành con chồng nhau, lưu kết quả vào bảng để tránh tính lại. "
                    "Bài toán kinh điển: ba lô, dãy con tăng dài nhất, khoảng cách soạn thảo.",
                ],
                [
                    "Sắp xếp trộn: ổn định, bộ nhớ phụ O(n).",
                    "Sắp xếp nhanh: không ổn định, tại chỗ.",
                    "Sắp xếp đếm: O(n + k) khi miền giá trị nhỏ.",
                    "Quy hoạch động từ dưới lên: điền bảng; từ trên xuống: đệ quy có ghi nhớ.",
                ],
                [
                    "Trình bày công thức quy hoạch động của bài toán ba lô 0-1.",
                    "Vì sao sắp xếp nhanh thường nhanh hơn sắp xếp trộn dù cùng O(n log n)?",
                ],
            ),
        ],
    },
    "doc_db_textbook": {
        "title": "Giáo trình Cơ sở dữ liệu (bản mẫu)",
        "author": "TS. Nguyễn Thị Hồng Nhung",
        "course": "crs_db",
        "chapters": [
            (
                "Tổng quan hệ cơ sở dữ liệu",
                [
                    "Cơ sở dữ liệu là tập dữ liệu có tổ chức phục vụ nhiều ứng dụng; hệ quản trị CSDL (DBMS) cung cấp "
                    "ngôn ngữ định nghĩa, thao tác và cơ chế đảm bảo tính nhất quán. Mô hình ba cấp — vật lý, logic, "
                    "khía cạnh — giúp tách biệt ứng dụng khỏi cách lưu trữ.",
                    "Độc lập dữ liệu logic cho phép đổi lược đồ nội miền không ảnh hưởng lược đồ khái niệm; độc lập vật lý "
                    "cho phép đổi cấu trúc lưu trữ không ảnh hưởng lược đồ logic.",
                ],
                [
                    "Thành phần: bộ xử lý truy vấn, bộ quản lý lưu trữ, bộ quản lý giao dịch.",
                    "Tính chất ACID: nguyên tố, nhất quán, cô lập, bền vững.",
                    "Người dùng: quản trị viên, lập trình viên, người dùng cuối.",
                ],
                [
                    "Phân biệt độc lập dữ liệu vật lý và logic.",
                    "Vai trò của bộ quản lý giao dịch là gì?",
                ],
            ),
            (
                "Mô hình quan hệ và đại số quan hệ",
                [
                    "Mô hình quan hệ biểu diễn dữ liệu bằng các quan hệ (bảng); mỗi quan hệ gồm bộ (tuple) và thuộc tính. "
                    "Khóa chính nhận diện bộ; khóa ngoại tham chiếu quan hệ khác, đảm bảo toàn vẹn tham chiếu.",
                    "Đại số quan hệ gồm các phép toán lựa chọn (sigma), chiếu (pi), tích Descartes, phép hợp, hiệu và "
                    "phép kết (join) — nền tảng để diễn giải truy vấn SQL.",
                ],
                [
                    "Phép kết tự nhiên ghép bộ theo các thuộc tính cùng tên.",
                    "Phép kết ngoài giữ bộ không khớp với giá trị NULL.",
                    "Phép chiếu loại trùng lặp theo mặc định.",
                    "Đại số quan hệ là cơ sở cho tối ưu truy vấn.",
                ],
                [
                    "Cho quan hệ R(A,B) và S(B,C), viết biểu thức kết tự nhiên.",
                    "Khóa ngoại vi phạm được xử lý thế nào khi xóa bộ cha?",
                ],
            ),
            (
                "Ngôn ngữ SQL",
                [
                    "SQL gồm ba phần: DDL (CREATE, ALTER, DROP), DML (SELECT, INSERT, UPDATE, DELETE) và DCL (GRANT, REVOKE). "
                    "Truy vấn SELECT kết hợp WHERE, GROUP BY, HAVING, ORDER BY để lọc và nhóm dữ liệu.",
                    "Truy vấn con dùng trong WHERE, FROM hoặc SELECT; EXISTS kiểm tra tồn tại hiệu quả hơn IN khi "
                    "bảng con lớn. Câu lệnh JOIN cho phép kết nhiều quan hệ theo điều kiện tường minh.",
                ],
                [
                    "INNER JOIN: chỉ bộ khớp điều kiện.",
                    "LEFT JOIN: giữ toàn bộ bảng trái.",
                    "GROUP BY + HAVING: lọc sau khi nhóm.",
                    "UNION loại trùng; UNION ALL giữ nguyên.",
                ],
                [
                    "Viết truy vấn đếm số sinh viên mỗi học phần, chỉ giữ nhóm ≥ 5.",
                    "Khác biệt giữa WHERE và HAVING?",
                ],
            ),
            (
                "Chuẩn hoá dữ liệu",
                [
                    "Chuẩn hoá loại bỏ dư thừa và dị thường cập nhật. Dạng chuẩn nhất (1NF) yêu cầu thuộc tính nguyên tố; "
                    "2NF loại phụ thuộc bộ phận; 3NF loại phụ thuộc bắc cầu; BCNF yêu cầu mọi chỗ xác định đều là siêu khóa.",
                    "Phân rã phải không mất thông tin và bảo toàn phụ thuộc. Phân rã về BCNF luôn không mất thông tin "
                    "nhưng có thể mất bảo toàn phụ thuộc.",
                ],
                [
                    "Phụ thuộc hàm X → Y: mỗi giá trị X xác định đúng một giá trị Y.",
                    "Phụ thuộc bắc cầu: X → Y, Y → Z nhưng Y không xác định X.",
                    "BCNF: mọi vế xác định X → A thì X là siêu khóa.",
                ],
                [
                    "Cho quan hệ có dị thường cập nhật, chỉ ra phụ thuộc bắc cầu và phân rã về 3NF.",
                    "Vì sao 3NF chưa chắc là BCNF?",
                ],
            ),
            (
                "Giao dịch và điều khiển đồng thời",
                [
                    "Giao dịch là đơn vị công việc nguyên tố. Lịch thực thi tương đương tuần tự (serializable) đảm bảo kết quả "
                    "như chạy nối tiếp. Khóa hai pha (2PL) với pha nở và pha co đảm bảo tính tuần tự nhưng có thể bế tắc.",
                    "Cấp cô lập đọc đã kết (read committed) ngăn đọc bẩn; đọc lặp lại chặn cập nhật; tuần tự hóa chặn cả đọc ảo. "
                    "Nhiều DBMS hiện đại dùng điều khiển đa phiên bản (MVCC) giảm khóa.",
                ],
                [
                    "Bế tắc: chu trình chờ — phát hiện bằng đồ thị chờ.",
                    "Chờ-châm / châm-chờ: xếp hạng theo thời hạn, hủy giao dịch trẻ.",
                    "Cấp cô lập PostgreSQL mặc định: đọc đã kết.",
                ],
                [
                    "Cho lịch s1: r1(x) r2(x) w1(x) w2(x), có tương đương tuần tự không?",
                    "MVCC xử lý đọc-ghi xung đột như thế nào?",
                ],
            ),
            (
                "Chỉ mục và tối ưu truy vấn",
                [
                    "Chỉ mục B+ cây hỗ trợ tra cứu khoảng với chiều cao log(n); chỉ mục băm nhanh cho đẳng thức nhưng "
                    "không hỗ trợ khoảng. Chỉ mục trên khóa ngoại giúp nối nhanh và ràng buộc toàn vẹn.",
                    "Bộ tối ưu chọn kế hoạch dựa trên thống kê: quét toàn bảng khi tỷ lệ chọn lớn, dùng chỉ mục khi "
                    "tỷ lệ nhỏ. Thứ tự kết và phương pháp kết (vòng lặp lồng, băm, hợp nhất sắp xếp) ảnh hưởng lớn.",
                ],
                [
                    "B+ cây: lá liên kết giúp quét khoảng.",
                    "Chỉ mục bao phủ: truy vấn chỉ đọc lá, không cần bảng.",
                    "EXPLAIN (ANALYZE): xem kế hoạch và thời gian thật.",
                ],
                [
                    "Khi nào chỉ mục làm truy vấn chậm hơn?",
                    "So sánh kết băm và hợp nhất sắp xếp.",
                ],
            ),
        ],
    },
    "doc_web_textbook": {
        "title": "Giáo trình Lập trình Web (bản mẫu)",
        "author": "ThS. Đặng Văn Kiên",
        "course": "crs_web",
        "chapters": [
            (
                "HTML và cấu trúc trang",
                [
                    "HTML mô tả cấu trúc nội dung bằng thẻ ngữ nghĩa: header, nav, main, article, section, footer. "
                    "Tài liệu hợp lệ cần khai báo DOCTYPE, một phần body duy nhất và các thẻ lồng đúng thứ tự.",
                    "Tính khả tiếp cận (accessibility) bắt đầu từ HTML đúng ngữ nghĩa: ảnh có alt, nhãn gắn với ô nhập, "
                    "tiêu đề theo thứ tự h1 → h3, liên kết có văn bản mô tả rõ.",
                ],
                [
                    "Thẻ ngữ nghĩa tốt hơn div vô danh cho SEO và trình đọc màn hình.",
                    "Thuộc tính aria-* bổ sung ngữ nghĩa khi thẻ thiếu.",
                    "Form: label, fieldset, input type phù hợp.",
                ],
                [
                    "Vì sao không nên dùng div cho mọi khối nội dung?",
                    "Trình bày cấu trúc form tiếp cận tốt.",
                ],
            ),
            (
                "CSS và bố cục hiện đại",
                [
                    "CSS điều khiển trình bày theo bậc ưu tiên (cascade) và tính kế thừa. Flexbox sắp xếp một chiều, Grid sắp xếp "
                    "hai chiều; cả hai thay thế các mẹo float cũ trong bố cục hiện đại.",
                    "Đơn vị tương đối (rem, %, ch) và truy vấn phương tiện giúp giao diện thích ứng thiết bị. "
                    "Biến CSS (custom properties) tập trung quản trị màu sắc, khoảng cách.",
                ],
                [
                    "Box model: content, padding, border, margin.",
                    "box-sizing: border-box tính cả viền vào kích thước.",
                    "Grid: grid-template-areas mô tả bố cục trực quan.",
                    "Media query: ngắt điểm theo nội dung, không theo thiết bị cụ thể.",
                ],
                [
                    "Khi nào chọn Flexbox, khi nào chọn Grid?",
                    "Tác động của box-sizing: border-box tới bố cục?",
                ],
            ),
            (
                "JavaScript và DOM",
                [
                    "JavaScript là ngôn ngữ đơn luồng với vòng lặp sự kiện; hàm đóng (closure) và nguyên mẫu (prototype) "
                    "là hai cơ chế cốt lõi. DOM là cây đối tượng tài liệu, thao tác qua createElement, appendChild, querySelector.",
                    "Ủy quyền sự kiện (event delegation) gắn một trình nghe trên phần tử cha thay vì từng con, tiết kiệm "
                    "bộ nhớ với danh sách dài. async/await làm mã bất đồng bộ dễ đọc hơn chuỗi then.",
                ],
                [
                    "var/let/const: phạm vi khối và hoisting.",
                    "Debounce và throttle cho sự kiện cuộn, nhập liệu.",
                    "fetch + async/await cho yêu cầu HTTP.",
                    "localStorage và IndexedDB cho dữ liệu phía trình duyệt.",
                ],
                [
                    "Ủy quyền sự kiện hoạt động thế nào với phần tử con thêm sau?",
                    "So sánh callback, Promise và async/await.",
                ],
            ),
            (
                "React và thành phần",
                [
                    "React xây dựng giao diện từ thành phần có trạng thái; render khai báo theo trạng thái hiện tại. "
                    "Hook cho phép thành phần hàm dùng trạng thái (useState) và hiệu ứng (useEffect).",
                    "Khóa (key) giúp React khớp danh sách giữa các lần render; bộ ghi nhớ (useMemo, useCallback) và "
                    "chia nhỏ thành phần giảm render thừa. Server Component và Suspense hỗ trợ tải chia nhỏ.",
                ],
                [
                    "useEffect: đồng bộ với hệ thống ngoài, dọn dẹp bằng hàm trả về.",
                    "Key ổn định, không dùng chỉ số mảng khi danh sách thay đổi.",
                    "Nâng trạng thái lên khi nhiều thành phần chia sẻ dữ liệu.",
                ],
                [
                    "Vì sao gọi hàm cập nhật trạng thái với giá trị hiện tại (prev) an toàn hơn?",
                    "useEffect chạy hai lần ở chế độ phát triển nghiêm ngặt — ý nghĩa gì?",
                ],
            ),
            (
                "REST API và xác thực",
                [
                    "REST dùng nguồn lực (resource) định danh bằng URI và phương thức HTTP mang ý nghĩa: GET đọc, POST tạo, "
                    "PUT/PATCH cập nhật, DELETE xóa. Mã trạng thái truyền kết quả: 2xx thành công, 4xx lỗi phía khách, 5xx lỗi máy chủ.",
                    "Xác thực phiên dùng cookie HttpOnly + SameSite chống XSS đọc token và CSRF; token JWT phù hợp kiến trúc "
                    "đa dịch vụ nhưng cần quản lý hết hạn và thu hồi.",
                ],
                [
                    "Idempotent: GET, PUT, DELETE lặp lại cho cùng kết quả.",
                    "CSRF: kiểm tra Origin/Referer hoặc token, header tùy biến.",
                    "Refresh token: lưu HttpOnly, xoay (rotate) thường xuyên.",
                    "Phân trang: page/size hoặc con trỏ (cursor).",
                ],
                [
                    "Vì sao PATCH không idempotent trong một số thiết kế?",
                    "So sánh phiên cookie và JWT cho ứng dụng một trang.",
                ],
            ),
            (
                "Triển khai và tối ưu",
                [
                    "Bản dựng sản xuất nén gói, tách mã theo lộ trình và cache dài hạn theo hàm băm nội dung. "
                    "Chỉ số LCP, INP, CLS phản ánh trải nghiệm thật; tối ưu ảnh (định dạng hiện đại, kích thước phù hợp) "
                    "và hạn chế JavaScript chặn hiển thị.",
                    "Trên máy chủ: bộ đệm HTTP (ETag, Cache-Control), CDN cho nội dung tĩnh, nén Brotli. "
                    "Giám sát lỗi thực tế bằng nhật ký và theo dõi hiệu năng người dùng thật (RUM).",
                ],
                [
                    "Code splitting: chỉ tải mã lộ trình hiện tại.",
                    "Kết nối sớm (preconnect) tới miền tài nguyên trọng yếu.",
                    "Cải tiến dần: trang vẫn dùng được khi JavaScript chậm.",
                ],
                [
                    "Ba con số nào của Core Web Vitals và ngưỡng tốt?",
                    "Cache-Control: max-age và ETag bổ trợ nhau thế nào?",
                ],
            ),
        ],
    },
    "doc_os_textbook": {
        "title": "Giáo trình Hệ điều hành (bản mẫu)",
        "author": "ThS. Đặng Văn Kiên",
        "course": "crs_os",
        "chapters": [
            (
                "Tổng quan hệ điều hành",
                [
                    "Hệ điều hành quản lý tài nguyên phần cứng và cung cấp trừu tượng cho ứng dụng: tiến trình, bộ nhớ ảo, "
                    "tệp và thiết bị. Nhân chạy đặc quyền, gọi hệ thống là cổng vào được kiểm soát từ chế độ người dùng.",
                    "Kiến trúc nhân phân tầng (mono) dễ bảo trì nhưng lớn; nhân vi mô đặt dịch vụ ngoài nhân; nhân lai "
                    "(Linux, Windows) kết hợp ưu điểm cả hai.",
                ],
                [
                    "Chế độ người dùng / chế độ nhân và gọi hệ thống.",
                    "Ngắt (interrupt) và điều khiển chuyển ngữ cảnh.",
                    "Bộ nạp khởi động và vòng đợi bận cần tránh.",
                ],
                [
                    "Vì sao thao tác I/O trực tiếp từ ứng dụng bị cấm?",
                    "So sánh nhân phân tầng và nhân vi mô.",
                ],
            ),
            (
                "Tiến trình và luồng",
                [
                    "Tiến trình là chương trình đang thực thi với không gian địa chỉ riêng; luồng là đơn vị điều độ trong "
                    "tiến trình, chia sẻ bộ nhớ. Tạo luồng rẻ hơn tiến trình nhưng yêu cầu đồng bộ khi truy cập dữ liệu chung.",
                    "Các tiến trình giao tiếp qua bộ nhớ chung hoặc truyền thông điệp (ống dẫn, hàng đợi, socket). "
                    "Mô hình tình huống sản xuất - tiêu dùng là bài toán chuẩn của phối hợp tiến trình.",
                ],
                [
                    "Trạng thái tiến trình: sẵn sàng, chạy, chờ.",
                    "Tiến trình con mồ côi và tiến trình thây ma (zombie).",
                    "Luồng người dùng và luồng nhân.",
                ],
                [
                    "Khi nào chọn đa tiến trình thay vì đa luồng?",
                    "Vùng găng là gì và vì sao cần bảo vệ?",
                ],
            ),
            (
                "Định thời CPU",
                [
                    "Bộ định thời chọn tiến trình sẵn sàng cấp CPU. FCFS đơn giản nhưng xe buýt thấp (convoy effect); "
                    "SJF tối thiểu thời gian chờ trung bình nhưng cần dự báo burst; luân phiên (RR) công bằng với lượng tử nhỏ.",
                    "Định thời ưu tiên có thể gây đói; lão hóa (aging) nâng ưu tiên theo thời gian chờ để khắc phục. "
                    "Bộ định thời đa cấp phản hồi (MLFQ) kết hợp ưu tiên và luân phiên theo hành vi.",
                ],
                [
                    "FCFS, SJF, RR, ưu tiên: ưu nhược điểm.",
                    "Lượng tử quá nhỏ → chuyển ngữ cảnh nhiều; quá lớn → kém phản hồi.",
                    "Bội số nhân (multiprocessor): cân bằng tải và độ kết dính cache.",
                ],
                [
                    "Tính thời gian chờ trung bình cho dãy burst cho trước với RR.",
                    "MLFQ điều chỉnh ưu tiên tiến trình như thế nào?",
                ],
            ),
            (
                "Đồng bộ hóa và bế tắc",
                [
                    "Tính nguyên tố (atomicity) của phần tới hạn đạt được bằng khóa quay (spinlock), mutex, semaphore "
                    "hoặc biến điều kiện. Sai lầm điển hình là quên giải phóng khóa hoặc giữ khóa khi chờ I/O.",
                    "Bế tắc cần bốn điều kiện đồng thời: loại trừ lẫn nhau, giữ và chờ, không chiếm đoạt, chờ vòng. "
                    "Phòng tránh bằng phá một điều kiện; phát hiện bằng đồ thị phân bổ tài nguyên; khôi phục bằng hủy hoặc thu hồi tài nguyên.",
                ],
                [
                    "Semaphore đếm và nhị phân — khác biệt với mutex.",
                    "Monitor: khóa + biến điều kiện.",
                    "Thuật toán bậc thang (lock ordering) tránh bế tắc.",
                ],
                [
                    "Cho ba tiến trình ba tài nguyên, vẽ đồ thị chờ.",
                    "Vì sao khóa quay hợp cho phần tới hạn rất ngắn?",
                ],
            ),
            (
                "Quản lý bộ nhớ",
                [
                    "Bộ nhớ ảo cho phép mỗi tiến trình có không gian địa chỉ riêng; đơn vị phân trang (page) được ánh xạ qua "
                    "bảng trang và TLB. Lỗi trang (page fault) đưa trang từ đĩa vào bộ nhớ khi truy cập.",
                    "Thay thế trang: FIFO đơn giản, LRU mô phỏng tốt tính cục bộ, đồng hồ (clock) là xấp xỉ thực dụng. "
                    "Bộ nhớ làm việc quá nhỏ gây rung (thrashing) — hệ thống dành phần lớn thời gian hoán đổi.",
                ],
                [
                    "Phân trang, phân đoạn và phân trang phân đoạn.",
                    "TLB: bộ nhớ đệm dịch địa chỉ, bỏ lỡ tốn kém.",
                    "Bộ nhớ làm việc = tập trang được dùng tích cực.",
                ],
                [
                    "Tính tỷ lệ lỗi trang cho chuỗi tham chiếu với thuật toán FIFO.",
                    "Vì sao LRU khó cài đặt chính xác trong phần cứng?",
                ],
            ),
        ],
    },
    "doc_net_textbook": {
        "title": "Giáo trình Mạng máy tính (bản mẫu)",
        "author": "ThS. Đặng Văn Kiên",
        "course": "crs_net",
        "chapters": [
            (
                "Tổng quan mạng máy tính",
                [
                    "Mạng phân tầng: mô hình OSI bảy tầng dùng để giảng dạy, TCP/IP bốn tầng dùng trong thực tế. "
                    "Mỗi tầng cung cấp dịch vụ cho tầng trên và dùng dịch vụ tầng dưới; đóng gói dữ liệu thêm phần đầu mỗi tầng.",
                    "Hiệu năng đo bằng thông lượng, độ trễ và jitter; độ trễ gồm thời gian truyền, lan truyền, xử lý "
                    "và xếp hàng — thành phần xếp hàng thay đổi theo tải.",
                ],
                [
                    "Chuyển mạch gói và chuyển mạch kênh.",
                    "Mạng cục bộ, đô thị, diện rộng.",
                    "Độ trễ lan truyền = khoảng cách / tốc độ tín hiệu.",
                ],
                [
                    "Vẽ sơ đồ đóng gói dữ liệu qua các tầng.",
                    "Vì sao thông lượng không tăng tuyến tính theo băng thông?",
                ],
            ),
            (
                "Tầng liên kết dữ liệu",
                [
                    "Tầng liên kết dữ liệu framing, đánh địa chỉ vật lý (MAC) và phát hiện lỗi bằng mã dư chu kỳ (CRC). "
                    "Truy cập môi trường dùng CSMA/CD trên Ethernet có dây (ngày nay toàn song công) và CSMA/CA trên Wi-Fi.",
                    "Switch học bảng MAC và chuyển khung theo cổng đích; VLAN chia miền phát sóng logic trên cùng hạ tầng vật lý.",
                ],
                [
                    "Ethernet: khung, phần đầu (preamble), độ dài tối thiểu.",
                    "Wi-Fi: biên độ tín hiệu, tốc thích ứng.",
                    "CRC phát hiện lỗi đa bit, không sửa được.",
                ],
                [
                    "Vì sao Wi-Fi dùng CSMA/CA thay vì CSMA/CD?",
                    "VLAN giúp gì khi mở rộng mạng văn phòng?",
                ],
            ),
            (
                "Tầng mạng và IP",
                [
                    "IP cung cấp dịch vụ gói không kết nối, nỗ lực tối đa. IPv4 32-bit, IPv6 128-bit; bảng định tuyến chọn "
                    "tuyến theo tiền tố dài nhất khớp. NAT cho phép nhiều máy nội bộ chia sẻ địa chỉ công cộng.",
                    "Định tuyến nội bộ dùng RIP, OSPF; giữa các hệ tự trị dùng BGP. ICMP báo lỗi và hỗ trợ traceroute, ping.",
                ],
                [
                    "Subnet mask và CIDR: 192.168.1.0/24.",
                    "TTL tránh vòng lặp gói tin.",
                    "DHCP cấp phát địa chỉ động.",
                ],
                [
                    "Quyết định tuyến dài nhất khớp hoạt động thế nào?",
                    "NAT phá vỡ nguyên lý đầu-cuối ở đâu?",
                ],
            ),
            (
                "Tầng vận chuyển TCP và UDP",
                [
                    "UDP tối giản: cổng + tổng kiểm; phù hợp phát trực tiếp, trò chơi. TCP đáng tin cậy: bắt tay ba bước, "
                    "số thứ tự, xác nhận, truyền lại khi mất, điều khiển lưu lượng và tắc nghẽn.",
                    "Điều khiển tắc nghẽn TCP: bắt đầu chậm, tránh tắc (AIMD), tái bắt đầu nhanh. Mở rộng cửa sổ và "
                    "SACK giúp tăng hiệu quả trên đường trễ cao hoặc mất gói.",
                ],
                [
                    "Bắt tay ba bước: SYN, SYN-ACK, ACK.",
                    "Đóng kết nối: FIN và trạng thái TIME_WAIT.",
                    "Truyền lại nhanh khi ba xác nhận trùng.",
                ],
                [
                    "Vì sao HTTP/3 chuyển sang QUIC dựa trên UDP?",
                    "Mô tả quá trình TCP điều chỉnh cửa sổ khi mất gói.",
                ],
            ),
            (
                "Tầng ứng dụng và bảo mật",
                [
                    "DNS phân giải tên phân cấp qua bộ đệm nhiều cấp. HTTP/2 đa hợp trên một kết nối; HTTP/3 dùng QUIC "
                    "giảm độ trễ bắt tay. Email dùng SMTP gửi, IMAP đọc; TLS mã hoá đường truyền với chứng chỉ X.509.",
                    "Bảo mật theo chiều sâu: lọc gói, tường lửa ứng dụng, xác thực hai nhân tố, cập nhật vá lỗi. "
                    "Nguyên lý ít đặc quyền và phòng thủ lớp lớp là cơ sở thiết kế an toàn.",
                ],
                [
                    "Bản ghi DNS: A, AAAA, CNAME, MX, TXT.",
                    "TLS: bắt tay, hoán đổi khóa, mã đối xứng phiên.",
                    "Băm mật khẩu: bcrypt/argon2 + muối.",
                ],
                [
                    "Quy trình xác thực chứng chỉ của trình duyệt?",
                    "Vì sao không lưu mật khẩu dạng băm SHA-256 trần?",
                ],
            ),
        ],
    },
    "doc_c_textbook": {
        "title": "Giáo trình Lập trình C (bản mẫu)",
        "author": "TS. Nguyễn Thị Hồng Nhung",
        "course": "crs_c",
        "chapters": [
            (
                "Cơ bản ngôn ngữ C",
                [
                    "C là ngôn ngữ biên dịch tĩnh, gần phần cứng. Chương trình bắt đầu ở hàm main; kiểu dữ liệu cơ bản gồm "
                    "int, char, float, double và các bổ ngữ short, long, unsigned.",
                    "Biên dịch qua các pha tiền xử lý, biên dịch, hợp ngữ và liên kết. Biến cục bộ nằm trên ngăn xếp, "
                    "biến toàn cục ở đoạn dữ liệu; #define và #include là chỉ thị tiền xử lý.",
                ],
                [
                    "printf/scanf: định dạng %d, %f, %s, %c.",
                    "Toán tử: số học, quan hệ, logic, gán.",
                    "Câu lệnh điều khiển: if/else, switch, vòng lặp.",
                ],
                [
                    "Sự khác nhau giữa khai báo và định nghĩa?",
                    "Vì sao %f dùng cho double trong printf nhưng %lf trong scanf?",
                ],
            ),
            (
                "Hàm và cấu trúc",
                [
                    "Hàm tách khối công việc tái sử dụng; nguyên mẫu khai báo trước cho phép gọi trước định nghĩa. "
                    "Tham số truyền bằng giá trị; muốn thay đổi biến bên ngoài phải truyền con trỏ.",
                    "struct nhóm dữ liệu liên quan; typedef đặt tên kiểu gọn. Truyền cấu trúc lớn nên truyền con trỏ "
                    "tránh sao chép. Kết hợp (union) chia sẻ bộ nhớ giữa các trường.",
                ],
                [
                    "Phạm vi và thời gian sống của biến.",
                    "struct + mảng: danh sách sinh viên.",
                    "Truyền struct theo con trỏ: void xuat(const SinhVien *sv).",
                ],
                [
                    "Hàm hoán đổi hai số viết thế nào để đúng?",
                    "Khi nào nên trả về struct, khi nào nên ghi vào tham số?",
                ],
            ),
            (
                "Con trỏ và mảng",
                [
                    "Con trỏ lưu địa chỉ; mảng trong biểu thức suy biến thành con trỏ phần tử đầu. *(a + i) tương đương "
                    "a[i]. Con trỏ hàm cho phép gọi lại (callback) và bảng nhánh.",
                    "Con trỏ không khởi tạo và con trỏ treo là nguồn lỗi nghiêm trọng: luôn khởi tạo NULL, sau free gán "
                    "lại NULL. const char * khác char * const về phần được bảo vệ.",
                ],
                [
                    "Số học con trỏ: p + i nhảy i * sizeof(*p) byte.",
                    "int (*fp)(int, int) — khai báo con trỏ hàm.",
                    "Mảng hai chiều a[i][j] với tham số hàm: int (*a)[N].",
                ],
                [
                    "So sánh mảng và con trỏ: khi nào giống, khi nào khác?",
                    "Cách tránh con trỏ treo sau khi giải phóng?",
                ],
            ),
            (
                "Chuỗi và tập tin",
                [
                    "Chuỗi C là mảng char kết thúc '\\0'; thư viện string.h cung cấp strlen, strcpy, strcat, strcmp. "
                    "Sao chép an toàn dùng strncpy hoặc snprintf giới hạn độ dài.",
                    "Tập tin nhị phân/văn bản mở bằng fopen với chế độ r, w, a, rb...; fgets đọc dòng, fprintf ghi định "
                    "dạng. Luôn kiểm tra giá trị trả về của fopen trước khi dùng.",
                ],
                [
                    "strcmp trả về 0 khi bằng — cẩn thận điều kiện !strcmp.",
                    "fclose giải phóng bộ đệm; kiểm tra fflush khi cần.",
                    "Chế độ 'w' xóa nội dung cũ, 'a' nối tiếp.",
                ],
                [
                    "Viết chương trình đếm dòng và từ của một tập tin.",
                    "Rủi ro của strcpy và cách thay thế an toàn?",
                ],
            ),
            (
                "Cấp phát bộ nhớ động",
                [
                    "malloc cấp phát trên vùng heap, trả NULL khi thiếu bộ nhớ — luôn kiểm tra. calloc khởi tạo số không; "
                    "realloc mở rộng hoặc di chuyển khối. Mọi khối cấp phát phải free đúng một lần.",
                    "Rò rỉ bộ nhớ xảy ra khi mất tham chiếu tới khối chưa giải phóng; dùng công cụ kiểm tra (valgrind, "
                    "ASan) để phát hiện. Chọn cấu trúc dữ liệu phù hợp giảm tần suất cấp phát.",
                ],
                [
                    "int *a = malloc(n * sizeof *a); kiểm tra a == NULL.",
                    "realloc(NULL, size) tương đương malloc.",
                    "free(x); x = NULL; chống double-free.",
                ],
                [
                    "Khi nào realloc trả về con trỏ khác bản gốc?",
                    "Mô tả hiện tượng rò rỉ trong vòng lặp dài.",
                ],
            ),
            (
                "Xây dựng dự án lớn",
                [
                    "Dự án lớn tách mã thành nhiều tệp .c/.h: tệp tiêu đề khai báo giao diện, tệp nguồn cài đặt. make hoặc CMake "
                    "quản lý biên dịch tăng dần theo quan hệ phụ thuộc.",
                    "Kiểm thử đơn vị (Unity, CMocka), gỡ lỗi với gdb, chỉ báo tĩnh (clang-tidy, -Wall -Wextra) giúp bắt "
                    "lỗi sớm. Chuẩn hóa kiểu đặt tên và định dạng mã giúp làm việc nhóm.",
                ],
                [
                    "Tệp tiêu đề: include guard hoặc #pragma once.",
                    "Biên dịch: gcc -Wall -Wextra -O2 -c *.o rồi link.",
                    "make: mục tiêu, phụ thuộc, quy tắc.",
                ],
                [
                    "Vòng lặp phụ thuộc tiêu đề xử lý thế nào?",
                    "Lợi ích của -Wall -Wextra khi mới học?",
                ],
            ),
        ],
    },
}


def setup_fonts() -> tuple[str, str]:
    """Đăng ký Arial (thường + đậm) — có đủ vùng chữ tiếng Việt."""
    regular = FONT_DIR / "arial.ttf"
    bold = FONT_DIR / "arialbd.ttf"
    fallback_regular = FONT_DIR / "calibri.ttf"
    fallback_bold = FONT_DIR / "calibrib.ttf"
    if regular.exists():
        pdfmetrics.registerFont(TTFont("VN-Sans", str(regular)))
    else:
        pdfmetrics.registerFont(TTFont("VN-Sans", str(fallback_regular)))
    if bold.exists():
        pdfmetrics.registerFont(TTFont("VN-Sans-Bold", str(bold)))
    else:
        pdfmetrics.registerFont(TTFont("VN-Sans-Bold", str(fallback_bold)))
    return "VN-Sans", "VN-Sans-Bold"


def build_styles() -> tuple[ParagraphStyle, ...]:
    base_font, bold_font = setup_fonts()
    title = ParagraphStyle("title", fontName=bold_font, fontSize=22, leading=30, spaceAfter=8)
    subtitle = ParagraphStyle(
        "subtitle", fontName=base_font, fontSize=13, leading=20, textColor="#334155"
    )
    h1 = ParagraphStyle(
        "h1", fontName=bold_font, fontSize=17, leading=24, spaceBefore=2, spaceAfter=8
    )
    h2 = ParagraphStyle(
        "h2", fontName=bold_font, fontSize=13, leading=19, spaceBefore=10, spaceAfter=4
    )
    body = ParagraphStyle(
        "body", fontName=base_font, fontSize=11, leading=17, alignment=4, spaceAfter=6
    )
    bullet = ParagraphStyle(
        "bullet", fontName=base_font, fontSize=10.5, leading=16, leftIndent=14, bulletIndent=4
    )
    note = ParagraphStyle("note", fontName=base_font, fontSize=9.5, leading=14, textColor="#475569")
    return title, subtitle, h1, h2, body, bullet, note


def pages_for(_doc_id: str, spec: dict) -> list[list]:
    """Trang 1 là bìa; mỗi chương 1 trang; trang cuối là ghi chú."""
    title, subtitle, h1, h2, body, bullet, note = build_styles()
    pages: list[list] = []
    cover = [
        Spacer(1, 5 * cm),
        Paragraph(spec["title"], title),
        Paragraph(f"Giảng viên: {spec['author']} — tài liệu mẫu phục vụ môi trường demo", subtitle),
        Spacer(1, 2 * cm),
        Paragraph(
            "Bản PDF này do scripts/generate_demo_pdfs.py sinh ra để cung cấp học liệu thật (có trang, chương, "
            "đoạn văn bản) cho hệ thống demo. Nội dung tóm tắt giáo trình chính khóa.",
            note,
        ),
    ]
    pages.append(cover)
    for idx, (ch_title, paragraphs, bullets, questions) in enumerate(spec["chapters"], start=1):
        flow = [Paragraph(f"Chương {idx}. {ch_title}", h1)]
        for p in paragraphs:
            flow.append(Paragraph(p, body))
        flow.append(Paragraph("Điểm cần nhớ", h2))
        for b in bullets:
            flow.append(Paragraph(b, bullet, bulletText="•"))
        flow.append(Paragraph("Câu hỏi tự kiểm tra", h2))
        for q in questions:
            flow.append(Paragraph(q, bullet, bulletText="?"))
        pages.append(flow)
    closing = [
        Spacer(1, 4 * cm),
        Paragraph("Ghi chú về tài liệu mẫu", h1),
        Paragraph(
            "Đây là học liệu mẫu rút gọn sinh tự động cho môi trường demo (DATA-1). Số trang thật của bản PDF "
            "nhỏ hơn số trang ghi trong mô tả học liệu; phụ đề, đoạn trích và khái niệm được ánh xạ theo trang "
            "của bản PDF này.",
            body,
        ),
        Paragraph(
            "Chạy lại: python scripts/generate_demo_pdfs.py (cần reportlab + font Arial).", note
        ),
    ]
    pages.append(closing)
    return pages


def draw_footer(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("VN-Sans", 9)
    canvas.setFillColor("#64748b")
    canvas.drawCentredString(A4[0] / 2, 1.1 * cm, f"Trang {doc.page}")
    canvas.setFont("VN-Sans", 8.5)
    canvas.drawString(2 * cm, 1.1 * cm, "Tài liệu mẫu — DATA-1")
    canvas.restoreState()


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    chapters_extra: list[dict] = []
    asset_map: list[dict] = []
    pages_map: list[dict] = []
    for doc_id, spec in TEXTBOOKS.items():
        slug = doc_id.replace("doc_", "").replace("_textbook", "")
        out = ASSETS / f"giao-trinh-{slug}-mau.pdf"
        doc = SimpleDocTemplate(
            str(out),
            pagesize=A4,
            leftMargin=2 * cm,
            rightMargin=2 * cm,
            topMargin=1.8 * cm,
            bottomMargin=1.8 * cm,
            title=spec["title"],
            author="Học liệu mẫu DATA-1",
        )
        story: list = []
        for page in pages_for(doc_id, spec):
            story.extend(page)
            story.append(PageBreak())
        doc.build(story, onFirstPage=draw_footer, onLaterPages=draw_footer)

        # Bản đồ tài sản + chương (trang bắt đầu = offset + index)
        asset_map.append(
            {
                "documentId": doc_id,
                "asset": f"assets/{out.name}",
                "pages": len(spec["chapters"]) + 2,
            }
        )
        # Text theo trang: phục vụ text_chunks trích đoạn theo trang trong seed_demo.
        pages_map.append(
            {
                "documentId": doc_id,
                "pages": [
                    {
                        "pageNumber": 1,
                        "text": f"{spec['title']} — Giảng viên: {spec['author']}. "
                        "Tài liệu mẫu phục vụ môi trường demo. Nội dung tóm tắt giáo trình chính khóa.",
                    },
                    *[
                        {
                            "pageNumber": CHAPTER_PAGE_OFFSET + i - 1,
                            "text": "Chương {i}. {t}\n{body}\nĐiểm cần nhớ:\n{bullets}\nCâu hỏi tự kiểm tra: {qs}".format(
                                i=i,
                                t=ch[0],
                                body=" ".join(ch[1]),
                                bullets=" ".join(
                                    b.replace("• ", "") if b.startswith("• ") else b for b in ch[2]
                                ),
                                qs=" ".join(ch[3]),
                            ),
                        }
                        for i, ch in enumerate(spec["chapters"], start=1)
                    ],
                    {
                        "pageNumber": len(spec["chapters"]) + 2,
                        "text": "Ghi chú về tài liệu mẫu. Đây là học liệu mẫu rút gọn sinh tự động cho môi trường "
                        "demo (DATA-1). Số trang thật của bản PDF nhỏ hơn số trang ghi trong mô tả học liệu; "
                        "phụ đề, đoạn trích và khái niệm được ánh xạ theo trang của bản PDF này.",
                    },
                ],
            }
        )
        for idx, (ch_title, _p, _b, _q) in enumerate(spec["chapters"], start=1):
            chapters_extra.append(
                {
                    "documentId": doc_id,
                    "title": f"Chương {idx}. {ch_title}",
                    "pageNumber": CHAPTER_PAGE_OFFSET + idx - 1,
                    "orderIndex": idx - 1,
                }
            )
        print(
            f"Đã sinh {out.name} ({out.stat().st_size // 1024} KB, {len(spec['chapters']) + 2} trang)"
        )

    (ROOT / "seed_data" / "document_assets.json").write_text(
        json.dumps(asset_map, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (ROOT / "seed_data" / "document_chapters_extra.json").write_text(
        json.dumps(chapters_extra, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (ROOT / "seed_data" / "document_pages.json").write_text(
        json.dumps(pages_map, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    total_pages = sum(len(p["pages"]) for p in pages_map)
    print(
        f"Tổng: {len(TEXTBOOKS)} PDF, {total_pages} trang — document_assets.json + "
        "document_chapters_extra.json + document_pages.json đã ghi."
    )


if __name__ == "__main__":
    main()
