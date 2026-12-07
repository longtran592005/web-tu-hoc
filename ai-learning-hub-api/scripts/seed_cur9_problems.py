"""Seed 16 comprehensive LeetCode-style code problems for CUR-9 Phase B.

Covers Python (basic, array, string, dict, recursion, dp), C (sum, prime, array reverse, binary search, kadane),
and SQL (SELECT, COUNT/GROUP BY, INNER JOIN, SUBQUERY, HAVING).
Each problem has >= 3 sample test cases with explanation and >= 5 hidden test cases with edge cases.
"""

import asyncio
import json
import os
import uuid
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

load_dotenv(".env")

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh")
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

PROBLEMS_DATA = [
    # ------------------- PYTHON -------------------
    {
        "slug": "py-two-sum",
        "title": "Tổng hai số nguyên (Two Sum)",
        "difficulty": "easy",
        "language": "python",
        "supported_languages": ["python", "javascript", "c"],
        "module_code": "FND-01",
        "week_number": 2,
        "topic_tags": ["mảng", "hash-table", "python", "tìm-kiếm"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Cho một mảng số nguyên `nums` và một số nguyên `target`. Hãy tìm vị trí (chỉ số 0-based) của hai số trong mảng sao cho tổng của chúng đúng bằng `target`.\n\nGiả định mỗi bộ dữ liệu vào luôn có duy nhất một lời giải và bạn không được sử dụng cùng một phần tử hai lần. Thứ tự hai chỉ số in ra theo thứ tự tăng dần cách nhau một dấu cách.",
        "constraints_md": "- 2 <= len(nums) <= 10^5\n- -10^9 <= nums[i] <= 10^9\n- -10^9 <= target <= 10^9\n- Luôn tồn tại đúng một đáp án hợp lệ.",
        "input_format": "Dòng 1: Các số nguyên của mảng cách nhau bởi khoảng trắng.\nDòng 2: Số nguyên target.",
        "output_format": "In ra hai chỉ số (0-based) cách nhau bởi một khoảng trắng.",
        "starter_code": {
            "python": "def solve(nums, target):\n    # Trả về danh sách gồm 2 chỉ số [index1, index2]\n    pass",
            "javascript": "function solve(input) {\n    // Code here\n}",
            "c": "#include <stdio.h>\n\nint main() {\n    // Code here\n    return 0;\n}"
        },
        "reference_solution": """def solve(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            return [seen[diff], i]
        seen[num] = i
    return []""",
        "editorial_md": "Sử dụng bảng băm (hash map / dict) để lưu giá trị phần tử đã duyệt và chỉ số của nó. Với mỗi phần tử x, ta kiểm tra target - x có trong bảng băm hay không với độ phức tạp O(1). Tổng độ phức tạp thời gian O(N), không gian O(N).",
        "test_cases": [
            {"ord": 1, "input": "2 7 11 15\n9", "expected": "0 1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "nums[0] + nums[1] = 2 + 7 = 9."},
            {"ord": 2, "input": "3 2 4\n6", "expected": "1 2", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "nums[1] + nums[2] = 2 + 4 = 6."},
            {"ord": 3, "input": "3 3\n6", "expected": "0 1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Hai phần tử giống nhau nums[0] + nums[1] = 6."},
            {"ord": 4, "input": "-3 4 3 90\n0", "expected": "0 2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Có số âm -3 + 3 = 0."},
            {"ord": 5, "input": "0 4 3 0\n0", "expected": "0 3", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Hai số 0 có tổng bằng 0."},
            {"ord": 6, "input": "1 5 8 10 14 20\n25", "expected": "1 5", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Phần tử ở giữa và cuối: 5 + 20 = 25."},
            {"ord": 7, "input": "-10 -5 1 2 7\n-15", "expected": "0 1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Cả hai số đều âm: -10 + -5 = -15."},
            {"ord": 8, "input": "1000000000 5 1000000000\n2000000000", "expected": "0 2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Giá trị số cực lớn."}
        ]
    },
    {
        "slug": "py-palindrome-str",
        "title": "Kiểm tra chuỗi đối xứng (Valid Palindrome)",
        "difficulty": "easy",
        "language": "python",
        "supported_languages": ["python", "javascript"],
        "module_code": "FND-01",
        "week_number": 3,
        "topic_tags": ["chuỗi", "two-pointers", "python"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Một chuỗi được gọi là đối xứng (palindrome) nếu đọc xuôi hay đọc ngược đều giống nhau, sau khi đã chuyển tất cả các chữ cái thành chữ thường và loại bỏ tất cả các ký tự không phải chữ cái và số.\n\nCho chuỗi `s`, trả về `true` nếu `s` là chuỗi đối xứng, ngược lại trả về `false`.",
        "constraints_md": "- 1 <= len(s) <= 2 * 10^5\n- Chuỗi s chỉ bao gồm các ký tự ASCII in được.",
        "input_format": "Một dòng duy nhất chứa chuỗi s.",
        "output_format": "In ra `true` hoặc `false`.",
        "starter_code": {
            "python": "def solve(s):\n    # Trả về True hoặc False\n    pass",
            "javascript": "function solve(input) {\n    // Trả về true hoặc false\n}"
        },
        "reference_solution": """def solve(s):
    cleaned = [c.lower() for c in str(s) if c.isalnum()]
    return cleaned == cleaned[::-1]""",
        "editorial_md": "Lọc bỏ ký tự không phải chữ cái/chữ số bằng `isalnum()`, chuyển về chữ thường bằng `.lower()`, rồi so sánh chuỗi với chuỗi đảo ngược.",
        "test_cases": [
            {"ord": 1, "input": "A man, a plan, a canal: Panama", "expected": "true", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "\"amanaplanacanalpanama\" là đối xứng."},
            {"ord": 2, "input": "race a car", "expected": "false", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "\"raceacar\" không đối xứng."},
            {"ord": 3, "input": " ", "expected": "true", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Chuỗi rỗng sau khi loại bỏ ký tự không phải chữ số vẫn là chuỗi đối xứng."},
            {"ord": 4, "input": "0P", "expected": "false", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "\"0p\" không đối xứng."},
            {"ord": 5, "input": "a", "expected": "true", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Một ký tự luôn đối xứng."},
            {"ord": 6, "input": "ab_a", "expected": "true", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Ký tự gạch dưới bị loại bỏ, còn lại \"aba\"."},
            {"ord": 7, "input": "12321", "expected": "true", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Dãy số đối xứng."},
            {"ord": 8, "input": "123456", "expected": "false", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Dãy số không đối xứng."}
        ]
    },
    {
        "slug": "py-valid-parentheses",
        "title": "Kiểm tra dấu ngoặc hợp lệ (Valid Parentheses)",
        "difficulty": "easy",
        "language": "python",
        "supported_languages": ["python", "javascript"],
        "module_code": "FND-03",
        "week_number": 2,
        "topic_tags": ["ngăn-xếp", "stack", "chuỗi"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Cho một chuỗi `s` chỉ chứa các ký tự `'('`, `')'`, `'{'`, `'}'`, `'['` và `']'`. Hãy xác định chuỗi dấu ngoặc có hợp lệ hay không.\n\nChuỗi hợp lệ khi:\n1. Các dấu mở ngoặc phải được đóng bởi cùng loại dấu ngoặc.\n2. Các dấu mở ngoặc phải được đóng theo đúng thứ tự.",
        "constraints_md": "- 1 <= len(s) <= 10^4\n- s chỉ gồm các ký tự '()[]{}'.",
        "input_format": "Một dòng chứa chuỗi dấu ngoặc s.",
        "output_format": "In ra `true` hoặc `false`.",
        "starter_code": {
            "python": "def solve(s):\n    # Trả về True hoặc False\n    pass",
            "javascript": "function solve(input) {\n    // Code here\n}"
        },
        "reference_solution": """def solve(s):
    stack = []
    mapping = {')': '(', '}': '{', ']': '['}
    for char in str(s).strip():
        if char in mapping:
            top_element = stack.pop() if stack else '#'
            if mapping[char] != top_element:
                return False
        else:
            stack.append(char)
    return not stack""",
        "editorial_md": "Sử dụng cấu trúc dữ liệu Ngăn xếp (Stack). Gặp dấu mở ngoặc thì push vào stack; gặp dấu đóng thì pop và kiểm tra khớp loại.",
        "test_cases": [
            {"ord": 1, "input": "()", "expected": "true", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Đôi ngoặc tròn hợp lệ."},
            {"ord": 2, "input": "()[]{}", "expected": "true", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Các cặp ngoặc liên tiếp hợp lệ."},
            {"ord": 3, "input": "(]", "expected": "false", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Khác loại ngoặc."},
            {"ord": 4, "input": "([)]", "expected": "false", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Đóng sai thứ tự lồng nhau."},
            {"ord": 5, "input": "{[]}", "expected": "true", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Ngoặc lồng nhau hợp lệ."},
            {"ord": 6, "input": "]", "expected": "false", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Chỉ có ngoặc đóng."},
            {"ord": 7, "input": "(", "expected": "false", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Chỉ có ngoặc mở."},
            {"ord": 8, "input": "(((((())))))", "expected": "true", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Lồng nhau nhiều tầng."}
        ]
    },
    {
        "slug": "py-merge-sorted-lists",
        "title": "Hợp nhất hai dãy đã sắp xếp (Merge Sorted Lists)",
        "difficulty": "medium",
        "language": "python",
        "supported_languages": ["python", "c"],
        "module_code": "FND-03",
        "week_number": 1,
        "topic_tags": ["mảng", "two-pointers", "sắp-xếp"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Cho hai danh sách số nguyên `list1` và `list2` đã được sắp xếp theo thứ tự không giảm (tăng dần). Hãy hợp nhất hai danh sách thành một danh sách mới cũng được sắp xếp theo thứ tự không giảm.",
        "constraints_md": "- 0 <= len(list1), len(list2) <= 10^4\n- -10^6 <= phần tử <= 10^6",
        "input_format": "Dòng 1: Các số của list1 cách nhau bởi dấu cách (nếu rỗng thì là dòng trống).\nDòng 2: Các số của list2 cách nhau bởi dấu cách (nếu rỗng thì là dòng trống).",
        "output_format": "In ra danh sách sau khi hợp nhất cách nhau bởi dấu cách.",
        "starter_code": {
            "python": "def solve(list1, list2):\n    # Trả về list số nguyên sau khi hợp nhất\n    pass",
            "c": "#include <stdio.h>\n\nint main() {\n    return 0;\n}"
        },
        "reference_solution": """def solve(list1, list2):
    if isinstance(list1, str):
        l1 = [int(x) for x in list1.split()] if list1.strip() else []
    else:
        l1 = list1 or []
    if isinstance(list2, str):
        l2 = [int(x) for x in list2.split()] if list2.strip() else []
    else:
        l2 = list2 or []
    i, j = 0, 0
    res = []
    while i < len(l1) and j < len(l2):
        if l1[i] <= l2[j]:
            res.append(l1[i])
            i += 1
        else:
            res.append(l2[j])
            j += 1
    res.extend(l1[i:])
    res.extend(l2[j:])
    return res""",
        "editorial_md": "Dùng kỹ thuật hai con trỏ so sánh lần lượt các phần tử ở đầu hai danh sách để chèn phần tử nhỏ hơn vào kết quả với thời gian O(N+M).",
        "test_cases": [
            {"ord": 1, "input": "1 2 4\n1 3 4", "expected": "1 1 2 3 4 4", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Hợp nhất 2 dãy chuẩn."},
            {"ord": 2, "input": "\n0", "expected": "0", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Dãy thứ nhất rỗng."},
            {"ord": 3, "input": "5 10 15\n1 2 3", "expected": "1 2 3 5 10 15", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Dãy 2 hoàn toàn nhỏ hơn dãy 1."},
            {"ord": 4, "input": "-10 -5 0\n-7 -3 2", "expected": "-10 -7 -5 -3 0 2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Bao gồm số âm."},
            {"ord": 5, "input": "1\n2", "expected": "1 2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mỗi dãy chỉ có 1 phần tử."},
            {"ord": 6, "input": "1 3 5 7 9\n2 4 6 8 10", "expected": "1 2 3 4 5 6 7 8 9 10", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Chẵn lẻ xen kẽ."},
            {"ord": 7, "input": "100\n", "expected": "100", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Dãy 2 rỗng."},
            {"ord": 8, "input": "-5 -5\n-5 -5", "expected": "-5 -5 -5 -5", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Tất cả phần tử bằng nhau."}
        ]
    },
    {
        "slug": "py-fibonacci-dp",
        "title": "Số Fibonacci thứ N (Fibonacci with DP)",
        "difficulty": "medium",
        "language": "python",
        "supported_languages": ["python", "c"],
        "module_code": "FND-03",
        "week_number": 4,
        "topic_tags": ["quy-hoạch-động", "dp", "toán-học"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Dãy số Fibonacci được định nghĩa: F(0) = 0, F(1) = 1, và F(N) = F(N - 1) + F(N - 2) với N >= 2.\nCho số nguyên N, hãy tính giá trị của F(N).",
        "constraints_md": "- 0 <= N <= 50",
        "input_format": "Một dòng duy nhất chứa số nguyên N.",
        "output_format": "In ra giá trị F(N).",
        "starter_code": {
            "python": "def solve(n):\n    # Trả về số nguyên F(N)\n    pass",
            "c": "#include <stdio.h>\n\nint main() {\n    return 0;\n}"
        },
        "reference_solution": """def solve(n):
    num = int(n)
    if num <= 0:
        return 0
    if num == 1:
        return 1
    a, b = 0, 1
    for _ in range(2, num + 1):
        a, b = b, a + b
    return b""",
        "editorial_md": "Áp dụng quy hoạch động với 2 biến lưu trạng thái f(i-1) và f(i-2) để đạt độ phức tạp O(N) thời gian và O(1) không gian.",
        "test_cases": [
            {"ord": 1, "input": "2", "expected": "1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "F(2) = F(1) + F(0) = 1 + 0 = 1."},
            {"ord": 2, "input": "3", "expected": "2", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "F(3) = F(2) + F(1) = 1 + 1 = 2."},
            {"ord": 3, "input": "4", "expected": "3", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "F(4) = F(3) + F(2) = 2 + 1 = 3."},
            {"ord": 4, "input": "0", "expected": "0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "F(0) = 0."},
            {"ord": 5, "input": "1", "expected": "1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "F(1) = 1."},
            {"ord": 6, "input": "10", "expected": "55", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "F(10) = 55."},
            {"ord": 7, "input": "20", "expected": "6765", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "F(20) = 6765."},
            {"ord": 8, "input": "40", "expected": "102334155", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "F(40) = 102334155."}
        ]
    },
    {
        "slug": "py-coin-change",
        "title": "Đổi tiền xu tối ưu (Coin Change)",
        "difficulty": "medium",
        "language": "python",
        "supported_languages": ["python", "c"],
        "module_code": "FND-03",
        "week_number": 5,
        "topic_tags": ["quy-hoạch-động", "dp", "tối-ưu"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 256,
        "statement_md": "Cho danh sách các mệnh giá đồng xu `coins` và một số nguyên `amount` đại diện cho tổng số tiền cần đổi. Hãy tìm số lượng đồng xu ít nhất để tạo thành đúng số tiền `amount`. Nếu số tiền đó không thể tạo thành từ bất kỳ cách kết hợp nào của các đồng xu, trả về `-1`.\n\nBạn có thể giả định rằng bạn có số lượng vô hạn của mỗi loại mệnh giá đồng xu.",
        "constraints_md": "- 1 <= len(coins) <= 12\n- 1 <= coins[i] <= 2^31 - 1\n- 0 <= amount <= 10^4",
        "input_format": "Dòng 1: Các mệnh giá đồng xu cách nhau bởi khoảng trắng.\nDòng 2: Số nguyên amount.",
        "output_format": "In ra số đồng xu ít nhất hoặc -1.",
        "starter_code": {
            "python": "def solve(coins, amount):\n    # Trả về số lượng đồng xu ít nhất hoặc -1\n    pass",
            "c": "#include <stdio.h>\n\nint main() {\n    return 0;\n}"
        },
        "reference_solution": """def solve(coins, amount):
    if isinstance(coins, str):
        c_list = [int(x) for x in coins.split()]
    else:
        c_list = coins
    amt = int(amount)
    if amt == 0:
        return 0
    dp = [float('inf')] * (amt + 1)
    dp[0] = 0
    for i in range(1, amt + 1):
        for c in c_list:
            if i >= c:
                dp[i] = min(dp[i], dp[i - c] + 1)
    return dp[amt] if dp[amt] != float('inf') else -1""",
        "editorial_md": "Quy hoạch động ba lô không giới hạn: dp[i] là số đồng xu ít nhất tạo thành i. dp[i] = min(dp[i], dp[i-c] + 1).",
        "test_cases": [
            {"ord": 1, "input": "1 2 5\n11", "expected": "3", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "11 = 5 + 5 + 1 (3 đồng)."},
            {"ord": 2, "input": "2\n3", "expected": "-1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Không thể đổi 3 từ đồng 2."},
            {"ord": 3, "input": "1\n0", "expected": "0", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "amount = 0 cần 0 đồng xu."},
            {"ord": 4, "input": "1\n2", "expected": "2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "2 = 1 + 1 (2 đồng)."},
            {"ord": 5, "input": "2 5 10 1\n27", "expected": "4", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "27 = 10 + 10 + 5 + 2 (4 đồng)."},
            {"ord": 6, "input": "186 419 83 408\n6249", "expected": "20", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Test case giá trị lớn."},
            {"ord": 7, "input": "3 7\n5", "expected": "-1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Không thể đổi 5 từ các đồng 3 và 7."},
            {"ord": 8, "input": "4 5\n13", "expected": "3", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "13 = 5 + 4 + 4 (3 đồng)."}
        ]
    },

    # ------------------- C / C++ -------------------
    {
        "slug": "c-sum-of-integers",
        "title": "Tính tổng hai số nguyên lớn (Sum of Integers)",
        "difficulty": "easy",
        "language": "c",
        "supported_languages": ["c", "cpp", "python"],
        "module_code": "FND-02",
        "week_number": 1,
        "topic_tags": ["c", "toán-tử", "cơ-bản"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Viết chương trình nhập vào hai số nguyên `a` và `b` (có thể vượt quá phạm vi kiểu int 32-bit). Hãy tính và in ra tổng `a + b`.",
        "constraints_md": "- -10^14 <= a, b <= 10^14",
        "input_format": "Một dòng duy nhất chứa hai số nguyên a và b cách nhau bởi khoảng trắng.",
        "output_format": "In ra tổng a + b trên một dòng.",
        "starter_code": {
            "c": "#include <stdio.h>\n\nint main() {\n    long long a, b;\n    // Nhập a, b và in ra tổng\n    return 0;\n}",
            "python": "import sys\n# Đọc và in tổng a + b\n"
        },
        "reference_solution": """#include <stdio.h>

int main() {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) == 2) {
        printf("%lld\\n", a + b);
    }
    return 0;
}""",
        "editorial_md": "Sử dụng kiểu dữ liệu `long long` trong C để tránh tràn số 32-bit khi a, b lên tới 10^14.",
        "test_cases": [
            {"ord": 1, "input": "5 10", "expected": "15", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "5 + 10 = 15."},
            {"ord": 2, "input": "100 250", "expected": "350", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "100 + 250 = 350."},
            {"ord": 3, "input": "-5 5", "expected": "0", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Số âm và dương bù trừ: -5 + 5 = 0."},
            {"ord": 4, "input": "0 0", "expected": "0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Hai số 0."},
            {"ord": 5, "input": "-1000 -2000", "expected": "-3000", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Hai số âm."},
            {"ord": 6, "input": "1000000000000 2000000000000", "expected": "3000000000000", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Số 64-bit lớn."},
            {"ord": 7, "input": "-99999999999999 99999999999999", "expected": "0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Giá trị cực trị bù trừ."},
            {"ord": 8, "input": "123456789 -987654321", "expected": "-864197532", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Tổng số âm."}
        ]
    },
    {
        "slug": "c-prime-check",
        "title": "Kiểm tra số nguyên tố (Prime Number Check)",
        "difficulty": "easy",
        "language": "c",
        "supported_languages": ["c", "python"],
        "module_code": "FND-02",
        "week_number": 2,
        "topic_tags": ["c", "vòng-lặp", "toán-học"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Viết chương trình kiểm tra xem một số nguyên dương $N$ có phải là số nguyên tố hay không. In ra `YES` nếu là số nguyên tố, ngược lại in `NO`.",
        "constraints_md": "- 1 <= N <= 10^9",
        "input_format": "Một dòng duy nhất chứa số nguyên N.",
        "output_format": "In ra `YES` hoặc `NO`.",
        "starter_code": {
            "c": "#include <stdio.h>\n#include <stdbool.h>\n\nint main() {\n    int n;\n    scanf(\"%d\", &n);\n    // Code here\n    return 0;\n}"
        },
        "reference_solution": """#include <stdio.h>
#include <stdbool.h>

int main() {
    long long n;
    if (scanf("%lld", &n) != 1) return 0;
    if (n < 2) {
        printf("NO\\n");
        return 0;
    }
    for (long long i = 2; i * i <= n; i++) {
        if (n % i == 0) {
            printf("NO\\n");
            return 0;
        }
    }
    printf("YES\\n");
    return 0;
}""",
        "editorial_md": "Duyệt từ 2 đến căn bậc hai của N. Nếu có ước số thì kết luận NO, ngược lại là YES. Thời gian O(sqrt(N)).",
        "test_cases": [
            {"ord": 1, "input": "2", "expected": "YES", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "2 là số nguyên tố chẵn duy nhất."},
            {"ord": 2, "input": "4", "expected": "NO", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "4 chia hết cho 2."},
            {"ord": 3, "input": "17", "expected": "YES", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "17 là số nguyên tố."},
            {"ord": 4, "input": "1", "expected": "NO", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "1 không phải số nguyên tố."},
            {"ord": 5, "input": "999999937", "expected": "YES", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Số nguyên tố lớn."},
            {"ord": 6, "input": "1000000000", "expected": "NO", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Hợp số lớn."},
            {"ord": 7, "input": "3", "expected": "YES", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "3 là số nguyên tố lẻ nhỏ nhất."},
            {"ord": 8, "input": "9", "expected": "NO", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Chính phương 3^2."}
        ]
    },
    {
        "slug": "c-reverse-array",
        "title": "Đảo ngược mảng tại chỗ (Reverse Array In-Place)",
        "difficulty": "medium",
        "language": "c",
        "supported_languages": ["c", "python"],
        "module_code": "FND-02",
        "week_number": 3,
        "topic_tags": ["c", "con-trỏ", "mảng"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho một mảng gồm $N$ số nguyên. Hãy đảo ngược thứ tự các phần tử trong mảng và in ra mảng sau khi đảo ngược.",
        "constraints_md": "- 1 <= N <= 10^5\n- -10^9 <= phần tử <= 10^9",
        "input_format": "Dòng 1: Số nguyên N.\nDòng 2: N số nguyên cách nhau bởi dấu cách.",
        "output_format": "In ra N số nguyên sau khi đảo ngược cách nhau bởi dấu cách.",
        "starter_code": {
            "c": "#include <stdio.h>\n\nint main() {\n    int n;\n    scanf(\"%d\", &n);\n    // Đảo ngược mảng\n    return 0;\n}"
        },
        "reference_solution": """#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    long long *arr = (long long*)malloc(n * sizeof(long long));
    for (int i = 0; i < n; i++) {
        scanf("%lld", &arr[i]);
    }
    for (int i = 0; i < n / 2; i++) {
        long long temp = arr[i];
        arr[i] = arr[n - 1 - i];
        arr[n - 1 - i] = temp;
    }
    for (int i = 0; i < n; i++) {
        printf("%lld%s", arr[i], (i == n - 1) ? "" : " ");
    }
    printf("\\n");
    free(arr);
    return 0;
}""",
        "editorial_md": "Sử dụng con trỏ hoặc chỉ số hoán đổi arr[i] và arr[n-1-i] từ 0 đến n/2.",
        "test_cases": [
            {"ord": 1, "input": "5\n1 2 3 4 5", "expected": "5 4 3 2 1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Đảo mảng lẻ."},
            {"ord": 2, "input": "4\n10 20 30 40", "expected": "40 30 20 10", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Đảo mảng chẵn."},
            {"ord": 3, "input": "1\n99", "expected": "99", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Mảng 1 phần tử."},
            {"ord": 4, "input": "2\n1 2", "expected": "2 1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng 2 phần tử."},
            {"ord": 5, "input": "6\n-1 -2 -3 -4 -5 -6", "expected": "-6 -5 -4 -3 -2 -1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng số âm."},
            {"ord": 6, "input": "3\n0 0 0", "expected": "0 0 0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng toàn số 0."},
            {"ord": 7, "input": "7\n1 1 1 1 1 1 1", "expected": "1 1 1 1 1 1 1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng phần tử đồng nhất."},
            {"ord": 8, "input": "5\n1000000000 2 3 4 -1000000000", "expected": "-1000000000 4 3 2 1000000000", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Giá trị cực đại và cực tiểu."}
        ]
    },
    {
        "slug": "c-binary-search",
        "title": "Tìm kiếm nhị phân (Binary Search)",
        "difficulty": "medium",
        "language": "c",
        "supported_languages": ["c", "python"],
        "module_code": "FND-02",
        "week_number": 4,
        "topic_tags": ["c", "tìm-kiếm", "nhị-phân"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho một mảng gồm $N$ số nguyên đã sắp xếp theo thứ tự tăng dần và một số nguyên $X$. Hãy tìm vị trí (chỉ số 0-based) của phần tử $X$ trong mảng bằng thuật toán Tìm kiếm nhị phân. Nếu không tìm thấy, in ra `-1`.",
        "constraints_md": "- 1 <= N <= 10^5\n- -10^9 <= phần tử, X <= 10^9",
        "input_format": "Dòng 1: Hai số nguyên N và X cách nhau bởi khoảng trắng.\nDòng 2: N số nguyên đã sắp xếp cách nhau bởi khoảng trắng.",
        "output_format": "In ra chỉ số 0-based tìm thấy hoặc -1.",
        "starter_code": {
            "c": "#include <stdio.h>\n\nint main() {\n    int n, x;\n    scanf(\"%d %d\", &n, &x);\n    // Binary search\n    return 0;\n}"
        },
        "reference_solution": """#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;
    long long x;
    if (scanf("%d %lld", &n, &x) != 2) return 0;
    long long *arr = (long long*)malloc(n * sizeof(long long));
    for (int i = 0; i < n; i++) {
        scanf("%lld", &arr[i]);
    }
    int left = 0, right = n - 1;
    int ans = -1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (arr[mid] == x) {
            ans = mid;
            break;
        } else if (arr[mid] < x) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }
    printf("%d\\n", ans);
    free(arr);
    return 0;
}""",
        "editorial_md": "Thuật toán tìm kiếm nhị phân chia đôi khoảng tìm kiếm [left, right] sau mỗi bước, đạt độ phức tạp thời gian O(log N).",
        "test_cases": [
            {"ord": 1, "input": "5 3\n1 2 3 4 5", "expected": "2", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Phần tử 3 ở vị trí chỉ số 2."},
            {"ord": 2, "input": "5 6\n1 2 3 4 5", "expected": "-1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "6 không có trong mảng."},
            {"ord": 3, "input": "1 10\n10", "expected": "0", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Mảng 1 phần tử tìm thấy ở chỉ số 0."},
            {"ord": 4, "input": "4 1\n1 3 5 7", "expected": "0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Phần tử ở đầu mảng."},
            {"ord": 5, "input": "4 7\n1 3 5 7", "expected": "3", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Phần tử ở cuối mảng."},
            {"ord": 6, "input": "6 -2\n-10 -5 -2 0 4 8", "expected": "2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Tìm số âm."},
            {"ord": 7, "input": "6 99\n-10 -5 -2 0 4 8", "expected": "-1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Số lớn hơn toàn bộ mảng."},
            {"ord": 8, "input": "5 0\n-5 -3 0 2 4", "expected": "2", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Tìm số 0."}
        ]
    },
    {
        "slug": "c-max-subarray-sum",
        "title": "Đoạn con có tổng lớn nhất (Kadane Algorithm)",
        "difficulty": "medium",
        "language": "c",
        "supported_languages": ["c", "python"],
        "module_code": "FND-02",
        "week_number": 5,
        "topic_tags": ["c", "quy-hoạch-động", "kadane"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho một mảng gồm $N$ số nguyên. Hãy tìm một đoạn con liên tiếp có ít nhất một phần tử sao cho tổng các phần tử trong đoạn con là lớn nhất.",
        "constraints_md": "- 1 <= N <= 10^5\n- -10^4 <= phần tử <= 10^4",
        "input_format": "Dòng 1: Số nguyên N.\nDòng 2: N số nguyên cách nhau bởi dấu cách.",
        "output_format": "In ra tổng lớn nhất tìm được.",
        "starter_code": {
            "c": "#include <stdio.h>\n\nint main() {\n    // Kadane implementation\n    return 0;\n}"
        },
        "reference_solution": """#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    long long current_sum = 0;
    long long max_sum = -1000000000000LL;
    for (int i = 0; i < n; i++) {
        long long val;
        scanf("%lld", &val);
        if (i == 0) {
            current_sum = val;
            max_sum = val;
        } else {
            current_sum = (current_sum + val > val) ? current_sum + val : val;
            if (current_sum > max_sum) {
                max_sum = current_sum;
            }
        }
    }
    printf("%lld\\n", max_sum);
    return 0;
}""",
        "editorial_md": "Áp dụng thuật toán Kadane: current_sum = max(val, current_sum + val), cập nhật max_sum sau mỗi phần tử. Độ phức tạp thời gian O(N).",
        "test_cases": [
            {"ord": 1, "input": "9\n-2 1 -3 4 -1 2 1 -5 4", "expected": "6", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Đoạn [4, -1, 2, 1] có tổng bằng 6."},
            {"ord": 2, "input": "1\n1", "expected": "1", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Mảng 1 phần tử."},
            {"ord": 3, "input": "5\n5 4 -1 7 8", "expected": "23", "is_sample": True, "is_hidden": False, "weight": 1.0, "explanation": "Toàn bộ đoạn có tổng 23."},
            {"ord": 4, "input": "3\n-3 -2 -1", "expected": "-1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng toàn số âm, phần tử lớn nhất là -1."},
            {"ord": 5, "input": "4\n-1 -2 -3 -4", "expected": "-1", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Đoạn con đơn -1."},
            {"ord": 6, "input": "5\n0 0 0 0 0", "expected": "0", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Mảng toàn số 0."},
            {"ord": 7, "input": "6\n10 -20 30 -5 40 -100", "expected": "65", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Đoạn [30, -5, 40] có tổng 65."},
            {"ord": 8, "input": "2\n100 -50", "expected": "100", "is_sample": False, "is_hidden": True, "weight": 1.0, "explanation": "Đoạn chỉ lấy phần tử 100."}
        ]
    },

    # ------------------- SQL -------------------
    {
        "slug": "sql-select-all-students",
        "title": "Lọc sinh viên giỏi (Filter Top GPA Students)",
        "difficulty": "easy",
        "language": "sql",
        "supported_languages": ["sql"],
        "module_code": "FND-05",
        "week_number": 1,
        "topic_tags": ["sql", "select", "where", "order-by"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho bảng `students` lưu trữ thông tin sinh viên:\n```sql\nCREATE TABLE students (\n    id INT PRIMARY KEY,\n    student_code VARCHAR(20),\n    full_name VARCHAR(100),\n    gpa DOUBLE PRECISION\n);\n```\n\nHãy viết câu lệnh SQL lấy ra mã sinh viên (`student_code`) và họ tên (`full_name`) của những sinh viên có `gpa >= 8.0`. Kết quả cần được sắp xếp theo `student_code` tăng dần.",
        "constraints_md": "- Bảng students có ít nhất 1 bản ghi.",
        "input_format": "Truy vấn trên bảng students trong cơ sở dữ liệu SQLite/PostgreSQL.",
        "output_format": "Các dòng chứa: `student_code | full_name`",
        "starter_code": {
            "sql": "-- Lấy mã sinh viên (student_code) và họ tên (full_name) có gpa >= 8.0\n-- Sắp xếp theo student_code tăng dần\nSELECT \n"
        },
        "reference_solution": "SELECT student_code, full_name FROM students WHERE gpa >= 8.0 ORDER BY student_code ASC;",
        "editorial_md": "Sử dụng mệnh đề WHERE gpa >= 8.0 kết hợp ORDER BY student_code ASC.",
        "test_cases": [
            {
                "ord": 1,
                "input": "",
                "expected": "SV01 | Nguyen Van A\nSV03 | Le Thi C",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Sinh viên SV01 (8.5) và SV03 (8.0) đạt yêu cầu.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV01', 'Nguyen Van A', 8.5), (2, 'SV02', 'Tran Thi B', 7.2), (3, 'SV03', 'Le Thi C', 8.0);"
            },
            {
                "ord": 2,
                "input": "",
                "expected": "SV04 | Pham Van D",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Chỉ có SV04 đạt 9.1.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV04', 'Pham Van D', 9.1), (2, 'SV05', 'Hoang Van E', 6.5);"
            },
            {
                "ord": 3,
                "input": "",
                "expected": "",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Không có sinh viên nào gpa >= 8.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV06', 'Vu Thi F', 7.9), (2, 'SV07', 'Dang Van G', 5.0);"
            },
            {
                "ord": 4,
                "input": "",
                "expected": "SV10 | Student X\nSV20 | Student Y",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Sắp xếp mã SV tăng dần.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV20', 'Student Y', 8.0), (2, 'SV10', 'Student X', 8.5);"
            },
            {
                "ord": 5,
                "input": "",
                "expected": "SV99 | Perfect Student",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm tuyệt đối 10.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV99', 'Perfect Student', 10.0);"
            },
            {
                "ord": 6,
                "input": "",
                "expected": "S01 | Exact Eight",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Biên điểm đúng 8.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S01', 'Exact Eight', 8.0);"
            },
            {
                "ord": 7,
                "input": "",
                "expected": "",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm sát biên dưới 7.99.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S02', 'Almost Eight', 7.99);"
            },
            {
                "ord": 8,
                "input": "",
                "expected": "A01 | Alice\nB02 | Bob\nC03 | Charlie",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Nhiều sinh viên đạt điều kiện.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'C03', 'Charlie', 8.2), (2, 'A01', 'Alice', 9.0), (3, 'B02', 'Bob', 8.8), (4, 'D04', 'David', 7.5);"
            }
        ]
    },
    {
        "slug": "sql-count-courses-per-dept",
        "title": "Thống kê số học phần theo khoa (Courses Per Department)",
        "difficulty": "easy",
        "language": "sql",
        "supported_languages": ["sql"],
        "module_code": "FND-05",
        "week_number": 2,
        "topic_tags": ["sql", "group-by", "count", "aggregate"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho bảng `courses` chứa danh sách học phần:\n```sql\nCREATE TABLE courses (\n    id INT PRIMARY KEY,\n    course_code VARCHAR(20),\n    course_name VARCHAR(100),\n    department_name VARCHAR(100)\n);\n```\n\nHãy viết truy vấn đếm số lượng học phần thuộc từng khoa (`department_name`).\nKết quả hiển thị: `department_name`, `course_count`.\nSắp xếp kết quả giảm dần theo số lượng học phần (`course_count DESC`), nếu cùng số lượng thì sắp xếp theo tên khoa tăng dần (`department_name ASC`).",
        "constraints_md": "- Mỗi khoa có ít nhất 1 học phần.",
        "input_format": "Bảng courses có dữ liệu học phần.",
        "output_format": "Các dòng: `department_name | course_count`",
        "starter_code": {
            "sql": "-- Viết truy vấn đếm số học phần theo khoa\nSELECT \n"
        },
        "reference_solution": "SELECT department_name, COUNT(*) AS course_count FROM courses GROUP BY department_name ORDER BY course_count DESC, department_name ASC;",
        "editorial_md": "Dùng GROUP BY department_name và COUNT(*) kết hợp ORDER BY.",
        "test_cases": [
            {
                "ord": 1,
                "input": "",
                "expected": "Khoa CNTT | 3\nKhoa Kinh te | 1",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Khoa CNTT có 3 môn, Kinh tế có 1 môn.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'CS101', 'Nhap mon', 'Khoa CNTT'), (2, 'CS102', 'Cau truc du lieu', 'Khoa CNTT'), (3, 'CS103', 'He dieu hanh', 'Khoa CNTT'), (4, 'EC101', 'Kinh te hoc', 'Khoa Kinh te');"
            },
            {
                "ord": 2,
                "input": "",
                "expected": "Khoa Co khi | 2\nKhoa Dien tu | 2",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Cùng 2 môn, sắp xếp theo tên khoa ASC.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'ME01', 'Ve ky thuat', 'Khoa Co khi'), (2, 'ME02', 'Co ly thuyet', 'Khoa Co khi'), (3, 'EE01', 'Mach dien', 'Khoa Dien tu'), (4, 'EE02', 'Vi dieu khien', 'Khoa Dien tu');"
            },
            {
                "ord": 3,
                "input": "",
                "expected": "Khoa Luat | 1",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Một khoa duy nhất.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'LAW01', 'Luat dai cuong', 'Khoa Luat');"
            },
            {
                "ord": 4,
                "input": "",
                "expected": "Khoa A | 4\nKhoa B | 2\nKhoa C | 1",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Nhiều khoa khác nhau về số môn.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'A1', 'M1', 'Khoa A'), (2, 'A2', 'M2', 'Khoa A'), (3, 'A3', 'M3', 'Khoa A'), (4, 'A4', 'M4', 'Khoa A'), (5, 'B1', 'M5', 'Khoa B'), (6, 'B2', 'M6', 'Khoa B'), (7, 'C1', 'M7', 'Khoa C');"
            },
            {
                "ord": 5,
                "input": "",
                "expected": "Khoa X | 1\nKhoa Y | 1\nKhoa Z | 1",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Mỗi khoa 1 môn, sắp xếp tên khoa A-Z.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'Z1', 'M1', 'Khoa Z'), (2, 'X1', 'M2', 'Khoa X'), (3, 'Y1', 'M3', 'Khoa Y');"
            },
            {
                "ord": 6,
                "input": "",
                "expected": "Toan Tin | 5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Toàn bộ môn thuộc 1 khoa.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'T1', 'Giai tich', 'Toan Tin'), (2, 'T2', 'Dai so', 'Toan Tin'), (3, 'T3', 'Xac suat', 'Toan Tin'), (4, 'T4', 'Toi uu', 'Toan Tin'), (5, 'T5', 'Hinh hoc', 'Toan Tin');"
            },
            {
                "ord": 7,
                "input": "",
                "expected": "Khoa K | 3\nKhoa M | 2",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Thứ tự giảm dần.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'M1', 'Mon 1', 'Khoa M'), (2, 'K1', 'Mon 2', 'Khoa K'), (3, 'K2', 'Mon 3', 'Khoa K'), (4, 'K3', 'Mon 4', 'Khoa K'), (5, 'M2', 'Mon 5', 'Khoa M');"
            },
            {
                "ord": 8,
                "input": "",
                "expected": "Dept 1 | 2\nDept 2 | 2\nDept 3 | 1",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Trường hợp có nhóm bằng nhau và khác nhau.",
                "sql_setup": "CREATE TABLE courses (id INT, course_code TEXT, course_name TEXT, department_name TEXT); INSERT INTO courses VALUES (1, 'D1', 'C1', 'Dept 1'), (2, 'D2', 'C2', 'Dept 1'), (3, 'D3', 'C3', 'Dept 2'), (4, 'D4', 'C4', 'Dept 2'), (5, 'D5', 'C5', 'Dept 3');"
            }
        ]
    },
    {
        "slug": "sql-inner-join-enrollment",
        "title": "Kết nối bảng sinh viên và điểm thi (Inner Join Enrollment)",
        "difficulty": "medium",
        "language": "sql",
        "supported_languages": ["sql"],
        "module_code": "FND-05",
        "week_number": 3,
        "topic_tags": ["sql", "join", "inner-join"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho hai bảng `students` và `enrollments`:\n```sql\nCREATE TABLE students (\n    id INT PRIMARY KEY,\n    full_name VARCHAR(100)\n);\nCREATE TABLE enrollments (\n    id INT PRIMARY KEY,\n    student_id INT,\n    course_name VARCHAR(100),\n    score DOUBLE PRECISION\n);\n```\n\nHãy viết truy vấn lấy danh sách họ tên sinh viên (`full_name`), tên môn học (`course_name`) và điểm (`score`) của những lượt đăng ký có `score >= 8.5`. Sắp xếp giảm dần theo điểm (`score DESC`), nếu điểm bằng nhau thì sắp xếp theo họ tên sinh viên (`full_name ASC`).",
        "constraints_md": "- Điểm score nằm trong khoảng 0.0 đến 10.0.",
        "input_format": "Hai bảng students và enrollments.",
        "output_format": "Các dòng: `full_name | course_name | score`",
        "starter_code": {
            "sql": "-- Viết truy vấn kết nối 2 bảng với score >= 8.5\nSELECT \n"
        },
        "reference_solution": "SELECT s.full_name, e.course_name, e.score FROM enrollments e JOIN students s ON e.student_id = s.id WHERE e.score >= 8.5 ORDER BY e.score DESC, s.full_name ASC;",
        "editorial_md": "Sử dụng INNER JOIN giữa enrollments và students qua khóa ngoại student_id = students.id, lọc score >= 8.5 và sắp xếp ORDER BY e.score DESC, s.full_name ASC.",
        "test_cases": [
            {
                "ord": 1,
                "input": "",
                "expected": "Nguyen Van A | CSDL | 9.0\nTran Thi B | Lap trinh C | 8.5",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Hai lượt thi đạt điểm >= 8.5.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Nguyen Van A'), (2, 'Tran Thi B'), (3, 'Le Van C'); INSERT INTO enrollments VALUES (1, 1, 'CSDL', 9.0), (2, 2, 'Lap trinh C', 8.5), (3, 3, 'Mang may tinh', 7.0);"
            },
            {
                "ord": 2,
                "input": "",
                "expected": "Alice | AI | 10.0\nBob | Web | 10.0",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Cùng điểm 10.0, sắp xếp theo tên Alice trước Bob.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Bob'), (2, 'Alice'); INSERT INTO enrollments VALUES (1, 1, 'Web', 10.0), (2, 2, 'AI', 10.0);"
            },
            {
                "ord": 3,
                "input": "",
                "expected": "",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Không ai đạt 8.5.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'David'); INSERT INTO enrollments VALUES (1, 1, 'Math', 8.4);"
            },
            {
                "ord": 4,
                "input": "",
                "expected": "SV A | Toan | 9.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Một kết quả đạt.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'SV A'), (2, 'SV B'); INSERT INTO enrollments VALUES (1, 1, 'Toan', 9.5), (2, 2, 'Ly', 6.0);"
            },
            {
                "ord": 5,
                "input": "",
                "expected": "Alex | Java | 9.2\nCharlie | Python | 8.8\nDavid | C++ | 8.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "3 kết quả sắp xếp giảm dần theo điểm.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Alex'), (2, 'David'), (3, 'Charlie'); INSERT INTO enrollments VALUES (1, 1, 'Java', 9.2), (2, 2, 'C++', 8.5), (3, 3, 'Python', 8.8);"
            },
            {
                "ord": 6,
                "input": "",
                "expected": "Exact Score | Python | 8.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm đúng 8.5.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Exact Score'); INSERT INTO enrollments VALUES (1, 1, 'Python', 8.5);"
            },
            {
                "ord": 7,
                "input": "",
                "expected": "Student 1 | M1 | 9.0\nStudent 1 | M2 | 8.7",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Một sinh viên có 2 môn đạt.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Student 1'); INSERT INTO enrollments VALUES (1, 1, 'M1', 9.0), (2, 1, 'M2', 8.7);"
            },
            {
                "ord": 8,
                "input": "",
                "expected": "Aaron | Discrete Math | 9.9",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm cao 9.9.",
                "sql_setup": "CREATE TABLE students (id INT, full_name TEXT); CREATE TABLE enrollments (id INT, student_id INT, course_name TEXT, score REAL); INSERT INTO students VALUES (1, 'Aaron'); INSERT INTO enrollments VALUES (1, 1, 'Discrete Math', 9.9);"
            }
        ]
    },
    {
        "slug": "sql-subquery-top-scorers",
        "title": "Sinh viên trên điểm trung bình (Students Above Average)",
        "difficulty": "medium",
        "language": "sql",
        "supported_languages": ["sql"],
        "module_code": "FND-05",
        "week_number": 4,
        "topic_tags": ["sql", "subquery", "avg"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho bảng `students`:\n```sql\nCREATE TABLE students (\n    id INT PRIMARY KEY,\n    student_code VARCHAR(20),\n    full_name VARCHAR(100),\n    gpa DOUBLE PRECISION\n);\n```\n\nHãy viết truy vấn sử dụng **Subquery** để tìm các sinh viên có điểm `gpa` cao hơn điểm GPA trung bình của tất cả sinh viên trong trường. Hiển thị: `student_code`, `full_name`, `gpa`. Sắp xếp giảm dần theo `gpa`, nếu bằng nhau thì theo `student_code` tăng dần.",
        "constraints_md": "- Bảng có ít nhất 2 sinh viên.",
        "input_format": "Bảng students.",
        "output_format": "Các dòng: `student_code | full_name | gpa`",
        "starter_code": {
            "sql": "-- Viết truy vấn subquery so sánh với điểm trung bình\nSELECT \n"
        },
        "reference_solution": "SELECT student_code, full_name, gpa FROM students WHERE gpa > (SELECT AVG(gpa) FROM students) ORDER BY gpa DESC, student_code ASC;",
        "editorial_md": "Dùng truy vấn con `(SELECT AVG(gpa) FROM students)` làm điều kiện lọc trong mệnh đề WHERE.",
        "test_cases": [
            {
                "ord": 1,
                "input": "",
                "expected": "SV01 | Nguyen Van A | 8.5",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Điểm TB = (8.5 + 6.0 + 6.5) / 3 = 7.0. SV01 có GPA 8.5 > 7.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV01', 'Nguyen Van A', 8.5), (2, 'SV02', 'Tran Van B', 6.0), (3, 'SV03', 'Le Van C', 6.5);"
            },
            {
                "ord": 2,
                "input": "",
                "expected": "SV04 | Tran D | 9.0\nSV05 | Pham E | 8.0",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Điểm TB = 6.0. SV04 và SV05 đều cao hơn 6.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'SV04', 'Tran D', 9.0), (2, 'SV05', 'Pham E', 8.0), (3, 'SV06', 'Vu F', 1.0);"
            },
            {
                "ord": 3,
                "input": "",
                "expected": "",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Tất cả sinh viên có điểm bằng nhau nên không ai cao hơn điểm TB.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 7.0), (2, 'S2', 'B', 7.0);"
            },
            {
                "ord": 4,
                "input": "",
                "expected": "S01 | Top Student | 9.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Một người vượt trội.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S01', 'Top Student', 9.5), (2, 'S02', 'Avg Student', 5.0);"
            },
            {
                "ord": 5,
                "input": "",
                "expected": "S01 | Alpha | 8.0\nS02 | Beta | 8.0",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Cùng điểm GPA, sắp xếp theo mã sinh viên.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S02', 'Beta', 8.0), (2, 'S01', 'Alpha', 8.0), (3, 'S03', 'Gamma', 4.0);"
            },
            {
                "ord": 6,
                "input": "",
                "expected": "A1 | John | 10.0",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm tuyệt đối 10.0.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'A1', 'John', 10.0), (2, 'A2', 'Jane', 6.0), (3, 'A3', 'Bob', 5.0);"
            },
            {
                "ord": 7,
                "input": "",
                "expected": "X1 | Person X | 8.5\nX2 | Person Y | 8.2",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Hai người trên trung bình.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'X1', 'Person X', 8.5), (2, 'X2', 'Person Y', 8.2), (3, 'X3', 'Person Z', 7.0), (4, 'X4', 'Person W', 6.0);"
            },
            {
                "ord": 8,
                "input": "",
                "expected": "M1 | Super | 9.9",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Test case kiểm tra subquery với dữ liệu chênh lệch lớn.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'M1', 'Super', 9.9), (2, 'M2', 'Low 1', 2.0), (3, 'M3', 'Low 2', 3.0);"
            }
        ]
    },
    {
        "slug": "sql-group-by-having",
        "title": "Lọc khoa theo điểm trung bình (Department Having High GPA)",
        "difficulty": "medium",
        "language": "sql",
        "supported_languages": ["sql"],
        "module_code": "FND-05",
        "week_number": 5,
        "topic_tags": ["sql", "having", "group-by", "aggregate"],
        "time_limit_ms": 2000,
        "memory_limit_mb": 128,
        "statement_md": "Cho bảng `students`:\n```sql\nCREATE TABLE students (\n    id INT PRIMARY KEY,\n    student_code VARCHAR(20),\n    full_name VARCHAR(100),\n    department_name VARCHAR(100),\n    gpa DOUBLE PRECISION\n);\n```\n\nHãy viết truy vấn tìm các khoa (`department_name`) có điểm GPA trung bình của sinh viên thuộc khoa đó `>= 7.5`.\nHiển thị: `department_name`, `avg_gpa` (làm tròn 2 chữ số thập phân bằng `ROUND(AVG(gpa), 2)`).\nSắp xếp giảm dần theo `avg_gpa`.",
        "constraints_md": "- Mỗi khoa có ít nhất 1 sinh viên.",
        "input_format": "Bảng students.",
        "output_format": "Các dòng: `department_name | avg_gpa`",
        "starter_code": {
            "sql": "-- Viết truy vấn GROUP BY kết hợp HAVING\nSELECT \n"
        },
        "reference_solution": "SELECT department_name, ROUND(AVG(gpa), 2) AS avg_gpa FROM students GROUP BY department_name HAVING AVG(gpa) >= 7.5 ORDER BY avg_gpa DESC;",
        "editorial_md": "Sử dụng GROUP BY department_name HAVING AVG(gpa) >= 7.5 ORDER BY avg_gpa DESC.",
        "test_cases": [
            {
                "ord": 1,
                "input": "",
                "expected": "Khoa CNTT | 8.25",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Khoa CNTT có điểm TB (8.5 + 8.0) / 2 = 8.25 >= 7.5.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Khoa CNTT', 8.5), (2, 'S2', 'B', 'Khoa CNTT', 8.0), (3, 'S3', 'C', 'Khoa Kinh te', 7.0);"
            },
            {
                "ord": 2,
                "input": "",
                "expected": "Khoa Co khi | 8.5\nKhoa Dien tu | 7.6",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Cả hai khoa đều có điểm TB >= 7.5, sắp xếp giảm dần.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Khoa Co khi', 8.5), (2, 'S2', 'B', 'Khoa Dien tu', 7.6), (3, 'S3', 'C', 'Khoa Luat', 6.0);"
            },
            {
                "ord": 3,
                "input": "",
                "expected": "",
                "is_sample": True,
                "is_hidden": False,
                "weight": 1.0,
                "explanation": "Không có khoa nào đạt điểm TB 7.5.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Khoa Sinh hoc', 7.4), (2, 'S2', 'B', 'Khoa Su dia', 7.0);"
            },
            {
                "ord": 4,
                "input": "",
                "expected": "Dept A | 9.0\nDept B | 8.0",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Hai khoa đạt chuẩn.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Dept A', 9.0), (2, 'S2', 'B', 'Dept B', 8.0), (3, 'S3', 'C', 'Dept C', 5.0);"
            },
            {
                "ord": 5,
                "input": "",
                "expected": "Khoa Y | 8.8",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm trung bình cao.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Khoa Y', 8.8), (2, 'S2', 'B', 'Khoa Duoc', 7.2);"
            },
            {
                "ord": 6,
                "input": "",
                "expected": "Khoa X | 7.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Đúng bằng ngưỡng 7.5.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Khoa X', 7.5);"
            },
            {
                "ord": 7,
                "input": "",
                "expected": "Toan | 9.17",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "Điểm làm tròn 2 chữ số thập phân.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'S1', 'A', 'Toan', 9.0), (2, 'S2', 'B', 'Toan', 9.5), (3, 'S3', 'C', 'Toan', 9.0);"
            },
            {
                "ord": 8,
                "input": "",
                "expected": "Khoa 1 | 8.5\nKhoa 2 | 8.0\nKhoa 3 | 7.5",
                "is_sample": False,
                "is_hidden": True,
                "weight": 1.0,
                "explanation": "3 khoa sắp xếp đúng thứ tự.",
                "sql_setup": "CREATE TABLE students (id INT, student_code TEXT, full_name TEXT, department_name TEXT, gpa REAL); INSERT INTO students VALUES (1, 'A', 'A', 'Khoa 1', 8.5), (2, 'B', 'B', 'Khoa 2', 8.0), (3, 'C', 'C', 'Khoa 3', 7.5);"
            }
        ]
    }
]


async def seed():
    engine = create_async_engine(DATABASE_URL)
    async with AsyncSession(engine) as session:
        print(f"Seeding {len(PROBLEMS_DATA)} LeetCode-style problems...")
        for p in PROBLEMS_DATA:
            # Check existing
            res = await session.execute(text("SELECT id FROM code_problems WHERE slug = :s"), {"s": p["slug"]})
            existing_id = res.scalar()

            if existing_id:
                prob_id = existing_id
                await session.execute(
                    text("""
                        UPDATE code_problems
                        SET title = :title,
                            description_markdown = :desc,
                            statement_md = :desc,
                            constraints_md = :constraints,
                            input_format = :in_fmt,
                            output_format = :out_fmt,
                            difficulty = :diff,
                            language = :lang,
                            supported_languages = CAST(:supp_langs AS JSON),
                            starter_code = CAST(:starter AS JSON),
                            solution_code = :sol,
                            reference_solution = :sol,
                            editorial_md = :editorial,
                            hints = CAST(:hints AS JSON),
                            topic_tags = CAST(:tags AS JSON),
                            tags = CAST(:tags AS JSON),
                            time_limit_ms = :t_limit,
                            memory_limit_mb = :m_limit,
                            module_code = :m_code,
                            week_number = :w_num,
                            status = 'published',
                            updated_at = NOW()
                        WHERE id = :id
                    """),
                    {
                        "id": prob_id,
                        "title": p["title"],
                        "desc": p["statement_md"],
                        "constraints": p["constraints_md"],
                        "in_fmt": p["input_format"],
                        "out_fmt": p["output_format"],
                        "diff": p["difficulty"],
                        "lang": p["language"],
                        "supp_langs": json.dumps(p["supported_languages"]),
                        "starter": json.dumps(p["starter_code"]),
                        "sol": p["reference_solution"],
                        "editorial": p["editorial_md"],
                        "hints": json.dumps(p.get("hints", [])),
                        "tags": json.dumps(p["topic_tags"]),
                        "t_limit": p["time_limit_ms"],
                        "m_limit": p["memory_limit_mb"],
                        "m_code": p.get("module_code"),
                        "w_num": p.get("week_number"),
                    }
                )
            else:
                prob_id = uuid.uuid4()
                await session.execute(
                    text("""
                        INSERT INTO code_problems (
                            id, slug, title, description_markdown, statement_md, constraints_md,
                            input_format, output_format, difficulty, language, supported_languages,
                            starter_code, solution_code, reference_solution, editorial_md, hints,
                            topic_tags, tags, time_limit_ms, memory_limit_mb, module_code, week_number,
                            order_index, is_sample, status, style, created_at, updated_at
                        ) VALUES (
                            :id, :slug, :title, :desc, :desc, :constraints,
                            :in_fmt, :out_fmt, :diff, :lang, CAST(:supp_langs AS JSON),
                            CAST(:starter AS JSON), :sol, :sol, :editorial, CAST(:hints AS JSON),
                            CAST(:tags AS JSON), CAST(:tags AS JSON), :t_limit, :m_limit, :m_code, :w_num,
                            0, FALSE, 'published', 'stdio', NOW(), NOW()
                        )
                    """),
                    {
                        "id": prob_id,
                        "slug": p["slug"],
                        "title": p["title"],
                        "desc": p["statement_md"],
                        "constraints": p["constraints_md"],
                        "in_fmt": p["input_format"],
                        "out_fmt": p["output_format"],
                        "diff": p["difficulty"],
                        "lang": p["language"],
                        "supp_langs": json.dumps(p["supported_languages"]),
                        "starter": json.dumps(p["starter_code"]),
                        "sol": p["reference_solution"],
                        "editorial": p["editorial_md"],
                        "hints": json.dumps(p.get("hints", [])),
                        "tags": json.dumps(p["topic_tags"]),
                        "t_limit": p["time_limit_ms"],
                        "m_limit": p["memory_limit_mb"],
                        "m_code": p.get("module_code"),
                        "w_num": p.get("week_number"),
                    }
                )

            # Delete old test cases and recreate clean set
            await session.execute(text("DELETE FROM code_test_cases WHERE problem_id = :pid"), {"pid": prob_id})
            for tc in p["test_cases"]:
                await session.execute(
                    text("""
                        INSERT INTO code_test_cases (
                            id, problem_id, index, ord, input_data, expected_output,
                            is_hidden, is_sample, weight, explanation, explanation_md,
                            sql_setup, time_limit_ms, memory_limit_mb, ignore_order, created_at
                        ) VALUES (
                            :id, :pid, :ord, :ord, :in, :exp,
                            :hidden, :sample, :w, :expl, :expl,
                            :sql, :t_limit, :m_limit, :ign_ord, NOW()
                        )
                    """),
                    {
                        "id": uuid.uuid4(),
                        "pid": prob_id,
                        "ord": tc["ord"],
                        "in": tc["input"],
                        "exp": tc["expected"],
                        "hidden": tc["is_hidden"],
                        "sample": tc["is_sample"],
                        "w": tc.get("weight", 1.0),
                        "expl": tc.get("explanation", ""),
                        "sql": tc.get("sql_setup"),
                        "t_limit": p["time_limit_ms"],
                        "m_limit": p["memory_limit_mb"],
                        "ign_ord": tc.get("ignore_order", False),
                    }
                )

            print(f" -> {p['slug']}: seeded with {len(p['test_cases'])} test cases ({sum(1 for t in p['test_cases'] if t['is_sample'])} sample, {sum(1 for t in p['test_cases'] if t['is_hidden'])} hidden)")

        await session.commit()
        print("\nAll 16 LeetCode-style code problems successfully seeded and committed!")


if __name__ == "__main__":
    asyncio.run(seed())
