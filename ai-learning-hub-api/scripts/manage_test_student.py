import asyncio, os, sys
from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy import text

load_dotenv('.env')

async def main():
    if len(sys.argv) < 3:
        print("Usage: python manage_test_student.py [approve|delete] <student_code>")
        return
    action = sys.argv[1]
    student_code = sys.argv[2]
    
    url = os.getenv('DATABASE_URL').replace('postgresql://', 'postgresql+asyncpg://')
    engine = create_async_engine(url)
    async with AsyncSession(engine) as session:
        if action == "approve":
            await session.execute(
                text("UPDATE users SET status = 'active' WHERE student_code = :code"),
                {"code": student_code}
            )
            await session.commit()
            print(f"Approved student {student_code}")
        elif action == "delete":
            # Delete any enrollments, notes, profiles first if exist
            await session.execute(
                text("DELETE FROM student_profiles WHERE user_id IN (SELECT id FROM users WHERE student_code = :code)"),
                {"code": student_code}
            )
            await session.execute(
                text("DELETE FROM users WHERE student_code = :code"),
                {"code": student_code}
            )
            await session.commit()
            print(f"Deleted student {student_code}")

if __name__ == "__main__":
    asyncio.run(main())
