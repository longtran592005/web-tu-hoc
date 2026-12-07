import asyncio
import re
from sqlalchemy import text
from app.core.db import SessionLocal

async def audit():
    async with SessionLocal() as s:
        # Query A: kind, verified, count(*)
        res_a = await s.execute(text("""
            SELECT kind, verified, count(*) 
            FROM resource_units 
            GROUP BY 1,2 
            ORDER BY 1,2
        """))
        print("=== (a) SELECT kind, verified, count(*) FROM resource_units GROUP BY 1,2 ===")
        for r in res_a.all():
            print(f"  {r[0]} | verified={r[1]} | count={r[2]}")

        # Let's inspect locator formats
        res_loc = await s.execute(text("""
            SELECT kind, count(*), 
                   count(case when locator ~ '^[a-zA-Z0-9_-]{11}$' then 1 end) as yt_ids,
                   count(case when locator ~ '^https?://' then 1 end) as urls,
                   count(case when locator is null or trim(locator) = '' then 1 end) as empty
            FROM resource_units
            GROUP BY kind
        """))
        print("\n=== LOCATOR FORMAT BY KIND ===")
        for r in res_loc.all():
            print(f"  kind={r[0]}: total={r[1]}, yt_id_11chars={r[2]}, http_urls={r[3]}, empty={r[4]}")

        # Query B: Count of video units not in youtube_videos_verified
        # For kind in ('video', 'video_series')
        res_b1 = await s.execute(text("""
            SELECT count(*)
            FROM resource_units u
            WHERE u.kind IN ('video', 'video_series')
              AND u.locator NOT IN (SELECT id FROM youtube_videos_verified)
        """))
        print("\n=== (b) Video units NOT in youtube_videos_verified ===")
        print(f"  Count: {res_b1.scalar()}")

        # Let's sample what those unverified video units are
        res_b_sample = await s.execute(text("""
            SELECT u.id, u.kind, u.title, u.locator, s.module_id, m.code
            FROM resource_units u
            JOIN resource_sets s ON u.set_id = s.id
            JOIN curriculum_modules m ON s.module_id = m.id
            WHERE u.kind IN ('video', 'video_series')
              AND u.locator NOT IN (SELECT id FROM youtube_videos_verified)
            LIMIT 10
        """))
        print("  Sample video units not in youtube_videos_verified:")
        for r in res_b_sample.all():
            print(f"    [{r[5]}] {r[1]} - {r[2]} (locator: {r[3]})")

        # Query C: units with empty or null locator (url)
        res_c = await s.execute(text("""
            SELECT count(*) 
            FROM resource_units 
            WHERE locator IS NULL OR trim(locator) = ''
        """))
        print("\n=== (c) Units with empty/null locator (url) ===")
        print(f"  Count: {res_c.scalar()}")

        # Query D: units matching template regex
        res_d = await s.execute(text("""
            SELECT count(*)
            FROM resource_units
            WHERE title ~* '(Chương/Phần|Bài [0-9]+:|Chuyên đề|Part [0-9]+ of)'
        """))
        print("\n=== (d) Units matching template regex patterns ===")
        print(f"  Count: {res_d.scalar()}")

        # Check doc/textbook units in link_units_verified
        res_docs_not_ver = await s.execute(text("""
            SELECT count(*)
            FROM resource_units u
            WHERE u.kind IN ('docs', 'textbook')
              AND u.locator NOT IN (SELECT url FROM link_units_verified)
        """))
        print("\n=== DOC/TEXTBOOK units NOT in link_units_verified ===")
        print(f"  Count: {res_docs_not_ver.scalar()}")

        # Sample doc/textbook units
        res_docs_sample = await s.execute(text("""
            SELECT u.id, u.kind, u.title, u.locator, m.code
            FROM resource_units u
            JOIN resource_sets s ON u.set_id = s.id
            JOIN curriculum_modules m ON s.module_id = m.id
            WHERE u.kind IN ('docs', 'textbook')
              AND u.locator NOT IN (SELECT url FROM link_units_verified)
            LIMIT 10
        """))
        print("  Sample doc/textbook units not in link_units_verified:")
        for r in res_docs_sample.all():
            print(f"    [{r[4]}] {r[1]} - {r[2]} (locator: {r[3]})")

if __name__ == "__main__":
    asyncio.run(audit())
