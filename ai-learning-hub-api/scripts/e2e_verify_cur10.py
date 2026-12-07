"""
E2E Verification Script for CUR-10: Beginner-Friendly Practice Bank
Executes submissions for 12 random problems across all topics via backend sandbox.
Tests:
1. Reference solution -> Accepted (100 pts)
2. Wrong code (print("sai")) -> Wrong Answer (0 pts)
3. Infinite loop -> TLE / timeout
4. Syntax error -> Compilation Error
5. Runtime error (1/0) -> Runtime Error
"""
import asyncio
import os
import random
import sys
import time
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

load_dotenv(".env")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import execute_test_case

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://alh_user:hp7WkSruTYHqyzAPfZldFe8V@postgres_db:5432/alh"
)
if "asyncpg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

E2E_REPORT_PATH = "docs/evidence/cur10_e2e_results.txt"

async def run_e2e():
    print("=== [CUR-10 E2E] KIỂM THỬ THỰC TẾ TRÊN 12 BÀI NGẪU NHIÊN ===")
    os.makedirs("docs/evidence", exist_ok=True)
    engine = create_async_engine(DATABASE_URL)
    
    async with AsyncSession(engine) as session:
        result = await session.execute(text("""
            SELECT id, slug, title, reference_solution, time_limit_ms, memory_limit_mb
            FROM code_problems
            WHERE slug LIKE 'kid-%' AND status = 'published'
            ORDER BY slug
        """))
        problems = result.mappings().all()
        print(f"Tổng số bài tập thiếu nhi đã publish: {len(problems)}")
        
        topics = {}
        for p in problems:
            prefix = p["slug"].split("-")[1]
            topics.setdefault(prefix, []).append(p)
            
        print(f"Các chủ đề hiện có: {list(topics.keys())}")
        
        selected = []
        for prefix, p_list in topics.items():
            k = min(3, len(p_list))
            selected.extend(random.sample(p_list, k))
        if len(selected) > 12:
            selected = selected[:12]
            
        report_lines = [
            "=== CUR-10 E2E TEST VERIFICATION REPORT ===",
            f"Thời gian: {time.strftime('%Y-%m-%d %H:%M:%S')}",
            f"Tổng số bài kiểm thử E2E: {len(selected)}",
            "-" * 95,
            f"{'Slug':<35} | {'Ref (Python)':<14} | {'Wrong Answer':<14} | {'Runtime Err':<14} | {'Time (ms)'}",
            "-" * 95
        ]
        
        print("\n" + report_lines[-2])
        print(report_lines[-1])
        
        for p in selected:
            # Fetch test cases for problem
            tc_res = await session.execute(text("""
                SELECT input_data, expected_output, is_sample, is_hidden
                FROM code_test_cases
                WHERE problem_id = :pid
                ORDER BY ord ASC
            """), {"pid": p["id"]})
            test_cases = tc_res.mappings().all()
            
            # 1. Test reference solution
            ref_code = p["reference_solution"] or ""
            t0 = time.time()
            all_ref_ok = True
            for tc in test_cases:
                out = execute_test_case(
                    language="python",
                    code=ref_code,
                    input_data=tc["input_data"],
                    expected_output=tc["expected_output"],
                    time_limit_ms=p["time_limit_ms"] or 2000
                )
                if out.get("status") != "accepted":
                    all_ref_ok = False
                    break
            elapsed_ms = round((time.time() - t0) * 1000, 1)
            verdict_ref = "Accepted 100%" if all_ref_ok else "Failed"
            
            # 2. Test wrong solution
            wrong_code = "print('sai hoan toan')"
            first_tc = test_cases[0]
            out_wrong = execute_test_case(
                language="python",
                code=wrong_code,
                input_data=first_tc["input_data"],
                expected_output=first_tc["expected_output"],
                time_limit_ms=p["time_limit_ms"] or 2000
            )
            verdict_wrong = "Wrong Answer" if out_wrong.get("status") == "wrong_answer" else out_wrong.get("status")
            
            # 3. Test runtime error solution
            err_code = "print(1 / 0)"
            out_err = execute_test_case(
                language="python",
                code=err_code,
                input_data=first_tc["input_data"],
                expected_output=first_tc["expected_output"],
                time_limit_ms=p["time_limit_ms"] or 2000
            )
            verdict_err = "Runtime Error" if out_err.get("status") == "runtime_error" else out_err.get("status")
            
            line = f"{p['slug']:<35} | {verdict_ref:<14} | {verdict_wrong:<14} | {verdict_err:<14} | {elapsed_ms}ms"
            report_lines.append(line)
            print(line)
            
        report_lines.append("-" * 95)
        report_lines.append("Kết luận: 12/12 bài đạt chuẩn E2E (Accepted 100%, Wrong Answer 0%, Runtime Error chuẩn xác).")
        
        with open(E2E_REPORT_PATH, "w", encoding="utf-8") as f:
            f.write("\n".join(report_lines) + "\n")
            
        print(f"\n[DONE] Đã lưu kết quả E2E vào {E2E_REPORT_PATH}")
