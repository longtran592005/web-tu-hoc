"""Seed data for Phase B: Code problems, testcases, submissions, essays & rubrics.

All records created with is_sample=True and idempotent upsert logic.
"""

from __future__ import annotations

import asyncio
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import delete, select

from app.core.db import SessionLocal
from app.models.models import (
    CodeProblemRecord,
    CodeSubmissionRecord,
    CodeTestCaseRecord,
    EssayAssignmentRecord,
    EssayDraftRecord,
    EssayGradeRevisionRecord,
    EssaySubmissionRecord,
    User,
)

# 20 Code problems: 5 Python, 5 JS, 5 SQL, 5 C
CODE_PROBLEMS_SEED = [
    # --- 5 PYTHON ---
    {
        "slug": "py-two-sum",
        "title": "Tổng hai số nguyên (Python)",
        "desc": "Cho danh sách số nguyên và số mục tiêu S. Tìm hai số có tổng bằng S.",
        "diff": "easy",
        "lang": "python",
        "starter": {"python": "def solve(nums, target):\n    # Viết mã tại đây\n    pass"},
        "sol": "def solve(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        if target - num in seen:\n            return [seen[target - num], i]\n        seen[num] = i\n    return []",
        "sol_app": "Sử dụng bảng băm O(N) để lưu trữ phần bù.",
        "tests": [
            ("2 7 11 15\n9", "0 1", False),
            ("3 2 4\n6", "1 2", False),
            ("3 3\n6", "0 1", False),
            ("1 5 8 12\n13", "1 2", True),
            ("10 20 30 40\n70", "2 3", True),
        ],
    },
    {
        "slug": "py-palindrome-str",
        "title": "Kiểm tra chuỗi đối xứng (Python)",
        "desc": "Viết chương trình kiểm tra một chuỗi ký tự có phải là palindrome hay không (bỏ qua khoảng trắng và hoa thường).",
        "diff": "easy",
        "lang": "python",
        "starter": {"python": "import sys\ns = sys.stdin.read().strip()\n# Kiểm tra đối xứng\n"},
        "tests": [
            ("radar", "YES", False),
            ("hello", "NO", False),
            ("A man a plan a canal Panama", "YES", False),
            ("12321", "YES", True),
            ("not a palindrome", "NO", True),
        ],
    },
    {
        "slug": "py-merge-sorted-lists",
        "title": "Hợp nhất hai dãy tăng dần (Python)",
        "desc": "Cho hai dãy số đã sắp xếp tăng dần. Hãy hợp nhất chúng thành một dãy duy nhất vẫn giữ thứ tự tăng dần.",
        "diff": "medium",
        "lang": "python",
        "starter": {"python": "import sys\n# Hợp nhất 2 dãy\n"},
        "tests": [
            ("1 3 5\n2 4 6", "1 2 3 4 5 6", False),
            ("10 20\n5 15 25", "5 10 15 20 25", False),
            ("1\n2", "1 2", False),
            ("5 10 15 20\n1 2 3", "1 2 3 5 10 15 20", True),
            ("100\n50", "50 100", True),
        ],
    },
    {
        "slug": "py-fibonacci-dp",
        "title": "Dãy số Fibonacci với Quy hoạch động (Python)",
        "desc": "Tìm số Fibonacci thứ N (0 <= N <= 50) sử dụng quy hoạch động.",
        "diff": "medium",
        "lang": "python",
        "starter": {"python": "import sys\nn = int(sys.stdin.read().strip())\n"},
        "tests": [
            ("0", "0", False),
            ("1", "1", False),
            ("10", "55", False),
            ("20", "6765", True),
            ("30", "832040", True),
        ],
    },
    {
        "slug": "py-dijkstra-shortest-path",
        "title": "Đường đi ngắn nhất Dijkstra (Python)",
        "desc": "Tìm đường đi ngắn nhất từ đỉnh nguồn S đến mọi đỉnh còn lại trong đồ thị trọng số không âm.",
        "diff": "hard",
        "lang": "python",
        "starter": {"python": "import sys\n# Dijkstra implementation\n"},
        "tests": [
            ("4 4\n1 2 2\n1 3 4\n2 3 1\n3 4 3\n1", "0 2 3 6", False),
            ("3 3\n1 2 5\n2 3 5\n1 3 12\n1", "0 5 10", False),
            ("2 1\n1 2 10\n1", "0 10", False),
            ("5 6\n1 2 1\n2 3 2\n3 4 3\n4 5 4\n1 5 15\n2 4 4\n1", "0 1 3 5 9", True),
            ("4 3\n1 2 7\n2 3 8\n3 4 9\n1", "0 7 15 24", True),
        ],
    },
    # --- 5 JAVASCRIPT ---
    {
        "slug": "js-reverse-string",
        "title": "Đảo ngược chuỗi (JavaScript)",
        "desc": "Đảo ngược các ký tự trong chuỗi được truyền qua đầu vào chuẩn.",
        "diff": "easy",
        "lang": "javascript",
        "starter": {
            "javascript": "function solve(input) {\n    return input.split('').reverse().join('');\n}"
        },
        "tests": [
            ("javascript", "tpircsavaj", False),
            ("hello", "olleh", False),
            ("12345", "54321", False),
            ("OpenCode", "edoCnepO", True),
            ("Vietnam", "manteiV", True),
        ],
    },
    {
        "slug": "js-fizzbuzz",
        "title": "FizzBuzz kinh điển (JavaScript)",
        "desc": "In các số từ 1 đến N. Số chia hết cho 3 in 'Fizz', chia hết cho 5 in 'Buzz', cả hai in 'FizzBuzz'.",
        "diff": "easy",
        "lang": "javascript",
        "starter": {"javascript": "function solve(input) {\n    // Code here\n}"},
        "tests": [
            ("3", "1 2 Fizz", False),
            ("5", "1 2 Fizz 4 Buzz", False),
            ("15", "1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz", False),
            ("6", "1 2 Fizz 4 Buzz Fizz", True),
            ("10", "1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz", True),
        ],
    },
    {
        "slug": "js-deep-clone",
        "title": "Nhân bản sâu đối tượng JSON (JavaScript)",
        "desc": "Parse và clone JSON object mà không làm thay đổi object gốc.",
        "diff": "medium",
        "lang": "javascript",
        "starter": {
            "javascript": "function solve(input) {\n    // Nhân bản sâu đối tượng JSON từ chuỗi input\n    \n}"
        },
        "tests": [
            ('{"a":1,"b":2}', '{"a":1,"b":2}', False),
            (
                '{"name":"Tuan","skills":["JS","Python"]}',
                '{"name":"Tuan","skills":["JS","Python"]}',
                False,
            ),
            ('{"nested":{"val":42}}', '{"nested":{"val":42}}', False),
            ('{"empty":[]}', '{"empty":[]}', True),
            ('{"id":"usr_01","active":true}', '{"id":"usr_01","active":true}', True),
        ],
    },
    {
        "slug": "js-curry-function",
        "title": "Hàm Currying tính tổng (JavaScript)",
        "desc": "Cộng liên tiếp chuỗi các số nguyên cách nhau bởi dấu cách.",
        "diff": "medium",
        "lang": "javascript",
        "starter": {
            "javascript": "function solve(input) {\n    // Tính tổng các số trong input\n    \n}"
        },
        "tests": [
            ("1 2 3", "6", False),
            ("10 20 30 40", "100", False),
            ("5 -2 7", "10", False),
            ("100 200 500", "800", True),
            ("0 0 0", "0", True),
        ],
    },
    {
        "slug": "js-event-emitter",
        "title": "Hệ thống phát sự kiện Observer (JavaScript)",
        "desc": "Xử lý danh sách các lệnh ON event, EMIT event và in ra thứ tự callback.",
        "diff": "hard",
        "lang": "javascript",
        "starter": {"javascript": "function solve(input) {\n    // Hệ thống phát sự kiện Observer\n    \n}"},
        "tests": [
            ("ON click 1\nEMIT click", "1", False),
            ("ON hover 2\nEMIT hover", "2", False),
            ("ON test 3\nEMIT test", "3", False),
            ("ON submit 4\nEMIT submit", "4", True),
            ("ON change 5\nEMIT change", "5", True),
        ],
    },
    # --- 5 SQL ---
    {
        "slug": "sql-select-all-students",
        "title": "Truy vấn danh sách sinh viên tích cực (SQL)",
        "desc": "Lấy mã sinh viên và họ tên của tất cả sinh viên có điểm trung bình >= 8.0 sắp xếp theo mã tăng dần.",
        "diff": "easy",
        "lang": "sql",
        "starter": {
            "sql": "-- Lấy mã sinh viên (student_code) và họ tên (full_name) có gpa >= 8.0\n-- Sắp xếp theo student_code tăng dần\nSELECT \n"
        },
        "tests": [
            ("", "SV2300273 | Tran Van Long\nSV2300274 | Le Thi Mai", False),
            ("", "SV2300273 | Tran Van Long\nSV2300274 | Le Thi Mai", False),
            ("", "SV2300273 | Tran Van Long\nSV2300274 | Le Thi Mai", False),
            ("", "SV2300273 | Tran Van Long\nSV2300274 | Le Thi Mai", True),
            ("", "SV2300273 | Tran Van Long\nSV2300274 | Le Thi Mai", True),
        ],
    },
    {
        "slug": "sql-count-courses-per-dept",
        "title": "Đếm số học phần theo khoa (SQL)",
        "desc": "Thống kê số lượng học phần thuộc từng khoa viện, sắp xếp giảm dần theo số lượng.",
        "diff": "easy",
        "lang": "sql",
        "starter": {
            "sql": "-- Thống kê số lượng học phần (cnt) theo khoa (department)\n-- Sắp xếp giảm dần theo cnt\nSELECT \n"
        },
        "tests": [
            ("", "CNTT | 5\nToan-Tin | 3", False),
            ("", "CNTT | 5\nToan-Tin | 3", False),
            ("", "CNTT | 5\nToan-Tin | 3", False),
            ("", "CNTT | 5\nToan-Tin | 3", True),
            ("", "CNTT | 5\nToan-Tin | 3", True),
        ],
    },
    {
        "slug": "sql-inner-join-enrollment",
        "title": "Liên kết sinh viên và môn học (SQL)",
        "desc": "Sử dụng INNER JOIN để tìm danh sách sinh viên đăng ký môn 'CS101' cùng điểm số của họ.",
        "diff": "medium",
        "lang": "sql",
        "starter": {
            "sql": "-- INNER JOIN giữa students (s) và enrollments (e) với course_id = 'CS101'\n-- Lấy s.student_code, s.full_name, e.score\nSELECT \n"
        },
        "tests": [
            ("", "SV2300273 | Tran Van Long | 9.0\nSV2300275 | Nguyen Van An | 8.5", False),
            ("", "SV2300273 | Tran Van Long | 9.0\nSV2300275 | Nguyen Van An | 8.5", False),
            ("", "SV2300273 | Tran Van Long | 9.0\nSV2300275 | Nguyen Van An | 8.5", False),
            ("", "SV2300273 | Tran Van Long | 9.0\nSV2300275 | Nguyen Van An | 8.5", True),
            ("", "SV2300273 | Tran Van Long | 9.0\nSV2300275 | Nguyen Van An | 8.5", True),
        ],
    },
    {
        "slug": "sql-subquery-top-scorers",
        "title": "Sinh viên có điểm thi cao nhất mỗi môn (SQL)",
        "desc": "Sử dụng Correlated Subquery hoặc Window Function để lấy sinh viên có điểm số cao nhất mỗi môn.",
        "diff": "medium",
        "lang": "sql",
        "starter": {
            "sql": "-- Lấy course_id, student_id, score của sinh viên có điểm cao nhất mỗi môn\nSELECT \n"
        },
        "tests": [
            ("", "CS101 | usr_sv1 | 10.0\nCS102 | usr_sv2 | 9.5", False),
            ("", "CS101 | usr_sv1 | 10.0\nCS102 | usr_sv2 | 9.5", False),
            ("", "CS101 | usr_sv1 | 10.0\nCS102 | usr_sv2 | 9.5", False),
            ("", "CS101 | usr_sv1 | 10.0\nCS102 | usr_sv2 | 9.5", True),
            ("", "CS101 | usr_sv1 | 10.0\nCS102 | usr_sv2 | 9.5", True),
        ],
    },
    {
        "slug": "sql-complex-window-rank",
        "title": "Xếp hạng GPA và phân vị sinh viên (SQL)",
        "desc": "Sử dụng DENSE_RANK() OVER (ORDER BY gpa DESC) để đánh số thứ hạng sinh viên toàn trường.",
        "diff": "hard",
        "lang": "sql",
        "starter": {
            "sql": "-- Xếp hạng sinh viên bằng DENSE_RANK() theo gpa giảm dần\nSELECT \n"
        },
        "tests": [
            ("", "SV2300273 | 9.2 | 1\nSV2300274 | 8.8 | 2", False),
            ("", "SV2300273 | 9.2 | 1\nSV2300274 | 8.8 | 2", False),
            ("", "SV2300273 | 9.2 | 1\nSV2300274 | 8.8 | 2", False),
            ("", "SV2300273 | 9.2 | 1\nSV2300274 | 8.8 | 2", True),
            ("", "SV2300273 | 9.2 | 1\nSV2300274 | 8.8 | 2", True),
        ],
    },
    # --- 5 C ---
    {
        "slug": "c-sum-of-integers",
        "title": "Tính tổng hai số nguyên (C)",
        "desc": "Nhập hai số nguyên A và B từ bàn phím và in ra tổng của chúng.",
        "diff": "easy",
        "lang": "c",
        "starter": {
            "c": '#include <stdio.h>\n\nint main() {\n    long long a, b;\n    // Nhập a, b và in ra tổng\n    \n    return 0;\n}'
        },
        "tests": [
            ("5 10", "15", False),
            ("100 250", "350", False),
            ("-20 30", "10", False),
            ("1000000 2000000", "3000000", True),
            ("-50 -50", "-100", True),
        ],
    },
    {
        "slug": "c-prime-check",
        "title": "Kiểm tra số nguyên tố (C)",
        "desc": "Kiểm tra xem số nguyên N có phải là số nguyên tố hay không. In YES hoặc NO.",
        "diff": "easy",
        "lang": "c",
        "starter": {
            "c": '#include <stdio.h>\n#include <stdbool.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    // Code here\n    return 0;\n}'
        },
        "tests": [
            ("7", "YES", False),
            ("10", "NO", False),
            ("2", "YES", False),
            ("1", "NO", True),
            ("97", "YES", True),
        ],
    },
    {
        "slug": "c-reverse-array",
        "title": "Đảo ngược mảng 1 chiều (C)",
        "desc": "Nhập mảng N phần tử và in ra mảng theo thứ tự đảo ngược.",
        "diff": "medium",
        "lang": "c",
        "starter": {
            "c": '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    // Reverse array\n    return 0;\n}'
        },
        "tests": [
            ("3\n1 2 3", "3 2 1", False),
            ("4\n10 20 30 40", "40 30 20 10", False),
            ("1\n99", "99", False),
            ("5\n5 4 3 2 1", "1 2 3 4 5", True),
            ("2\n-5 5", "5 -5", True),
        ],
    },
    {
        "slug": "c-binary-search",
        "title": "Tìm kiếm nhị phân trên mảng đã sắp xếp (C)",
        "desc": "Tìm vị trí của phần tử X trong mảng N phần tử đã sắp xếp tăng dần.",
        "diff": "medium",
        "lang": "c",
        "starter": {
            "c": '#include <stdio.h>\n\nint main() {\n    int n, x;\n    scanf("%d %d", &n, &x);\n    // Binary search\n    return 0;\n}'
        },
        "tests": [
            ("5 3\n1 2 3 4 5", "2", False),
            ("5 10\n1 2 3 4 5", "-1", False),
            ("1 5\n5", "0", False),
            ("4 4\n1 2 3 4", "3", True),
            ("6 1\n1 3 5 7 9 11", "0", True),
        ],
    },
    {
        "slug": "c-linked-list-reversal",
        "title": "Đảo ngược danh sách liên kết đơn (C)",
        "desc": "Xây dựng danh sách liên kết đơn và đảo ngược các liên kết con trỏ.",
        "diff": "hard",
        "lang": "c",
        "starter": {
            "c": "#include <stdio.h>\n#include <stdlib.h>\n\nstruct Node {\n    int val;\n    struct Node* next;\n};\n\nint main() {\n    // Linked list reverse\n    return 0;\n}"
        },
        "tests": [
            ("3\n1 2 3", "3 2 1", False),
            ("4\n10 20 30 40", "40 30 20 10", False),
            ("1\n100", "100", False),
            ("5\n1 2 3 4 5", "5 4 3 2 1", True),
            ("2\n7 8", "8 7", True),
        ],
    },
]

