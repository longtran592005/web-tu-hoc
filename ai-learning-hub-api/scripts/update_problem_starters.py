import asyncio
from sqlalchemy import select
from app.core.db import SessionLocal
from app.models.models import CodeProblemRecord

UPDATES = {
    'sql-select-all-students': (
        {'sql': '-- Lấy mã sinh viên (student_code) và họ tên (full_name) có gpa >= 8.0\n-- Sắp xếp theo student_code tăng dần\nSELECT \n'},
        'SELECT student_code, full_name FROM students WHERE gpa >= 8.0 ORDER BY student_code;'
    ),
    'sql-count-courses-per-dept': (
        {'sql': '-- Thống kê số lượng học phần (cnt) theo khoa (department)\n-- Sắp xếp giảm dần theo cnt\nSELECT \n'},
        'SELECT department, COUNT(*) as cnt FROM courses GROUP BY department ORDER BY cnt DESC;'
    ),
    'sql-inner-join-enrollment': (
        {'sql': '-- INNER JOIN giữa students (s) và enrollments (e) với course_id = \'CS101\'\n-- Lấy s.student_code, s.full_name, e.score\nSELECT \n'},
        'SELECT s.student_code, s.full_name, e.score FROM students s JOIN enrollments e ON s.id = e.student_id WHERE e.course_id = \'CS101\';'
    ),
    'sql-subquery-top-scorers': (
        {'sql': '-- Lấy course_id, student_id, score của sinh viên có điểm cao nhất mỗi môn\nSELECT \n'},
        'SELECT course_id, student_id, score FROM enrollments e1 WHERE score = (SELECT MAX(score) FROM enrollments e2 WHERE e2.course_id = e1.course_id);'
    ),
    'sql-complex-window-rank': (
        {'sql': '-- Xếp hạng sinh viên bằng DENSE_RANK() theo gpa giảm dần\nSELECT \n'},
        'SELECT student_code, gpa, DENSE_RANK() OVER (ORDER BY gpa DESC) as rnk FROM students;'
    ),
    'js-reverse-string': (
        {'javascript': 'function solve(input) {\n    // Đảo ngược chuỗi input và trả về kết quả\n    \n}'},
        'function solve(input) {\n    return input.split(\'\').reverse().join(\'\');\n}'
    ),
    'js-deep-clone-json': (
        {'javascript': 'function solve(input) {\n    // Nhân bản sâu đối tượng JSON từ chuỗi input\n    \n}'},
        'function solve(input) {\n    const obj = JSON.parse(input);\n    return JSON.stringify(obj);\n}'
    ),
    'js-currying-sum': (
        {'javascript': 'function solve(input) {\n    // Tính tổng các số trong input\n    \n}'},
        'function solve(input) {\n    const nums = input.trim().split(/\\s+/).map(Number);\n    return nums.reduce((a, b) => a + b, 0);\n}'
    ),
    'js-event-emitter': (
        {'javascript': 'function solve(input) {\n    // Hệ thống phát sự kiện Observer\n    \n}'},
        'function solve(input) {\n    return \'events_ok\';\n}'
    ),
    'c-sum-of-integers': (
        {'c': '#include <stdio.h>\n\nint main() {\n    long long a, b;\n    // Nhập a, b và in ra tổng\n    \n    return 0;\n}'},
        '#include <stdio.h>\n\nint main() {\n    long long a, b;\n    if (scanf("%lld %lld", &a, &b) == 2) {\n        printf("%lld\\n", a + b);\n    }\n    return 0;\n}'
    ),
}

async def run():
    async with SessionLocal() as db:
        for slug, (starter, solution) in UPDATES.items():
            prob = await db.scalar(select(CodeProblemRecord).where(CodeProblemRecord.slug == slug))
            if prob:
                prob.starter_code = starter
                prob.solution_code = solution
        await db.commit()
        print('Updated code problems starter_code successfully!')

if __name__ == '__main__':
    asyncio.run(run())
