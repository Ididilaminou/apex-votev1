
import asyncio
import getpass

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.user import User


async def main():
    email = input("Email administrateur : ").strip().lower()
    nom = input("Nom complet : ").strip()
    password = getpass.getpass("Mot de passe : ")
    confirmation = getpass.getpass("Confirmer le mot de passe : ")

    if not email or not nom:
        print("Erreur : email et nom obligatoires.")
        return

    if password != confirmation:
        print("Erreur : les mots de passe ne correspondent pas.")
        return

    if len(password) < 12:
        print("Erreur : choisissez au moins 12 caractères.")
        return

    async with SessionLocal() as db:
        existing = await db.execute(
            select(User).where(User.email == email)
        )

        if existing.scalar_one_or_none():
            print("Un compte utilise déjà cet email.")
            return

        admin = User(
            email=email,
            nom=nom,
            password_hash=hash_password(password),
            role="admin",
            committee_id=None,
            actif=True,
        )

        db.add(admin)
        await db.commit()

        print("\nAdministrateur créé avec succès.")
        print("Email :", email)
        print("Rôle : admin")


if __name__ == "__main__":
    asyncio.run(main())
