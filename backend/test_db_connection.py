import asyncio
from sqlalchemy import text
from app.core.database import engine

async def main():
    async with engine.connect() as connection:
        result = await connection.execute(text("SELECT current_database(), current_user"))
        print("CONNEXION REUSSIE :", result.fetchone())
    await engine.dispose()

asyncio.run(main())
