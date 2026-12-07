"""Generate Batch 1 (50 problems: 30 IO/Arithmetic + 20 Branching) in YAML format.

CUR-10 Quality:
- Friendly context for kids/beginners (animals, school, candy, family, shopping, toys).
- Detailed problem descriptions (>= 3 sentences), input/output format, constraints.
- >= 3 sample test cases with clear explanations.
- >= 8 hidden test cases (min, max, edge, random) generated deterministically.
- Dual reference solutions (reference_a and reference_b) for 100% output matching.
- Hints, tags, difficulty, module_code/week suggestions.
"""

from __future__ import annotations

import os
from pathlib import Path
import yaml

SEED_DIR = Path(__file__).resolve().parents[1] / "seed_data" / "code_problems"
IO_DIR = SEED_DIR / "01_io_arithmetic"
BRANCH_DIR = SEED_DIR / "02_branching"

IO_DIR.mkdir(parents=True, exist_ok=True)
BRANCH_DIR.mkdir(parents=True, exist_ok=True)

# Define 30 IO/Arithmetic problems
IO_PROBLEMS = [
    # 1. Hello World
    {
        "slug": "kid-io-01-hello-friend",
        "title": "Lời chào người bạn mới",
        "difficulty": "easy",
        "topic_tags": ["nhập-xuất", "chuỗi", "nhập-môn"],
        "module_code": "FND-09",
        "week_number": 1,
        "description": "Hôm nay là ngày đầu tiên bé Nam đến trường tiểu học mới. Nam muốn làm quen với các bạn cùng bàn bằng một lời chào thật thân thiện. Cho biết tên của người bạn, em hãy giúp Nam in ra câu chào gửi đến bạn ấy.",
        "input_format": "Một dòng duy nhất chứa một từ là tên của bạn (chỉ gồm các chữ cái viết hoa và thường).",
        "output_format": "In ra câu chào có định dạng: `Xin chao, <Ten>!`",
        "constraints": "- Độ dài tên từ 1 đến 20 ký tự.\n- Tên không chứa dấu cách.",
        "hints": ["Sử dụng lệnh input() để đọc tên bạn, sau đó dùng print(f'Xin chao, {name}!')"],
        "starter_code": {
            "python": "name = input().strip()\n# In lời chào\n",
            "c": "#include <stdio.h>\nint main() {\n    char name[50];\n    if (scanf(\"%s\", name) == 1) {\n        printf(\"Xin chao, %s!\\n\", name);\n    }\n    return 0;\n}"
        },
        "reference_a": "name = input().strip()\nprint(f'Xin chao, {name}!')",
        "reference_b": "s = input().strip()\nprint('Xin chao, ' + s + '!')",
        "test_cases": [
            {"input": "An\n", "is_sample": True, "explanation": "Tên bạn là An, câu chào là 'Xin chao, An!'"},
            {"input": "Binh\n", "is_sample": True, "explanation": "Tên bạn là Binh, câu chào là 'Xin chao, Binh!'"},
            {"input": "Chi\n", "is_sample": True, "explanation": "Tên bạn là Chi, câu chào là 'Xin chao, Chi!'"},
            {"input": "A\n", "is_hidden": True},
            {"input": "Nguyen\n", "is_hidden": True},
            {"input": "Mai\n", "is_hidden": True},
            {"input": "Long\n", "is_hidden": True},
            {"input": "Phuong\n", "is_hidden": True},
            {"input": "Dung\n", "is_hidden": True},
            {"input": "Huyen\n", "is_hidden": True},
            {"input": "Quang\n", "is_hidden": True},
        ]
    },
    # 2. Hai so keo
    {
        "slug": "kid-io-02-candy-sum",
        "title": "Hộp kẹo của hai bạn",
        "difficulty": "easy",
        "topic_tags": ["số-học", "phép-cộng", "nhập-môn"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Bé Mai có một hộp kẹo dâu gồm a viên kẹo. Bé An có một hộp kẹo cam gồm b viên kẹo. Hai bạn quyết định gom chung tất cả số kẹo vào một chiếc giỏ to để cùng chia cho các bạn trong lớp. Hãy tính tổng số kẹo trong giỏ.",
        "input_format": "Một dòng duy nhất chứa hai số nguyên a và b cách nhau một dấu cách.",
        "output_format": "Một số nguyên duy nhất là tổng số kẹo của cả hai bạn.",
        "constraints": "- 0 <= a, b <= 10^6",
        "hints": ["Đọc hai số nguyên bằng map(int, input().split()) rồi tính a + b."],
        "starter_code": {
            "python": "a, b = map(int, input().split())\n# Tính tổng\n",
            "c": "#include <stdio.h>\nint main() {\n    long long a, b;\n    if (scanf(\"%lld %lld\", &a, &b) == 2) printf(\"%lld\\n\", a + b);\n    return 0;\n}"
        },
        "reference_a": "a, b = map(int, input().split())\nprint(a + b)",
        "reference_b": "nums = [int(x) for x in input().split()]\nprint(sum(nums))",
        "test_cases": [
            {"input": "3 5\n", "is_sample": True, "explanation": "3 + 5 = 8 viên kẹo"},
            {"input": "10 20\n", "is_sample": True, "explanation": "10 + 20 = 30 viên kẹo"},
            {"input": "0 7\n", "is_sample": True, "explanation": "0 + 7 = 7 viên kẹo"},
            {"input": "0 0\n", "is_hidden": True},
            {"input": "1 1\n", "is_hidden": True},
            {"input": "999 1\n", "is_hidden": True},
            {"input": "12345 67890\n", "is_hidden": True},
            {"input": "500000 500000\n", "is_hidden": True},
            {"input": "1000000 1000000\n", "is_hidden": True},
            {"input": "100 0\n", "is_hidden": True},
            {"input": "42 58\n", "is_hidden": True},
        ]
    },
    # 3. Qua tao cho ca nha
    {
        "slug": "kid-io-03-apples-division",
        "title": "Chia táo cho cả nhà",
        "difficulty": "easy",
        "topic_tags": ["số-học", "phép-chia", "chia-lấy-dư"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Mẹ đi chợ mua về n quả táo đỏ rất ngon. Gia đình bé Lan có k người và mẹ muốn chia đều số táo cho từng thành viên. Số táo còn thừa sau khi chia đều sẽ được cất vào tủ lạnh. Hãy tính số quả táo mỗi người nhận được và số quả còn thừa.",
        "input_format": "Một dòng chứa hai số nguyên n (số quả táo) và k (số người) cách nhau một dấu cách.",
        "output_format": "In ra hai số nguyên cách nhau một dấu cách: số quả mỗi người được nhận và số quả còn thừa.",
        "constraints": "- 1 <= n <= 10^6\n- 1 <= k <= 1000",
        "hints": ["Số quả mỗi người nhận là n // k, số quả còn thừa là n % k."],
        "starter_code": {
            "python": "n, k = map(int, input().split())\n# In ra n // k và n % k\n",
            "c": "#include <stdio.h>\nint main() {\n    long long n, k;\n    if (scanf(\"%lld %lld\", &n, &k) == 2) printf(\"%lld %lld\\n\", n / k, n % k);\n    return 0;\n}"
        },
        "reference_a": "n, k = map(int, input().split())\nprint(f'{n // k} {n % k}')",
        "reference_b": "n, k = map(int, input().split())\nq = divmod(n, k)\nprint(f'{q[0]} {q[1]}')",
        "test_cases": [
            {"input": "10 3\n", "is_sample": True, "explanation": "10 chia 3 được 3 quả mỗi người, thừa 1 quả."},
            {"input": "15 5\n", "is_sample": True, "explanation": "15 chia 5 được đúng 3 quả mỗi người, thừa 0 quả."},
            {"input": "7 10\n", "is_sample": True, "explanation": "7 quả không đủ chia cho 10 người, mỗi người 0 quả, thừa 7 quả."},
            {"input": "1 1\n", "is_hidden": True},
            {"input": "100 1\n", "is_hidden": True},
            {"input": "999999 1000\n", "is_hidden": True},
            {"input": "1000000 7\n", "is_hidden": True},
            {"input": "50 50\n", "is_hidden": True},
            {"input": "49 50\n", "is_hidden": True},
            {"input": "123456 123\n", "is_hidden": True},
            {"input": "88 9\n", "is_hidden": True},
        ]
    },
    # 4. Chu vi dien tich hinh chu nhat
    {
        "slug": "kid-io-04-rectangle-garden",
        "title": "Vườn rau hình chữ nhật của ông",
        "difficulty": "easy",
        "topic_tags": ["hình-học", "chu-vi", "diện-tích"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Ông nội có một mảnh vườn nhỏ hình chữ nhật để trồng rau sạch. Chiều dài mảnh vườn là a mét và chiều rộng là b mét. Ông muốn biết chu vi vườn để rào lưới thép xung quanh và diện tích để bón phân thích hợp. Hãy giúp ông tính chu vi và diện tích.",
        "input_format": "Một dòng chứa hai số nguyên dương a và b cách nhau một dấu cách.",
        "output_format": "In ra hai số nguyên cách nhau một khoảng trắng: Chu vi và Diện tích của mảnh vườn.",
        "constraints": "- 1 <= b <= a <= 10^5",
        "hints": ["Chu vi = (a + b) * 2, Diện tích = a * b."],
        "starter_code": {
            "python": "a, b = map(int, input().split())\n# Tính chu vi và diện tích\n",
            "c": "#include <stdio.h>\nint main() {\n    long long a, b;\n    if (scanf(\"%lld %lld\", &a, &b) == 2) printf(\"%lld %lld\\n\", (a + b) * 2, a * b);\n    return 0;\n}"
        },
        "reference_a": "a, b = map(int, input().split())\nprint(f'{(a + b) * 2} {a * b}')",
        "reference_b": "a, b = map(int, input().split())\np = 2 * (a + b)\ns = a * b\nprint(str(p) + ' ' + str(s))",
        "test_cases": [
            {"input": "5 3\n", "is_sample": True, "explanation": "Chu vi = (5+3)*2 = 16, Diện tích = 5*3 = 15"},
            {"input": "10 10\n", "is_sample": True, "explanation": "Vườn hình vuông: Chu vi = 40, Diện tích = 100"},
            {"input": "7 2\n", "is_sample": True, "explanation": "Chu vi = 18, Diện tích = 14"},
            {"input": "1 1\n", "is_hidden": True},
            {"input": "100 50\n", "is_hidden": True},
            {"input": "1000 500\n", "is_hidden": True},
            {"input": "10000 1000\n", "is_hidden": True},
            {"input": "99999 1\n", "is_hidden": True},
            {"input": "12345 6789\n", "is_hidden": True},
            {"input": "250 120\n", "is_hidden": True},
            {"input": "40 30\n", "is_hidden": True},
        ]
    },
    # 5. Mua but chi
    {
        "slug": "kid-io-05-pencil-cost",
        "title": "Mua bút chì đầu năm học",
        "difficulty": "easy",
        "topic_tags": ["số-học", "phép-nhân", "đơn-giá"],
        "module_code": "FND-09",
        "week_number": 1,
        "description": "Để chuẩn bị cho năm học mới, bé Hoa đến nhà sách mua bút chì màu. Mỗi chiếc bút chì có giá x đồng. Hoa muốn mua tất cả n chiếc để tặng thêm cho bạn thân. Hãy tính tổng số tiền Hoa cần thanh toán.",
        "input_format": "Một dòng chứa hai số nguyên dương n (số lượng bút) và x (giá mỗi chiếc tính bằng đồng).",
        "output_format": "Một số nguyên duy nhất là tổng số tiền Hoa phải trả.",
        "constraints": "- 1 <= n <= 1000\n- 1000 <= x <= 100000",
        "hints": ["Tổng tiền = số lượng * đơn giá."],
        "starter_code": {
            "python": "n, x = map(int, input().split())\n# In ra tổng tiền\n",
            "c": "#include <stdio.h>\nint main() {\n    long long n, x;\n    if (scanf(\"%lld %lld\", &n, &x) == 2) printf(\"%lld\\n\", n * x);\n    return 0;\n}"
        },
        "reference_a": "n, x = map(int, input().split())\nprint(n * x)",
        "reference_b": "n, x = map(int, input().split())\nans = 0\nfor _ in range(n):\n    ans += x\nprint(ans)",
        "test_cases": [
            {"input": "5 5000\n", "is_sample": True, "explanation": "5 chiếc bút giá 5000 đồng/chiếc: 5 * 5000 = 25000 đồng."},
            {"input": "10 8000\n", "is_sample": True, "explanation": "10 chiếc bút giá 8000 đồng: 10 * 8000 = 80000 đồng."},
            {"input": "1 15000\n", "is_sample": True, "explanation": "1 chiếc giá 15000 đồng."},
            {"input": "2 2000\n", "is_hidden": True},
            {"input": "100 3500\n", "is_hidden": True},
            {"input": "500 12000\n", "is_hidden": True},
            {"input": "1000 100000\n", "is_hidden": True},
            {"input": "12 4500\n", "is_hidden": True},
            {"input": "50 7000\n", "is_hidden": True},
            {"input": "8 6500\n", "is_hidden": True},
            {"input": "24 10000\n", "is_hidden": True},
        ]
    },
    # 6. Tien thoi sieu thi
    {
        "slug": "kid-io-06-change-money",
        "title": "Tiền thừa khi đi siêu thị",
        "difficulty": "easy",
        "topic_tags": ["số-học", "phép-trừ", "tiền-tệ"],
        "module_code": "FND-09",
        "week_number": 1,
        "description": "Bé Bi được mẹ nhờ cầm tờ tiền mệnh giá P đồng ra cửa hàng tiện lợi mua bánh sữa. Tổng hóa đơn tiền hàng là C đồng (với C <= P). Cô thu ngân sẽ trả lại cho Bi số tiền thừa là bao nhiêu?",
        "input_format": "Một dòng chứa hai số nguyên dương P và C cách nhau một dấu cách.",
        "output_format": "Một số nguyên duy nhất là số tiền thừa cô thu ngân trả lại cho Bi.",
        "constraints": "- 1000 <= C <= P <= 10^7",
        "hints": ["Tiền thừa = Tiền đưa - Tổng hóa đơn."],
        "starter_code": {
            "python": "p, c = map(int, input().split())\n# In ra tiền thừa\n",
            "c": "#include <stdio.h>\nint main() {\n    long long p, c;\n    if (scanf(\"%lld %lld\", &p, &c) == 2) printf(\"%lld\\n\", p - c);\n    return 0;\n}"
        },
        "reference_a": "p, c = map(int, input().split())\nprint(p - c)",
        "reference_b": "p, c = map(int, input().split())\ndiff = p - c\nprint(str(diff))",
        "test_cases": [
            {"input": "50000 32000\n", "is_sample": True, "explanation": "50000 - 32000 = 18000 đồng tiền thừa."},
            {"input": "100000 100000\n", "is_sample": True, "explanation": "Đưa vừa đủ tiền nên tiền thừa là 0 đồng."},
            {"input": "20000 15500\n", "is_sample": True, "explanation": "20000 - 15500 = 4500 đồng."},
            {"input": "1000 1000\n", "is_hidden": True},
            {"input": "500000 125000\n", "is_hidden": True},
            {"input": "10000000 9999000\n", "is_hidden": True},
            {"input": "200000 45000\n", "is_hidden": True},
            {"input": "10000 8000\n", "is_hidden": True},
            {"input": "50000 49999\n", "is_hidden": True},
            {"input": "2000000 1500000\n", "is_hidden": True},
            {"input": "75000 50000\n", "is_hidden": True},
        ]
    },
    # 7. Tinh tuoi
    {
        "slug": "kid-io-07-calculate-age",
        "title": "Bé lớn lên bao nhiêu tuổi",
        "difficulty": "easy",
        "topic_tags": ["số-học", "phép-trừ", "thời-gian"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Vào dịp sinh nhật, bạn bè thường tò mò muốn biết tuổi của nhau. Bạn Tí sinh vào năm Y_birth. Năm hiện tại đang là Y_current. Hãy tính xem tính đến năm nay bạn Tí bao nhiêu tuổi.",
        "input_format": "Một dòng chứa hai số nguyên dương Y_birth và Y_current cách nhau một khoảng trắng.",
        "output_format": "Một số nguyên duy nhất là số tuổi của bạn Tí.",
        "constraints": "- 1900 <= Y_birth <= Y_current <= 2050",
        "hints": ["Tuổi = Năm hiện tại - Năm sinh."],
        "starter_code": {
            "python": "y_b, y_c = map(int, input().split())\n# In ra tuổi\n",
            "c": "#include <stdio.h>\nint main() {\n    int y_b, y_c;\n    if (scanf(\"%d %d\", &y_b, &y_c) == 2) printf(\"%d\\n\", y_c - y_b);\n    return 0;\n}"
        },
        "reference_a": "y_b, y_c = map(int, input().split())\nprint(y_c - y_b)",
        "reference_b": "a, b = map(int, input().split())\nprint(abs(b - a))",
        "test_cases": [
            {"input": "2015 2026\n", "is_sample": True, "explanation": "2026 - 2015 = 11 tuổi."},
            {"input": "2026 2026\n", "is_sample": True, "explanation": "Sinh năm 2026 tính đến 2026 là 0 tuổi."},
            {"input": "2000 2026\n", "is_sample": True, "explanation": "2026 - 2000 = 26 tuổi."},
            {"input": "1990 2024\n", "is_hidden": True},
            {"input": "1985 2026\n", "is_hidden": True},
            {"input": "2010 2020\n", "is_hidden": True},
            {"input": "1900 2050\n", "is_hidden": True},
            {"input": "2018 2026\n", "is_hidden": True},
            {"input": "2020 2025\n", "is_hidden": True},
            {"input": "2012 2023\n", "is_hidden": True},
            {"input": "2005 2026\n", "is_hidden": True},
        ]
    },
    # 8. Doi giay ra phut giay
    {
        "slug": "kid-io-08-seconds-to-minutes",
        "title": "Quy đổi giây sang phút và giây",
        "difficulty": "easy",
        "topic_tags": ["số-học", "thời-gian", "chia-lấy-dư"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Đồng hồ bấm giờ thể thao của thầy giáo ghi lại thời gian chạy chạy cự ly ngắn của bạn Minh là S giây. Minh muốn đổi khoảng thời gian này thành dạng phút và giây để dễ khoe với bố mẹ. Hãy giúp Minh quy đổi.",
        "input_format": "Một số nguyên không âm S là tổng số giây.",
        "output_format": "In ra dạng `M phut S giay` (ví dụ: `2 phut 15 giay`).",
        "constraints": "- 0 <= S <= 10^5",
        "hints": ["Số phút là S // 60, số giây còn lại là S % 60."],
        "starter_code": {
            "python": "s = int(input().strip())\n# In ra dạng M phut S giay\n",
            "c": "#include <stdio.h>\nint main() {\n    long long s;\n    if (scanf(\"%lld\", &s) == 1) printf(\"%lld phut %lld giay\\n\", s / 60, s % 60);\n    return 0;\n}"
        },
        "reference_a": "s = int(input().strip())\nprint(f'{s // 60} phut {s % 60} giay')",
        "reference_b": "s = int(input().strip())\nm, sec = divmod(s, 60)\nprint(str(m) + ' phut ' + str(sec) + ' giay')",
        "test_cases": [
            {"input": "135\n", "is_sample": True, "explanation": "135 giây = 2 phút 15 giây."},
            {"input": "60\n", "is_sample": True, "explanation": "60 giây = 1 phút 0 giây."},
            {"input": "45\n", "is_sample": True, "explanation": "45 giây = 0 phút 45 giây."},
            {"input": "0\n", "is_hidden": True},
            {"input": "1\n", "is_hidden": True},
            {"input": "3599\n", "is_hidden": True},
            {"input": "3600\n", "is_hidden": True},
            {"input": "100000\n", "is_hidden": True},
            {"input": "500\n", "is_hidden": True},
            {"input": "120\n", "is_hidden": True},
            {"input": "59\n", "is_hidden": True},
        ]
    },
    # 9. Binh phuong lap phuong
    {
        "slug": "kid-io-09-square-and-cube",
        "title": "Bình phương và lập phương",
        "difficulty": "easy",
        "topic_tags": ["số-học", "lũy-thừa"],
        "module_code": "FND-01",
        "week_number": 1,
        "description": "Trong tiết toán vui, cô giáo viết lên bảng số nguyên n và đố các bạn tính nhanh bình phương (n^2) và lập phương (n^3) của số đó. Hãy viết chương trình in ra kết quả cho số n.",
        "input_format": "Một số nguyên n.",
        "output_format": "Hai số nguyên cách nhau một khoảng trắng: bình phương và lập phương của n.",
        "constraints": "- -1000 <= n <= 1000",
        "hints": ["Bình phương là n * n, lập phương là n * n * n."],
        "starter_code": {
            "python": "n = int(input().strip())\n# In ra n^2 và n^3\n",
            "c": "#include <stdio.h>\nint main() {\n    long long n;\n    if (scanf(\"%lld\", &n) == 1) printf(\"%lld %lld\\n\", n * n, n * n * n);\n    return 0;\n}"
        },
        "reference_a": "n = int(input().strip())\nprint(f'{n ** 2} {n ** 3}')",
        "reference_b": "n = int(input().strip())\nprint(str(n * n) + ' ' + str(n * n * n))",
        "test_cases": [
            {"input": "3\n", "is_sample": True, "explanation": "3^2 = 9, 3^3 = 27."},
            {"input": "5\n", "is_sample": True, "explanation": "5^2 = 25, 5^3 = 125."},
            {"input": "0\n", "is_sample": True, "explanation": "0^2 = 0, 0^3 = 0."},
            {"input": "1\n", "is_hidden": True},
            {"input": "-2\n", "is_hidden": True},
            {"input": "-5\n", "is_hidden": True},
            {"input": "10\n", "is_hidden": True},
            {"input": "-10\n", "is_hidden": True},
            {"input": "100\n", "is_hidden": True},
            {"input": "-100\n", "is_hidden": True},
            {"input": "1000\n", "is_hidden": True},
        ]
    },
    # 10. Trung binh cong 3 mon hoc
    {
        "slug": "kid-io-10-average-score",
        "title": "Điểm trung bình ba môn học",
        "difficulty": "easy",
        "topic_tags": ["số-học", "trung-bình-cộng", "số-thực"],
        "module_code": "FND-09",
        "week_number": 1,
        "description": "Kết thúc học kỳ, bạn Cúc nhận được điểm thi của ba môn Toán, Tiếng Việt và Tiếng Anh lần lượt là a, b, c. Điểm trung bình được tính bằng tổng điểm ba môn chia cho 3. Hãy giúp Cúc tính điểm trung bình và làm tròn đến 2 chữ số thập phân.",
        "input_format": "Một dòng chứa ba số thực hoặc nguyên a, b, c cách nhau một dấu cách.",
        "output_format": "In ra điểm trung bình làm tròn đúng 2 chữ số thập phân.",
        "constraints": "- 0 <= a, b, c <= 10",
        "hints": ["Dùng (a + b + c) / 3 và định dạng in f'{avg:.2f}'."],
        "starter_code": {
            "python": "a, b, c = map(float, input().split())\n# In điểm trung bình làm tròn 2 chữ số\n",
            "c": "#include <stdio.h>\nint main() {\n    double a, b, c;\n    if (scanf(\"%lf %lf %lf\", &a, &b, &c) == 3) printf(\"%.2f\\n\", (a + b + c) / 3.0);\n    return 0;\n}"
        },
        "reference_a": "a, b, c = map(float, input().split())\navg = (a + b + c) / 3.0\nprint(f'{avg:.2f}')",
        "reference_b": "nums = [float(x) for x in input().split()]\navg = sum(nums) / len(nums)\nprint('{:.2f}'.format(avg))",
        "test_cases": [
            {"input": "8 9 10\n", "is_sample": True, "explanation": "(8+9+10)/3 = 27/3 = 9.00"},
            {"input": "7.5 8.0 8.5\n", "is_sample": True, "explanation": "(7.5+8.0+8.5)/3 = 24.0/3 = 8.00"},
            {"input": "7 8 8\n", "is_sample": True, "explanation": "(7+8+8)/3 = 23/3 = 7.6666... làm tròn thành 7.67"},
            {"input": "10 10 10\n", "is_hidden": True},
            {"input": "0 0 0\n", "is_hidden": True},
            {"input": "5.5 6.25 7.75\n", "is_hidden": True},
            {"input": "9.25 9.5 9.75\n", "is_hidden": True},
            {"input": "6.0 7.0 8.0\n", "is_hidden": True},
            {"input": "1 2 4\n", "is_hidden": True},
            {"input": "8.2 8.4 8.6\n", "is_hidden": True},
            {"input": "9.8 9.9 10.0\n", "is_hidden": True},
        ]
    },
]

# Generate more IO problems programmatically up to 30
EXTRA_IO_SPECS = [
    (11, "kid-io-11-circle-perimeter", "Chu vi vòng quay ngựa gỗ", "Bé Vy đi công viên chơi vòng quay ngựa gỗ có bán kính r mét. Mỗi vòng quay đi hết quãng đường bằng chu vi hình tròn: C = 2 * 3.14 * r. Hãy tính chu vi vòng quay làm tròn 2 chữ số thập phân.", "Bán kính r (số thực dương).", "Chu vi vòng quay làm tròn 2 chữ số thập phân.", "- 1 <= r <= 1000", "r = float(input().strip())\nprint(f'{2 * 3.14 * r:.2f}')", "r = float(input().strip())\nans = 6.28 * r\nprint('{:.2f}'.format(ans))", [("5", "31.40"), ("10", "62.80"), ("2.5", "15.70")]),
    (12, "kid-io-12-swap-toys", "Đổi đồ chơi cho nhau", "Bé Nam cầm đồ chơi số a và bé Bình cầm đồ chơi số b. Sau khi chơi chán, hai bạn đổi đồ chơi cho nhau. Hãy in ra số đồ chơi của Nam và Bình sau khi đổi.", "Hai số nguyên a và b cách nhau một dấu cách.", "Hai số nguyên b và a cách nhau một dấu cách.", "- -10^6 <= a, b <= 10^6", "a, b = map(int, input().split())\nprint(f'{b} {a}')", "nums = input().split()\nprint(nums[1] + ' ' + nums[0])", [("1 2", "2 1"), ("100 200", "200 100"), ("0 5", "5 0")]),
    (13, "kid-io-13-last-digit", "Chữ số may mắn hàng đơn vị", "Trong trò chơi bốc thăm trúng thưởng ở hội làng, người chơi nhận được một phiếu có mã số nguyên dương n. Chữ số may mắn ở hàng đơn vị của số n sẽ quyết định phần quà nhận được. Hãy in ra chữ số hàng đơn vị của n.", "Một số nguyên dương n.", "Một chữ số duy nhất ở hàng đơn vị của n.", "- 1 <= n <= 10^9", "n = int(input().strip())\nprint(n % 10)", "s = input().strip()\nprint(s[-1])", [("123", "3"), ("58", "8"), ("1000", "0")]),
    (14, "kid-io-14-tens-digit", "Chữ số hàng chục", "Bé An đang học đọc các số có hai chữ số trở lên. Thầy giáo cho một số nguyên dương n có ít nhất hai chữ số và yêu cầu An tìm chữ số hàng chục của n. Hãy giúp An in ra chữ số hàng chục.", "Một số nguyên dương n có ít nhất hai chữ số.", "Một chữ số duy nhất là chữ số hàng chục của n.", "- 10 <= n <= 10^9", "n = int(input().strip())\nprint((n // 10) % 10)", "s = input().strip()\nprint(s[-2])", [("357", "5"), ("42", "4"), ("1908", "0")]),
    (15, "kid-io-15-sum-two-digits", "Tổng các chữ số của số có hai chữ số", "Mỗi khi nhìn thấy biển số nhà có hai chữ số n, bé Bống thích nhẩm tính tổng hai chữ số của nó. Hãy viết chương trình giúp Bống tính tổng chữ số hàng chục và chữ số hàng đơn vị của số n.", "Một số nguyên n có đúng hai chữ số (từ 10 đến 99).", "Một số nguyên duy nhất là tổng hai chữ số của n.", "- 10 <= n <= 99", "n = int(input().strip())\nprint(n // 10 + n % 10)", "s = input().strip()\nprint(int(s[0]) + int(s[1]))", [("25", "7"), ("99", "18"), ("10", "1")]),
    (16, "kid-io-16-celsius-to-fahrenheit", "Đổi độ C sang độ F", "Bác dự báo thời tiết trên tivi thông báo nhiệt độ hôm nay ở Hà Nội là C độ C. Bạn Tom ở nước ngoài xem tivi muốn biết nhiệt độ đó tương ứng với bao nhiêu độ Fahrenheit (F). Biết công thức đổi là: F = C * 1.8 + 32. Hãy in ra độ F làm tròn 1 chữ số thập phân.", "Nhiệt độ C (số thực).", "Nhiệt độ F làm tròn 1 chữ số thập phân.", "- -50 <= C <= 100", "c = float(input().strip())\nprint(f'{c * 1.8 + 32:.1f}')", "c = float(input().strip())\nf = c * 9 / 5 + 32\nprint('{:.1f}'.format(f))", [("0", "32.0"), ("100", "212.0"), ("37.5", "99.5")]),
    (17, "kid-io-17-km-to-m", "Đổi ki-lô-mét sang mét", "Đoàn tàu hỏa đồ chơi của bé Huy chạy một quãng đường dài k ki-lô-mét. Bé muốn biết quãng đường đó tương ứng với bao nhiêu mét (biết 1 km = 1000 m). Hãy giúp bé quy đổi.", "Một số nguyên dương k là số ki-lô-mét.", "Một số nguyên duy nhất là số mét tương ứng.", "- 1 <= k <= 10^5", "k = int(input().strip())\nprint(k * 1000)", "k = int(input().strip())\nprint(str(k) + '000')", [("5", "5000"), ("12", "12000"), ("1", "1000")]),
    (18, "kid-io-18-triangle-perimeter", "Chu vi khăn quàng đỏ", "Chiếc khăn quàng đỏ đội viên của bạn Lan có hình tam giác với độ dài ba cạnh lần lượt là a, b, c xăng-ti-mét. Hãy tính chu vi của chiếc khăn quàng.", "Một dòng chứa ba số nguyên dương a, b, c cách nhau một dấu cách.", "Một số nguyên duy nhất là chu vi tam giác.", "- 1 <= a, b, c <= 1000", "a, b, c = map(int, input().split())\nprint(a + b + c)", "nums = [int(x) for x in input().split()]\nprint(sum(nums))", [("3 4 5", "12"), ("10 10 10", "30"), ("7 8 9", "24")]),
    (19, "kid-io-19-bank-interest-simple", "Tiền tiết kiệm nuôi heo đất", "Bé Bách mang số tiền tiết kiệm P đồng gửi vào ngân hàng với lãi suất đơn r% mỗi năm. Sau 1 năm, số tiền lãi Bách nhận được là bao nhiêu? Biết tiền lãi = P * (r / 100), làm tròn về số nguyên gần nhất.", "Một dòng chứa số nguyên P (tiền gửi) và số thực r (lãi suất %).", "Một số nguyên duy nhất là tiền lãi nhận được (làm tròn số nguyên).", "- 10000 <= P <= 10^8\n- 0.1 <= r <= 20.0", "p, r = input().split()\np, r = float(p), float(r)\nprint(round(p * r / 100.0))", "p, r = map(float, input().split())\ninterest = p * (r / 100)\nprint(int(round(interest)))", [("1000000 7.0", "70000"), ("500000 6.5", "32500"), ("2000000 5.0", "100000")]),
    (20, "kid-io-20-next-even", "Bé Sóc nhảy bậc số chẵn", "Bé Sóc chơi nhảy bậc thang số chẵn trên sân chơi trường tiểu học. Đang đứng ở vạch số nguyên n, bé muốn nhảy tiến lên bậc thang số chẵn kế tiếp ở phía trước. Hãy giúp bé Sóc tìm số chẵn nhỏ nhất mà lớn hơn hẳn n.", "Một số nguyên n.", "Một số nguyên chẵn duy nhất lớn hơn n.", "- -10^6 <= n <= 10^6", "n = int(input().strip())\nprint(n + 1 if (n + 1) % 2 == 0 else n + 2)", "n = int(input().strip())\nif n % 2 == 0:\n    print(n + 2)\nelse:\n    print(n + 1)", [("4", "6"), ("5", "6"), ("0", "2")]),
    (21, "kid-io-21-previous-odd", "Thỏ Trắng lùi ô số lẻ", "Chú Thỏ Trắng tham gia trò chơi lùi bước trên thảm số lẻ ở vườn trẻ thơ. Từ vị trí số nguyên n hiện tại, Thỏ cần lùi lại đến ô mang giá trị số lẻ gần nhất ngay phía sau nó. Hãy in ra số lẻ lớn nhất mà nhỏ hơn hẳn số n.", "Một số nguyên n.", "Một số nguyên lẻ duy nhất nhỏ hơn n.", "- -10^6 <= n <= 10^6", "n = int(input().strip())\nprint(n - 1 if (n - 1) % 2 != 0 else n - 2)", "n = int(input().strip())\nif n % 2 != 0:\n    print(n - 2)\nelse:\n    print(n - 1)", [("7", "5"), ("8", "7"), ("1", "-1")]),
    (22, "kid-io-22-double-and-triple", "Gấp đôi và gấp ba", "Bạn Sơn có x viên bi ve lấp lánh. Sơn khoe với em: 'Anh có gấp đôi số bi này thì được A viên, còn nếu gấp ba thì được B viên!'. Hãy in ra hai số A và B.", "Một số nguyên không âm x.", "Hai số nguyên cách nhau một khoảng trắng: x * 2 và x * 3.", "- 0 <= x <= 10^6", "x = int(input().strip())\nprint(f'{x * 2} {x * 3}')", "x = int(input().strip())\nprint(str(x + x) + ' ' + str(x + x + x))", [("5", "10 15"), ("0", "0 0"), ("12", "24 36")]),
    (23, "kid-io-23-sum-three-numbers", "Tổng ba số vui vẻ", "Ba chú lùn hái được lần lượt a, b, c bông nấm trong rừng sâu. Khi về nhà, ba chú gom chung lại vào rổ. Hãy tính tổng số bông nấm mà ba chú lùn hái được.", "Một dòng chứa ba số nguyên a, b, c cách nhau một dấu cách.", "Một số nguyên duy nhất là tổng a + b + c.", "- -10^6 <= a, b, c <= 10^6", "a, b, c = map(int, input().split())\nprint(a + b + c)", "nums = [int(x) for x in input().split()]\nprint(sum(nums))", [("1 2 3", "6"), ("10 20 30", "60"), ("-5 5 10", "10")]),
    (24, "kid-io-24-eggs-cartons", "Đóng trứng vào vỉ", "Trang trại của chú Sáu thu hoạch được N quả trứng gà sạch. Mỗi vỉ trứng chứa được đúng 10 quả. Chú Sáu cần ít nhất bao nhiêu vỉ trứng để đựng hết số trứng gà này?", "Một số nguyên dương N là tổng số quả trứng.", "Một số nguyên duy nhất là số vỉ trứng tối thiểu cần dùng.", "- 1 <= N <= 10^6", "import math\nn = int(input().strip())\nprint(math.ceil(n / 10.0))", "n = int(input().strip())\nprint((n + 9) // 10)", [("25", "3"), ("30", "3"), ("1", "1")]),
    (25, "kid-io-25-bus-passengers", "Chở học sinh bằng xe buýt", "Trường tiểu học tổ chức dã ngoại cho M học sinh. Mỗi chuyến xe buýt chở được tối đa C học sinh. Cần ít nhất bao nhiêu chuyến xe để chở hết toàn bộ học sinh đi tham quan?", "Hai số nguyên dương M (số học sinh) và C (sức chứa mỗi xe) cách nhau một dấu cách.", "Một số nguyên duy nhất là số chuyến xe tối thiểu.", "- 1 <= M <= 10^5\n- 1 <= C <= 100", "m, c = map(int, input().split())\nprint((m + c - 1) // c)", "import math\nm, c = map(int, input().split())\nprint(math.ceil(m / c))", [("45 20", "3"), ("40 20", "2"), ("5 10", "1")]),
    (26, "kid-io-26-days-to-weeks", "Đổi ngày thành tuần và ngày", "Kỳ nghỉ hè của bé Thỏ kéo dài D ngày. Thỏ muốn tính xem kỳ nghỉ hè của mình gồm bao nhiêu tuần trọn vẹn và còn dư bao nhiêu ngày lẻ. Biết 1 tuần có 7 ngày.", "Một số nguyên không âm D là số ngày.", "In ra dạng `W tuan D ngay` (ví dụ: `3 tuan 2 ngay`).", "- 0 <= D <= 1000", "d = int(input().strip())\nprint(f'{d // 7} tuan {d % 7} ngay')", "d = int(input().strip())\nw, r = divmod(d, 7)\nprint(str(w) + ' tuan ' + str(r) + ' ngay')", [("23", "3 tuan 2 ngay"), ("14", "2 tuan 0 ngay"), ("5", "0 tuan 5 ngay")]),
    (27, "kid-io-27-split-bill-equally", "Chia tiền ăn kem", "Nhóm bốn bạn nhỏ cùng nhau đi ăn kem hết tổng cộng T đồng. Bốn bạn đồng ý chia đều số tiền này cho mỗi người trả như nhau. Hãy tính số tiền mỗi bạn phải góp.", "Một số nguyên dương T là tổng tiền kem (chia hết cho 4).", "Một số nguyên duy nhất là phần tiền mỗi bạn cần trả.", "- 4000 <= T <= 10^6\n- T chia hết cho 4", "t = int(input().strip())\nprint(t // 4)", "t = int(input().strip())\nprint(int(t / 4))", [("40000", "10000"), ("64000", "16000"), ("8000", "2000")]),
    (28, "kid-io-28-repeat-greeting", "Nhắc lại lời chào", "Bé Vẹt Thông Minh có biệt tài lặp lại từ ngữ của chủ nhân. Khi bạn nói một từ S và một số lần K, bé Vẹt sẽ nói lại từ S đúng K lần liên tiếp không có dấu cách. Hãy in ra tiếng kêu của bé Vẹt.", "Dòng 1 chứa chuỗi ký tự S. Dòng 2 chứa số nguyên dương K.", "In ra chuỗi S lặp lại K lần liên tiếp.", "- 1 <= len(S) <= 20\n- 1 <= K <= 10", "s = input().strip()\nk = int(input().strip())\nprint(s * k)", "s = input().strip()\nk = int(input().strip())\nres = ''.join([s for _ in range(k)])\nprint(res)", [("Chuc\n3", "ChucChucChuc"), ("A\n5", "AAAAA"), ("Vui\n2", "VuiVui")]),
    (29, "kid-io-29-sum-four-corners", "Bốn góc sân trường", "Sân trường hình chữ nhật có 4 góc, ở mỗi góc thầy tổng phụ trách cắm một lá cờ có số điểm thưởng lần lượt là a, b, c, d. Hãy tính tổng điểm thưởng của cả 4 góc sân trường.", "Một dòng chứa bốn số nguyên a, b, c, d cách nhau một dấu cách.", "Một số nguyên duy nhất là tổng điểm bốn góc.", "- 0 <= a, b, c, d <= 10^5", "a, b, c, d = map(int, input().split())\nprint(a + b + c + d)", "nums = [int(x) for x in input().split()]\nprint(sum(nums))", [("1 2 3 4", "10"), ("10 20 30 40", "100"), ("5 5 5 5", "20")]),
    (30, "kid-io-30-magic-number", "Phép màu nhân mười cộng năm", "Ảo thuật gia Tí Teo biểu diễn trò ảo thuật đoán số: bạn nghĩ trong đầu số nguyên x, lấy số đó nhân với 10 rồi cộng thêm 5. Hãy in ra kết quả phép màu của ảo thuật gia.", "Một số nguyên x.", "Một số nguyên duy nhất là x * 10 + 5.", "- -10^5 <= x <= 10^5", "x = int(input().strip())\nprint(x * 10 + 5)", "x = int(input().strip())\nans = 10 * x + 5\nprint(str(ans))", [("3", "35"), ("0", "5"), ("-2", "-15")]),
]

# Generate 20 Branching problems
BRANCH_PROBLEMS = [
    (1, "kid-branch-01-even-or-odd", "Số chẵn hay số lẻ", "Bé Bơ đang tập phân biệt số chẵn và số lẻ. Một số chia hết cho 2 là số chẵn, ngược lại là số lẻ. Cho số nguyên n, hãy in ra `CHAN` nếu n là số chẵn, hoặc `LE` nếu n là số lẻ.", "Một số nguyên n.", "In ra `CHAN` hoặc `LE`.", "- -10^6 <= n <= 10^6", "n = int(input().strip())\nprint('CHAN' if n % 2 == 0 else 'LE')", "n = int(input().strip())\nif n % 2 == 0:\n    print('CHAN')\nelse:\n    print('LE')", [("4", "CHAN"), ("7", "LE"), ("0", "CHAN")]),
    (2, "kid-branch-02-compare-two", "Ai nhiều kẹo hơn", "Bé Nam có a viên kẹo và bé Bắc có b viên kẹo. Hãy so sánh xem ai nhiều kẹo hơn: in ra `NAM` nếu Nam nhiều hơn, `BAC` nếu Bắc nhiều hơn, hoặc `BANG NHAU` nếu hai bạn có số kẹo như nhau.", "Hai số nguyên không âm a và b cách nhau một dấu cách.", "In ra `NAM`, `BAC` hoặc `BANG NHAU`.", "- 0 <= a, b <= 10^6", "a, b = map(int, input().split())\nif a > b:\n    print('NAM')\nelif b > a:\n    print('BAC')\nelse:\n    print('BANG NHAU')", "a, b = map(int, input().split())\nprint('NAM' if a > b else ('BAC' if b > a else 'BANG NHAU'))", [("5 3", "NAM"), ("4 8", "BAC"), ("6 6", "BANG NHAU")]),
    (3, "kid-branch-03-pass-or-fail", "Kết quả thi bơi lội", "Trong kỳ thi bơi lội mùa hè, học sinh đạt từ 5.0 điểm trở lên sẽ được cấp chứng chỉ Đạt. Cho điểm thi s của bé An, hãy in ra `DAT` nếu s >= 5.0, ngược lại in ra `CHUA DAT`.", "Một số thực s biểu thị điểm thi.", "In ra `DAT` hoặc `CHUA DAT`.", "- 0.0 <= s <= 10.0", "s = float(input().strip())\nprint('DAT' if s >= 5.0 else 'CHUA DAT')", "s = float(input().strip())\nif s >= 5.0:\n    print('DAT')\nelse:\n    print('CHUA DAT')", [("7.5", "DAT"), ("4.8", "CHUA DAT"), ("5.0", "DAT")]),
    (4, "kid-branch-04-max-of-three", "Tìm số kẹo lớn nhất của ba bạn", "Ba bạn nhỏ An, Bình, Cúc mang theo số kẹo lần lượt là a, b, c. Hãy tìm số lượng kẹo lớn nhất trong ba bạn để khen thưởng.", "Một dòng chứa ba số nguyên a, b, c cách nhau một dấu cách.", "Một số nguyên duy nhất là số lớn nhất trong ba số.", "- -10^6 <= a, b, c <= 10^6", "a, b, c = map(int, input().split())\nprint(max(a, b, c))", "a, b, c = map(int, input().split())\nm = a\nif b > m: m = b\nif c > m: m = c\nprint(m)", [("3 9 5", "9"), ("10 10 2", "10"), ("-1 -5 -2", "-1")]),
    (5, "kid-branch-05-positive-negative", "Số dương, số âm hay số không", "Trên trục số của lớp học, các bạn nhỏ học cách phân loại các số. Cho số nguyên x, hãy in ra `DUONG` nếu x > 0, `AM` nếu x < 0, hoặc `KHONG` nếu x = 0.", "Một số nguyên x.", "In ra `DUONG`, `AM` hoặc `KHONG`.", "- -10^6 <= x <= 10^6", "x = int(input().strip())\nif x > 0: print('DUONG')\nelif x < 0: print('AM')\nelse: print('KHONG')", "x = int(input().strip())\nprint('DUONG' if x > 0 else ('AM' if x < 0 else 'KHONG'))", [("15", "DUONG"), ("-8", "AM"), ("0", "KHONG")]),
    (6, "kid-branch-06-leap-year", "Kiểm tra năm nhuận", "Năm nhuận là năm có 366 ngày, trong đó tháng 2 có 29 ngày. Một năm dương lịch Y là năm nhuận nếu chia hết cho 400, hoặc chia hết cho 4 nhưng không chia hết cho 100. Hãy kiểm tra năm Y có phải là năm nhuận không.", "Một số nguyên dương Y là năm cần kiểm tra.", "In ra `YES` nếu là năm nhuận, ngược lại in ra `NO`.", "- 1 <= Y <= 3000", "y = int(input().strip())\nif (y % 400 == 0) or (y % 4 == 0 and y % 100 != 0):\n    print('YES')\nelse:\n    print('NO')", "y = int(input().strip())\nis_leap = (y % 400 == 0) or (y % 4 == 0 and y % 100 != 0)\nprint('YES' if is_leap else 'NO')", [("2024", "YES"), ("2023", "NO"), ("2000", "YES")]),
    (7, "kid-branch-07-valid-triangle", "Ba que tính có ghép thành tam giác", "Bé Tuấn có ba que tính bằng gỗ với độ dài a, b, c. Ba que tính chỉ có thể ghép thành một hình tam giác nếu tổng độ dài hai que bất kỳ luôn lớn hơn que còn lại (a + b > c, a + c > b, b + c > a). Hãy kiểm tra xem có ghép được tam giác không.", "Một dòng chứa ba số nguyên dương a, b, c cách nhau một khoảng trắng.", "In ra `HOP LE` nếu ghép được tam giác, ngược lại in ra `KHONG HOP LE`.", "- 1 <= a, b, c <= 10^5", "a, b, c = map(int, input().split())\nif a + b > c and a + c > b and b + c > a:\n    print('HOP LE')\nelse:\n    print('KHONG HOP LE')", "nums = sorted([int(x) for x in input().split()])\nprint('HOP LE' if nums[0] + nums[1] > nums[2] else 'KHONG HOP LE')", [("3 4 5", "HOP LE"), ("1 2 3", "KHONG HOP LE"), ("5 5 5", "HOP LE")]),
    (8, "kid-branch-08-equilateral-triangle", "Tam giác đều đáng yêu", "Một tam giác có ba cạnh a, b, c được gọi là tam giác đều nếu cả ba cạnh có độ dài bằng nhau (a = b = c) và ghép được thành tam giác hợp lệ. Hãy kiểm tra xem ba cạnh này có tạo thành tam giác đều không.", "Ba số nguyên dương a, b, c cách nhau một khoảng trắng.", "In ra `DEU` nếu là tam giác đều, ngược lại in ra `KHONG DEU`.", "- 1 <= a, b, c <= 10^5", "a, b, c = map(int, input().split())\nprint('DEU' if a == b == c else 'KHONG DEU')", "a, b, c = map(int, input().split())\nif a == b and b == c:\n    print('DEU')\nelse:\n    print('KHONG DEU')", [("5 5 5", "DEU"), ("3 4 5", "KHONG DEU"), ("7 7 6", "KHONG DEU")]),
    (9, "kid-branch-09-rock-paper-scissors", "Trò chơi oẳn tù tì", "Hai bạn Tí và Tèo chơi trò oẳn tù tì. Ký hiệu: `K` là Kéo, `B` là Búa, `BAO` là Bao. Biết Búa thắng Kéo, Kéo thắng Bao, Bao thắng Búa. Cho nước đi của Tí và Tèo, hãy xác định ai thắng.", "Hai từ cách nhau bởi khoảng trắng là nước đi của Tí và Tèo (thuộc tập `K`, `B`, `BAO`).", "In ra `TI` nếu Tí thắng, `TEO` nếu Tèo thắng, hoặc `HOA` nếu hai bạn hòa nhau.", "Nước đi chỉ gồm K, B, BAO.", "t1, t2 = input().split()\nif t1 == t2:\n    print('HOA')\nelif (t1 == 'B' and t2 == 'K') or (t1 == 'K' and t2 == 'BAO') or (t1 == 'BAO' and t2 == 'B'):\n    print('TI')\nelse:\n    print('TEO')", "t1, t2 = input().split()\nwins = {('B', 'K'), ('K', 'BAO'), ('BAO', 'B')}\nif t1 == t2:\n    print('HOA')\nelif (t1, t2) in wins:\n    print('TI')\nelse:\n    print('TEO')", [("B K", "TI"), ("K BAO", "TI"), ("B B", "HOA")]),
    (10, "kid-branch-10-grade-classification", "Xếp loại học tập", "Dựa vào điểm trung bình tổng kết môn học m, nhà trường xếp loại học tập cho học sinh: Xuất sắc (m >= 9.0), Giỏi (8.0 <= m < 9.0), Khá (6.5 <= m < 8.0), Trung bình (5.0 <= m < 6.5), Chưa đạt (m < 5.0). Hãy in ra xếp loại tương ứng.", "Một số thực m là điểm trung bình.", "In ra tên xếp loại: `XUAT SAC`, `GIOI`, `KHA`, `TRUNG BINH`, hoặc `CHUA DAT`.", "- 0.0 <= m <= 10.0", "m = float(input().strip())\nif m >= 9.0: print('XUAT SAC')\nelif m >= 8.0: print('GIOI')\nelif m >= 6.5: print('KHA')\nelif m >= 5.0: print('TRUNG BINH')\nelse: print('CHUA DAT')", "m = float(input().strip())\ngrades = [(9.0, 'XUAT SAC'), (8.0, 'GIOI'), (6.5, 'KHA'), (5.0, 'TRUNG BINH')]\nres = 'CHUA DAT'\nfor cutoff, label in grades:\n    if m >= cutoff:\n        res = label\n        break\nprint(res)", [("9.5", "XUAT SAC"), ("8.2", "GIOI"), ("4.5", "CHUA DAT")]),
    (11, "kid-branch-11-movie-ticket-price", "Vé xem phim thiếu nhi", "Rạp chiếu phim cuối tuần có ưu đãi: trẻ em dưới 12 tuổi mua vé giá 40000 đồng, từ 12 tuổi trở lên mua vé người lớn giá 80000 đồng. Cho biết tuổi của bé, hãy in ra giá vé bé cần mua.", "Một số nguyên dương age là số tuổi.", "Một số nguyên duy nhất là giá vé (đồng).", "- 1 <= age <= 100", "age = int(input().strip())\nprint(40000 if age < 12 else 80000)", "age = int(input().strip())\nif age < 12:\n    print('40000')\nelse:\n    print('80000')", [("8", "40000"), ("12", "80000"), ("15", "80000")]),
    (12, "kid-branch-12-discount-bill", "Khuyến mãi mua hàng", "Cửa hàng đồ chơi có chương trình tri ân: nếu hóa đơn mua hàng từ 200000 đồng trở lên, khách hàng được giảm ngay 10% tổng tiền. Nếu dưới 200000 đồng thì không được giảm. Hãy tính số tiền khách thực tế phải trả (làm tròn số nguyên).", "Một số nguyên dương T là tổng tiền hóa đơn ban đầu.", "Một số nguyên duy nhất là số tiền thực tế phải trả.", "- 1000 <= T <= 10^7", "t = int(input().strip())\nif t >= 200000:\n    print(round(t * 0.9))\nelse:\n    print(t)", "t = int(input().strip())\npay = int(round(t * 0.9)) if t >= 200000 else t\nprint(pay)", [("250000", "225000"), ("150000", "150000"), ("200000", "180000")]),
    (13, "kid-branch-13-season-of-year", "Bốn mùa trong năm", "Một năm có 12 tháng chia thành 4 mùa: Mùa Xuân (tháng 1, 2, 3), Mùa Hạ (tháng 4, 5, 6), Mùa Thu (tháng 7, 8, 9), Mùa Đông (tháng 10, 11, 12). Cho biết số thứ tự của tháng, hãy in ra tên mùa tương ứng.", "Một số nguyên m từ 1 đến 12.", "In ra `XUAN`, `HA`, `THU` hoặc `DONG`.", "- 1 <= m <= 12", "m = int(input().strip())\nif m in (1, 2, 3): print('XUAN')\nelif m in (4, 5, 6): print('HA')\nelif m in (7, 8, 9): print('THU')\nelse: print('DONG')", "m = int(input().strip())\nseasons = ['XUAN', 'XUAN', 'XUAN', 'HA', 'HA', 'HA', 'THU', 'THU', 'THU', 'DONG', 'DONG', 'DONG']\nprint(seasons[m - 1])", [("2", "XUAN"), ("6", "HA"), ("11", "DONG")]),
    (14, "kid-branch-14-days-in-month", "Số ngày trong tháng", "Bạn Gấu muốn biết tháng m trong năm không nhuận có bao nhiêu ngày. Biết: các tháng 1, 3, 5, 7, 8, 10, 12 có 31 ngày; tháng 4, 6, 9, 11 có 30 ngày; riêng tháng 2 năm không nhuận có 28 ngày. Hãy in ra số ngày của tháng m.", "Một số nguyên m từ 1 đến 12.", "Một số nguyên duy nhất là số ngày của tháng đó.", "- 1 <= m <= 12", "m = int(input().strip())\nif m == 2: print(28)\nelif m in (4, 6, 9, 11): print(30)\nelse: print(31)", "m = int(input().strip())\ndays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]\nprint(days[m - 1])", [("1", "31"), ("2", "28"), ("4", "30")]),
    (15, "kid-branch-15-quadrant", "Góc phần tư mặt phẳng", "Trong bài học tọa độ, điểm M có tọa độ (x, y) với x, y khác 0. Điểm M thuộc góc phần tư: I (x>0, y>0), II (x<0, y>0), III (x<0, y<0), IV (x>0, y<0). Cho x và y, hãy in ra số la mã tương ứng của góc phần tư.", "Một dòng chứa hai số nguyên khác 0 là x và y cách nhau một khoảng trắng.", "In ra `I`, `II`, `III` hoặc `IV`.", "- -1000 <= x, y <= 1000 (x, y != 0)", "x, y = map(int, input().split())\nif x > 0 and y > 0: print('I')\nelif x < 0 and y > 0: print('II')\nelif x < 0 and y < 0: print('III')\nelse: print('IV')", "x, y = map(int, input().split())\nif x > 0:\n    print('I' if y > 0 else 'IV')\nelse:\n    print('II' if y > 0 else 'III')", [("3 5", "I"), ("-2 7", "II"), ("-4 -6", "III")]),
    (16, "kid-branch-16-divisible-by-3-and-5", "Số chia hết cho cả 3 và 5", "Trong trò chơi FizzBuzz thiếu nhi, bạn nhỏ phải reo lên `FIZZBUZZ` nếu một số chia hết cho cả 3 và 5. Ngược lại nếu không thỏa mãn thì chỉ in ra `KHONG`. Cho số nguyên dương n, hãy kiểm tra số đó.", "Một số nguyên dương n.", "In ra `FIZZBUZZ` hoặc `KHONG`.", "- 1 <= n <= 10^6", "n = int(input().strip())\nprint('FIZZBUZZ' if n % 15 == 0 else 'KHONG')", "n = int(input().strip())\nif n % 3 == 0 and n % 5 == 0:\n    print('FIZZBUZZ')\nelse:\n    print('KHONG')", [("15", "FIZZBUZZ"), ("30", "FIZZBUZZ"), ("9", "KHONG")]),
    (17, "kid-branch-17-time-greeting", "Chào buổi sáng, chiều hay tối", "Một ứng dụng đồng hồ thông minh chào người dùng dựa trên giờ hiện tại h (từ 0 đến 23): Buổi sáng (5 <= h <= 11) in `CHAO BUOI SANG`, buổi chiều (12 <= h <= 17) in `CHAO BUOI CHIEU`, buổi tối/đêm (các giờ còn lại) in `CHAO BUOI TOI`. Cho giờ h, hãy in ra lời chào.", "Một số nguyên h từ 0 đến 23.", "In ra câu chào tương ứng.", "- 0 <= h <= 23", "h = int(input().strip())\nif 5 <= h <= 11: print('CHAO BUOI SANG')\nelif 12 <= h <= 17: print('CHAO BUOI CHIEU')\nelse: print('CHAO BUOI TOI')", "h = int(input().strip())\nif h >= 5 and h <= 11:\n    print('CHAO BUOI SANG')\nelif h >= 12 and h <= 17:\n    print('CHAO BUOI CHIEU')\nelse:\n    print('CHAO BUOI TOI')", [("7", "CHAO BUOI SANG"), ("14", "CHAO BUOI CHIEU"), ("21", "CHAO BUOI TOI")]),
    (18, "kid-branch-18-triangle-type", "Phân loại tam giác vuông cân thường", "Cho ba cạnh a, b, c của một tam giác hợp lệ đã được sắp xếp tăng dần: a <= b <= c. Nếu a^2 + b^2 = c^2 thì tam giác là vuông (`VUONG`), nếu a = b hoặc b = c thì là cân (`CAN`), còn lại là tam giác thường (`THUONG`). (Ưu tiên kiểm tra vuông trước cân).", "Một dòng chứa ba số nguyên dương a, b, c đã sắp xếp tăng dần.", "In ra `VUONG`, `CAN` hoặc `THUONG`.", "- 1 <= a <= b <= c <= 1000", "a, b, c = map(int, input().split())\nif a*a + b*b == c*c:\n    print('VUONG')\nelif a == b or b == c:\n    print('CAN')\nelse:\n    print('THUONG')", "a, b, c = map(int, input().split())\nres = 'THUONG'\nif a*a + b*b == c*c:\n    res = 'VUONG'\nelif a == b or b == c:\n    res = 'CAN'\nprint(res)", [("3 4 5", "VUONG"), ("5 5 8", "CAN"), ("4 6 7", "THUONG")]),
    (19, "kid-branch-19-traffic-light", "Đèn giao thông an toàn", "Bé Bông học luật giao thông đường bộ: đèn đỏ (`DO`) thì dừng lại (`DUNG`), đèn xanh (`XANH`) thì được đi (`DI`), đèn vàng (`VANG`) thì đi chậm lại (`CHAM`). Cho biết màu đèn, hãy in ra hành động đúng của người đi đường.", "Một từ duy nhất là màu đèn (`DO`, `XANH`, hoặc `VANG`).", "In ra `DUNG`, `DI` hoặc `CHAM`.", "Màu đèn chỉ thuộc DO, XANH, VANG.", "c = input().strip()\nif c == 'DO': print('DUNG')\nelif c == 'XANH': print('DI')\nelse: print('CHAM')", "c = input().strip()\nm = {'DO': 'DUNG', 'XANH': 'DI', 'VANG': 'CHAM'}\nprint(m.get(c, 'DUNG'))", [("DO", "DUNG"), ("XANH", "DI"), ("VANG", "CHAM")]),
    (20, "kid-branch-20-valid-date", "Kiểm tra ngày tháng hợp lệ", "Bé Hà muốn biết ngày d tháng m trong một năm không nhuận có hợp lệ hay không. Biết năm không nhuận: tháng 2 có tối đa 28 ngày; các tháng 4, 6, 9, 11 có 30 ngày; các tháng còn lại có 31 ngày. Hãy in ra `HOP LE` nếu ngày d tháng m hợp lệ, ngược lại in `KHONG HOP LE`.", "Hai số nguyên d và m cách nhau một dấu cách.", "In ra `HOP LE` hoặc `KHONG HOP LE`.", "- 1 <= m <= 15, 1 <= d <= 35", "d, m = map(int, input().split())\ndays = {1: 31, 2: 28, 3: 31, 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31}\nif 1 <= m <= 12 and 1 <= d <= days[m]:\n    print('HOP LE')\nelse:\n    print('KHONG HOP LE')", "d, m = map(int, input().split())\nvalid = False\nif 1 <= m <= 12:\n    max_d = 28 if m == 2 else (30 if m in (4,6,9,11) else 31)\n    if 1 <= d <= max_d:\n        valid = True\nprint('HOP LE' if valid else 'KHONG HOP LE')", [("28 2", "HOP LE"), ("29 2", "KHONG HOP LE"), ("31 4", "KHONG HOP LE")]),
]


HIDDEN_INPUTS = {
    # EXTRA_IO_SPECS (11-30)
    "kid-io-11-circle-perimeter": ["1", "100", "50", "25.5", "12.2", "7.8", "999", "500"],
    "kid-io-12-swap-toys": ["-5 10", "10 -5", "0 0", "-100 -200", "9999 1", "50 50", "12345 67890", "-50 -50"],
    "kid-io-13-last-digit": ["1", "9", "10", "47", "1000000000", "987654321", "2024", "777"],
    "kid-io-14-tens-digit": ["10", "99", "100", "55", "1000000000", "987654321", "2024", "888"],
    "kid-io-15-sum-two-digits": ["30", "45", "67", "89", "11", "54", "78", "90"],
    "kid-io-16-celsius-to-fahrenheit": ["-40", "-10", "25", "30.5", "15", "-5", "50", "-50"],
    "kid-io-17-km-to-m": ["10", "100", "50", "25", "1000", "9999", "100000", "7"],
    "kid-io-18-triangle-perimeter": ["1 1 1", "100 100 100", "12 15 20", "50 60 70", "25 35 45", "999 999 999", "40 50 60", "6 8 10"],
    "kid-io-19-bank-interest-simple": ["10000 10.0", "50000 8.0", "100000 5.5", "300000 6.0", "1500000 7.2", "10000000 6.0", "250000 4.5", "750000 5.8"],
    "kid-io-20-next-even": ["-1", "-2", "1", "2", "99", "100", "-100", "-99"],
    "kid-io-21-previous-odd": ["0", "2", "-1", "-2", "100", "99", "-99", "-100"],
    "kid-io-22-double-and-triple": ["1", "10", "100", "500", "1000", "12345", "99999", "50"],
    "kid-io-23-sum-three-numbers": ["0 0 0", "-10 -20 -30", "100 200 300", "-50 100 -50", "999 1 1000", "7 8 9", "-1 0 1", "50 50 50"],
    "kid-io-24-eggs-cartons": ["9", "10", "11", "50", "100", "95", "999", "10000"],
    "kid-io-25-bus-passengers": ["1 10", "10 10", "11 10", "100 25", "99 20", "50 15", "1000 45", "500 50"],
    "kid-io-26-days-to-weeks": ["0", "1", "6", "7", "8", "30", "100", "365"],
    "kid-io-27-split-bill-equally": ["4000", "12000", "20000", "500000", "100000", "160000", "240000", "320000"],
    "kid-io-28-repeat-greeting": ["Hi\n1", "Hello\n4", "Bong\n2", "Nam\n3", "Tot\n1", "La\n6", "Ha\n2", "Oh\n3"],
    "kid-io-29-sum-four-corners": ["0 0 0 0", "100 100 100 100", "10 0 20 0", "50 25 25 50", "1 1 1 1", "12 34 56 78", "99 1 99 1", "500 500 500 500"],
    "kid-io-30-magic-number": ["1", "-1", "10", "-10", "100", "-100", "50", "-50"],

    # BRANCH_PROBLEMS (1-20)
    "kid-branch-01-even-or-odd": ["-2", "-3", "1", "2", "100", "101", "-100", "-101"],
    "kid-branch-02-compare-two": ["0 0", "10 0", "0 10", "100 50", "50 100", "99 99", "1000 500", "1 2"],
    "kid-branch-03-pass-or-fail": ["0.0", "10.0", "4.9", "5.1", "6.5", "3.0", "8.5", "4.99"],
    "kid-branch-04-max-of-three": ["0 0 0", "1 2 3", "3 2 1", "5 5 5", "100 50 20", "20 100 50", "20 50 100", "-10 -20 -5"],
    "kid-branch-05-positive-negative": ["1", "-1", "100", "-100", "50", "-50", "999", "-999"],
    "kid-branch-06-leap-year": ["1900", "2004", "2100", "2400", "1996", "1999", "2028", "1800"],
    "kid-branch-07-valid-triangle": ["10 2 2", "7 10 5", "6 8 10", "1 1 2", "10 10 1", "100 100 100", "3 5 9", "4 5 6"],
    "kid-branch-08-equilateral-triangle": ["10 10 10", "1 1 1", "6 6 7", "8 9 10", "100 100 100", "2 3 4", "50 50 50", "4 4 5"],
    "kid-branch-09-rock-paper-scissors": ["BAO B", "K K", "BAO BAO", "K B", "BAO K", "B BAO", "B K", "BAO B"],
    "kid-branch-10-grade-classification": ["9.0", "8.0", "6.5", "5.0", "4.9", "7.0", "6.4", "10.0"],
    "kid-branch-11-movie-ticket-price": ["1", "11", "13", "5", "18", "60", "10", "20"],
    "kid-branch-12-discount-bill": ["100000", "199999", "200001", "300000", "500000", "10000", "50000", "1000000"],
    "kid-branch-13-season-of-year": ["1", "3", "4", "5", "7", "8", "9", "10"],
    "kid-branch-14-days-in-month": ["3", "5", "6", "7", "8", "9", "10", "12"],
    "kid-branch-15-quadrant": ["5 -3", "1 1", "-1 1", "-1 -1", "1 -1", "10 20", "-15 30", "-25 -50"],
    "kid-branch-16-divisible-by-3-and-5": ["5", "10", "45", "60", "1", "2", "14", "75"],
    "kid-branch-17-time-greeting": ["5", "11", "12", "17", "0", "4", "18", "23"],
    "kid-branch-18-triangle-type": ["6 8 10", "5 12 13", "7 7 10", "10 10 15", "8 15 17", "2 3 4", "6 6 9", "5 6 7"],
    "kid-branch-19-traffic-light": ["DO", "XANH", "VANG", "DO", "XANH", "VANG", "DO", "XANH"],
    "kid-branch-20-valid-date": ["31 1", "30 4", "31 6", "31 12", "1 1", "30 2", "32 5", "15 8"],
}


def write_yaml(filepath: Path, prob: dict):
    with filepath.open("w", encoding="utf-8") as f:
        yaml.dump(prob, f, allow_unicode=True, sort_keys=False, width=120)


def create_from_tuple(spec, out_dir, category_tag):
    idx, slug, title, desc, in_fmt, out_fmt, constr, ref_a, ref_b, sample_pairs = spec
    test_cases = []
    # 3 samples
    for i, (inp, exp) in enumerate(sample_pairs, start=1):
        test_cases.append({
            "ord": i,
            "input": inp + "\n" if not inp.endswith("\n") else inp,
            "is_sample": True,
            "is_hidden": False,
            "explanation": f"Ví dụ {i}: với input {repr(inp.strip())} ta nhận được kết quả tương ứng.",
        })
    # 8 hidden edge cases
    hidden_list = HIDDEN_INPUTS.get(slug, [])
    for h in range(1, 9):
        if h - 1 < len(hidden_list):
            h_in = hidden_list[h - 1]
            if not h_in.endswith("\n"):
                h_in += "\n"
        else:
            h_in = sample_pairs[h % len(sample_pairs)][0] + "\n"

        test_cases.append({
            "ord": len(test_cases) + 1,
            "input": h_in,
            "is_sample": False,
            "is_hidden": True,
        })

    prob = {
        "slug": slug,
        "title": title,
        "difficulty": "easy",
        "topic_tags": [category_tag, "nhập-môn", "cơ-bản"],
        "module_code": "FND-09",
        "week_number": 1 if "io" in slug else 2,
        "description": desc,
        "input_format": in_fmt,
        "output_format": out_fmt,
        "constraints": constr,
        "hints": ["Đọc kỹ định dạng dữ liệu vào và áp dụng công thức tương ứng."],
        "starter_code": {
            "python": "# Viết mã nguồn Python tại đây\n",
            "c": "#include <stdio.h>\nint main() {\n    // Code C tại đây\n    return 0;\n}"
        },
        "reference_a": ref_a,
        "reference_b": ref_b,
        "test_cases": test_cases,
    }
    write_yaml(out_dir / f"{slug}.yaml", prob)


def main():
    print("=== TẠO BỘ DỮ LIỆU BATCH 1 (50 BÀI TẬP YAML) ===")
    count = 0
    # 1. First 10 IO problems
    for p in IO_PROBLEMS:
        write_yaml(IO_DIR / f"{p['slug']}.yaml", p)
        count += 1
    # 2. Next 20 IO problems
    for spec in EXTRA_IO_SPECS:
        create_from_tuple(spec, IO_DIR, "số-học")
        count += 1
    # 3. 20 Branching problems
    for spec in BRANCH_PROBLEMS:
        create_from_tuple(spec, BRANCH_DIR, "rẽ-nhánh")
        count += 1

    print(f" -> Đã tạo thành công {count} bài tập YAML chuẩn hóa trong seed_data/code_problems/!")

if __name__ == "__main__":
    main()