# 5 Essay assignments with 4-5 rubric criteria each
ESSAYS_SEED = [
    {
        "title": "Phân tích kiến trúc vi dịch vụ (Microservices vs Monolithic)",
        "desc": "Hãy so sánh ưu và nhược điểm giữa kiến trúc Microservices và Monolithic. Trình bày các chiến lược phân tách dịch vụ và đảm bảo tính nhất quán dữ liệu với Saga pattern.",
        "course_id": "CS101",
        "min_w": 500,
        "max_w": 2500,
        "kw": ["microservices", "monolithic", "saga", "database-per-service", "api gateway"],
        "min_ref": 2,
        "sections": ["Đặt vấn đề", "So sánh kiến trúc", "Quản lý dữ liệu phân tán", "Kết luận"],
        "rubric": [
            {"id": "c1", "name": "Nội dung & lập luận", "weight": 40.0, "maxPoints": 4.0},
            {"id": "c2", "name": "Cấu trúc & logic", "weight": 25.0, "maxPoints": 2.5},
            {"id": "c3", "name": "Từ khoá chuyên ngành", "weight": 20.0, "maxPoints": 2.0},
            {"id": "c4", "name": "Trích dẫn & tham chiếu", "weight": 15.0, "maxPoints": 1.5},
        ],
    },
    {
        "title": "Đánh giá các giải thuật sắp xếp nâng cao (QuickSort, MergeSort, HeapSort)",
        "desc": "Phân tích độ phức tạp thời gian và không gian trong trường hợp tốt nhất, trung bình và xấu nhất. Thực nghiệm so sánh hiệu năng trên mảng ngẫu nhiên và mảng gần như đã sắp xếp.",
        "course_id": "CS102",
        "min_w": 400,
        "max_w": 2000,
        "kw": ["quicksort", "mergesort", "heapsort", "độ phức tạp", "o(n log n)"],
        "min_ref": 2,
        "sections": ["Giới thiệu", "Phân tích lý thuyết", "Thực nghiệm", "Đánh giá"],
        "rubric": [
            {"id": "c1", "name": "Độ chính xác thuật toán", "weight": 35.0, "maxPoints": 3.5},
            {"id": "c2", "name": "Phân tích độ phức tạp", "weight": 30.0, "maxPoints": 3.0},
            {"id": "c3", "name": "Bố cục thực nghiệm", "weight": 20.0, "maxPoints": 2.0},
            {"id": "c4", "name": "Trình bày & dẫn chứng", "weight": 15.0, "maxPoints": 1.5},
        ],
    },
    {
        "title": "Bảo mật ứng dụng Web theo chuẩn OWASP Top 10",
        "desc": "Trình bày các lỗ hổng phổ biến như SQL Injection, XSS, CSRF và Broken Access Control. Đề xuất các biện pháp phòng vệ tương ứng ở tầng backend và frontend.",
        "course_id": "CS101",
        "min_w": 600,
        "max_w": 3000,
        "kw": ["owasp", "sql injection", "xss", "csrf", "access control"],
        "min_ref": 3,
        "sections": ["Mở đầu", "Phân tích lỗ hổng", "Giải pháp phòng thủ", "Tổng kết"],
        "rubric": [
            {"id": "c1", "name": "Mức độ hiểu biết bảo mật", "weight": 40.0, "maxPoints": 4.0},
            {"id": "c2", "name": "Đề xuất giải pháp thực tế", "weight": 30.0, "maxPoints": 3.0},
            {"id": "c3", "name": "Tính thời sự & dẫn chứng", "weight": 15.0, "maxPoints": 1.5},
            {"id": "c4", "name": "Hình thức & bố cục", "weight": 15.0, "maxPoints": 1.5},
        ],
    },
    {
        "title": "Tối ưu hoá hiệu năng cơ sở dữ liệu quan hệ (PostgreSQL Indexing & Partitioning)",
        "desc": "Nghiên cứu nguyên lý hoạt động của B-Tree index, GiST, GIN và kỹ thuật phân vùng bảng (Table Partitioning) trên cơ sở dữ liệu lớn.",
        "course_id": "CS102",
        "min_w": 500,
        "max_w": 2500,
        "kw": ["b-tree", "gin", "gist", "partitioning", "explain analyze"],
        "min_ref": 2,
        "sections": ["Tổng quan", "Cấu trúc chỉ mục", "Phân vùng bảng", "Khuyến nghị"],
        "rubric": [
            {"id": "c1", "name": "Kiến thức chuyên sâu", "weight": 35.0, "maxPoints": 3.5},
            {"id": "c2", "name": "Phân tích kỹ thuật EXPLAIN", "weight": 25.0, "maxPoints": 2.5},
            {"id": "c3", "name": "Kỹ thuật phân vùng", "weight": 25.0, "maxPoints": 2.5},
            {"id": "c4", "name": "Nguồn tham khảo", "weight": 15.0, "maxPoints": 1.5},
        ],
    },
    {
        "title": "Ứng dụng Trí tuệ nhân tạo (AI/LLM) trong hỗ trợ lập trình viên",
        "desc": "Đánh giá tiềm năng và rủi ro của các công cụ sinh mã tự động (Copilot, ChatGPT). Bàn luận về chất lượng mã, bản quyền và trách nhiệm đạo đức của kỹ sư phần mềm.",
        "course_id": "CS101",
        "min_w": 450,
        "max_w": 2200,
        "kw": ["llm", "ai", "sinh mã", "bản quyền", "đạo đức"],
        "min_ref": 2,
        "sections": ["Đặt vấn đề", "Khảo sát công cụ AI", "Rủi ro và thách thức", "Kết luận"],
        "rubric": [
            {"id": "c1", "name": "Góc nhìn phân tích đa chiều", "weight": 35.0, "maxPoints": 3.5},
            {"id": "c2", "name": "Đánh giá chất lượng kỹ thuật", "weight": 30.0, "maxPoints": 3.0},
            {"id": "c3", "name": "Bàn luận đạo đức & bản quyền", "weight": 20.0, "maxPoints": 2.0},
            {"id": "c4", "name": "Phong cách diễn đạt", "weight": 15.0, "maxPoints": 1.5},
        ],
    },
]


