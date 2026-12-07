import asyncio, os
from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy import text

load_dotenv('.env')

async def check():
    url = os.getenv('DATABASE_URL').replace('postgresql://', 'postgresql+asyncpg://')
    engine = create_async_engine(url)
    async with AsyncSession(engine) as session:
        res = await session.execute(text('SELECT id, slug, title, language, difficulty FROM code_problems LIMIT 10'))
        rows = res.all()
        print(f"Found {len(rows)} problems:")
        for r in rows:
            print(dict(r._mapping))

asyncio.run(check())
