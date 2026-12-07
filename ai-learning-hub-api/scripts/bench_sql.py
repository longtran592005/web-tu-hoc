import asyncio
import time

import httpx
import numpy as np

BASE_URL = "http://localhost:8080"
STUDENT_CODE = "2300273"
PASSWORD = "123456"

ENDPOINTS = {
    "dashboard": "/api/v1/dashboard/summary",
    "library": "/api/v1/courses",
    "documents": "/api/v1/documents",
    "stats": "/api/v1/study/stats",
    "advisor": "/api/v1/ai/conversations",
    "forum": "/api/v1/forum/questions",
}


async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as client:
        # Unlock dev accounts first
        unlock_res = await client.post(
            "/api/v1/auth/dev/unlock-all", headers={"X-Requested-With": "XMLHttpRequest"}
        )
        print(f"Unlock result: {unlock_res.status_code}")

        # Login
        login_res = await client.post(
            "/api/v1/auth/login",
            json={"code": STUDENT_CODE, "password": PASSWORD},
            headers={"X-Requested-With": "XMLHttpRequest", "Origin": "http://localhost:3000"},
        )
        if login_res.status_code != 200:
            print(f"Login failed: {login_res.status_code} {login_res.text}")
            return

        cookies = login_res.cookies
        csrf_token = cookies.get("csrf_token")
        headers = {
            "X-Requested-With": "XMLHttpRequest",
            "Origin": "http://localhost:3000",
        }
        if csrf_token:
            headers["X-CSRF-Token"] = csrf_token

        print("\n=== BENCHMARK SQL & LATENCY (200 RUNS PER ENDPOINT) ===")
        print(
            f"{'Endpoint':<12} | {'Path':<30} | {'Status':<6} | {'SQL Queries':<11} | {'p50 (ms)':<9} | {'p95 (ms)':<9} | {'N+1 Risk':<10}"
        )
        print("-" * 100)

        for name, path in ENDPOINTS.items():
            # Warm up 5 requests
            for _ in range(5):
                await client.get(path, headers=headers, cookies=cookies)

            durations = []
            queries = []
            status_codes = []

            # 200 requests
            N = 200
            for _ in range(N):
                t0 = time.perf_counter()
                r = await client.get(path, headers=headers, cookies=cookies)
                t1 = time.perf_counter()
                durations.append((t1 - t0) * 1000.0)
                status_codes.append(r.status_code)
                q = int(r.headers.get("X-SQL-Queries", 0))
                queries.append(q)

            p50 = np.percentile(durations, 50)
            p95 = np.percentile(durations, 95)
            q_mode = max(set(queries), key=queries.count)
            n_plus_one = "Có N+1" if q_mode > 8 else "Không (tối ưu)"
            status_str = (
                str(set(status_codes)) if len(set(status_codes)) > 1 else str(status_codes[0])
            )

            print(
                f"{name:<12} | {path:<30} | {status_str:<6} | {q_mode:<11} | {p50:<9.2f} | {p95:<9.2f} | {n_plus_one:<10}"
            )


if __name__ == "__main__":
    asyncio.run(main())