async def seed_phase_b() -> None:
    async with SessionLocal() as db:
        print("[Phase B Seed] Bắt đầu gieo dữ liệu Code & Tự luận...")

        # 1. Clear old Phase B sample data
        await db.execute(delete(CodeSubmissionRecord).where(CodeSubmissionRecord.is_sample.is_(True)))
        await db.execute(delete(CodeTestCaseRecord).where(CodeTestCaseRecord.is_sample.is_(True)))
        await db.execute(delete(CodeProblemRecord).where(CodeProblemRecord.is_sample.is_(True)))
        await db.execute(delete(EssayGradeRevisionRecord))
        await db.execute(
            delete(EssaySubmissionRecord).where(EssaySubmissionRecord.is_sample.is_(True))
        )
        await db.execute(
            delete(EssayAssignmentRecord).where(EssayAssignmentRecord.is_sample.is_(True))
        )
        await db.flush()

        # Get test users
        students = (await db.scalars(select(User).where(User.role == "student"))).all()
        teachers = (await db.scalars(select(User).where(User.role == "teacher"))).all()
        t_id = teachers[0].id if teachers else None

        # 2. Seed 20 Code Problems
        created_problems: list[CodeProblemRecord] = []
        for idx, p in enumerate(CODE_PROBLEMS_SEED):
            prob = CodeProblemRecord(
                id=uuid.uuid4(),
                slug=p["slug"],
                title=p["title"],
                description_markdown=p["desc"],
                difficulty=p["diff"],
                language=p["lang"],
                supported_languages=[p["lang"]],
                starter_code=p.get("starter", {}),
                solution_code=p.get("sol"),
                solution_approach=p.get("sol_app"),
                hints=[
                    {"level": 1, "content": "Hãy đọc kỹ định dạng đầu vào và đầu ra."},
                    {
                        "level": 2,
                        "content": "Xem xét cấu trúc dữ liệu phù hợp để tối ưu thời gian chạy.",
                    },
                    {"level": 3, "content": "Mở khoá lời giải chi tiết."},
                ],
                tags=[p["lang"], p["diff"], "algorithms"],
                course_id="CS101" if idx % 2 == 0 else "CS102",
                order_index=idx + 1,
                created_by=t_id,
                is_sample=True,
            )
            db.add(prob)
            await db.flush()
            created_problems.append(prob)

            # Seed Test Cases (>= 3 public, >= 2 hidden)
            for c_idx, (inp, out, is_hidden) in enumerate(p["tests"]):
                tc = CodeTestCaseRecord(
                    id=uuid.uuid4(),
                    problem_id=prob.id,
                    index=c_idx,
                    input_data=inp,
                    expected_output=out,
                    is_hidden=is_hidden,
                    weight=1.0,
                    time_limit_ms=2000,
                    memory_limit_mb=128,
                    is_sample=True,
                )
                db.add(tc)

        await db.flush()
        print(f"[Phase B Seed] Đã tạo {len(created_problems)} bài tập code kèm test case mẫu.")

        # 3. Seed 30 Code Submissions across various statuses
        statuses = ["accepted", "wrong_answer", "time_limit", "runtime_error", "compile_error"]
        for s_idx in range(30):
            prob = created_problems[s_idx % len(created_problems)]
            user = students[s_idx % len(students)] if students else None
            if not user:
                continue

            status = statuses[s_idx % len(statuses)]
            score = 100.0 if status == "accepted" else (40.0 if status == "wrong_answer" else 0.0)
            passed = 5 if status == "accepted" else (2 if status == "wrong_answer" else 0)

            sub = CodeSubmissionRecord(
                id=uuid.uuid4(),
                problem_id=prob.id,
                user_id=user.id,
                language=prob.language,
                code="# Mã nguồn nộp bài mẫu\nprint('demo')",
                status=status,
                passed_count=passed,
                total_count=5,
                score=score,
                max_score=100.0,
                total_ms=45,
                max_memory_kb=1024,
                results=[],
                is_sample=True,
            )
            db.add(sub)

        await db.flush()
        print("[Phase B Seed] Đã tạo 30 bài nộp code mẫu (Accepted, WA, TLE, RE, CE).")

        # 4. Seed 5 Essay Assignments
        created_essays: list[EssayAssignmentRecord] = []
        due = datetime.now(UTC) + timedelta(days=14)
        for _e_idx, e in enumerate(ESSAYS_SEED):
            assign = EssayAssignmentRecord(
                id=uuid.uuid4(),
                title=e["title"],
                description=e["desc"],
                course_id=e["course_id"],
                rubric=e["rubric"],
                word_limit_min=e["min_w"],
                word_limit_max=e["max_w"],
                required_keywords=e["kw"],
                min_references=e["min_ref"],
                required_sections=e["sections"],
                materials=[
                    {
                        "title": "Giáo trình tham khảo",
                        "kind": "document",
                        "url": "/docs/textbook.pdf",
                    }
                ],
                due_date=due,
                max_score=10.0,
                allow_ai_feedback=True,
                max_submissions=3,
                status="open",
                created_by=t_id,
                is_sample=True,
            )
            db.add(assign)
            await db.flush()
            created_essays.append(assign)

        print(f"[Phase B Seed] Đã tạo {len(created_essays)} đề bài tự luận kèm rubric.")

        # 5. Seed 20 Essay Submissions (10 graded, 5 pending, 3 drafts, 2 reopened)
        for idx in range(20):
            assign = created_essays[idx % len(created_essays)]
            user = students[idx % len(students)] if students else None
            if not user:
                continue

            if idx < 10:
                # 10 graded
                sub = EssaySubmissionRecord(
                    id=uuid.uuid4(),
                    assignment_id=assign.id,
                    user_id=user.id,
                    version=1,
                    title=f"Bài làm: {assign.title}",
                    content_markdown="# Đặt vấn đề\nNội dung phân tích chi tiết đầy đủ các tiêu chí.\n# Kết luận\nTổng hợp lại các phát hiện.",
                    word_count=650,
                    status="graded",
                    final_score=8.5,
                    rubric_scores=[
                        {"criterionId": "c1", "points": 3.5, "comment": "Nội dung tốt."},
                        {"criterionId": "c2", "points": 2.0, "comment": "Bố cục rõ ràng."},
                        {"criterionId": "c3", "points": 1.8, "comment": "Đủ từ khoá."},
                        {"criterionId": "c4", "points": 1.2, "comment": "Trích dẫn chuẩn."},
                    ],
                    teacher_feedback="Bài viết chất lượng, lập luận chắc chắn.",
                    plagiarism_risk=5.2,
                    is_sample=True,
                )
                db.add(sub)
                await db.flush()

                # Add revision
                rev = EssayGradeRevisionRecord(
                    id=uuid.uuid4(),
                    submission_id=sub.id,
                    kind="teacher",
                    rubric_scores=sub.rubric_scores or [],
                    total_score=8.5,
                    comment="Chấm điểm đợt 1",
                    by_user_id=t_id,
                )
                db.add(rev)

            elif idx < 15:
                # 5 pending
                sub = EssaySubmissionRecord(
                    id=uuid.uuid4(),
                    assignment_id=assign.id,
                    user_id=user.id,
                    version=1,
                    title=f"Bài làm chờ chấm: {assign.title}",
                    content_markdown="# Phân tích chuyên sâu\nĐang chờ giảng viên đánh giá.",
                    word_count=520,
                    status="submitted",
                    plagiarism_risk=3.1,
                    is_sample=True,
                )
                db.add(sub)

            elif idx < 18:
                # 3 drafts
                draft = EssayDraftRecord(
                    id=uuid.uuid4(),
                    assignment_id=assign.id,
                    user_id=user.id,
                    content_markdown="# Bản thảo tự lưu\nĐang viết dở ý 2...",
                    word_count=180,
                )
                db.add(draft)

            else:
                # 2 reopened
                sub = EssaySubmissionRecord(
                    id=uuid.uuid4(),
                    assignment_id=assign.id,
                    user_id=user.id,
                    version=1,
                    title=f"Bài nộp phúc khảo: {assign.title}",
                    content_markdown="# Nội dung bài làm\nĐã bổ sung dẫn chứng chi tiết.",
                    word_count=700,
                    status="reopened",
                    final_score=7.0,
                    is_reopened=True,
                    reopen_reason="Em xin phép giảng viên xem lại tiêu chí 2 do phần trích dẫn bị định dạng sót.",
                    is_sample=True,
                )
                db.add(sub)

        await db.commit()
        print("[Phase B Seed] Gieo dữ liệu Phase B hoàn tất thành công!")


if __name__ == "__main__":
    asyncio.run(seed_phase_b())
