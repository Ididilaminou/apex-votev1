# APEX VOTE

Plateforme web de préparation et de gestion de scrutins étudiants. APEX VOTE réunit l’administration, les commissions électorales, les candidats et les électeurs dans des espaces adaptés à leurs responsabilités.

> **État du projet : prototype de développement.** Les parcours principaux sont implémentés et ont été vérifiés sur la base de développement. Cela ne constitue ni une certification de sécurité ni une homologation pour un scrutin officiel. N’utilisez pas les comptes ou données de démonstration pour une élection réelle.

## Sommaire

- [Fonctionnement et responsabilités](#fonctionnement-et-responsabilités)
- [Confidentialité et limites](#confidentialité-et-limites)
- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Démarrage local avec Docker](#démarrage-local-avec-docker)
- [Démarrage sans Docker](#démarrage-sans-docker)
- [Comptes et données de démonstration](#comptes-et-données-de-démonstration)
- [API](#api)
- [Vérifications](#vérifications)
- [Principes de développement](#principes-de-développement)

## Fonctionnement et responsabilités

Le parcours normal est le suivant :

1. **L’administrateur** crée les commissions, leurs comptes de personnel, les comptes étudiants et les scrutins qui ne sont pas délégués à une commission. Il supervise la plateforme et les opérations de clôture et de publication.
2. **Chaque commission** ne consulte que son propre périmètre. Son responsable prépare et gère les scrutins de sa commission, configure les choix et les dates, puis organise le scrutin.
3. **Le personnel de commission** agit selon sa permission : responsable, gestionnaire des candidatures, secrétaire, superviseur ou observateur.
4. **Les candidats et listes** sont gérés dans le cadre du scrutin concerné. Le gestionnaire de candidatures dispose d’un espace adapté à cette tâche.
5. **L’étudiant** consulte les scrutins ouverts auxquels il est éligible, vote une seule fois par scrutin et ne consulte les résultats qu’après leur publication.

| Profil | Responsabilités principales |
| --- | --- |
| Administrateur | Gérer les comptes et les commissions, superviser les scrutins, dépouiller et publier les résultats selon le processus de l’établissement. |
| Responsable de commission | Préparer et gérer les scrutins de sa commission, configurer leurs choix et leur calendrier. |
| Gestionnaire des candidatures | Enregistrer et gérer les candidatures ou listes dans le périmètre autorisé. |
| Secrétaire | Participer au suivi administratif des opérations de sa commission. |
| Superviseur | Superviser le scrutin et les opérations du bureau selon ses droits. |
| Observateur / auditeur | Consulter les informations et traces autorisées, sans administrer le scrutin ni voter à la place d’un électeur. |
| Étudiant | Consulter son bulletin éligible et voter pendant la période d’ouverture. |

### COMIAI et COMEL

- **COMIAI** est destiné aux scrutins Miss/Mister : la commission prépare l’élection et ses candidatures.
- **COMEL** est destiné aux élections du bureau des étudiants et des délégués : la commission prépare les listes, candidats et postes concernés.
- L’administrateur crée les commissions et leurs comptes. Les commissions ne créent pas d’autres commissions.
- Les noms et les espaces guident ces usages. Le type d’élection reste configurable : validez le format et les règles avec l’établissement avant l’ouverture.

Les contrôles de permission sont appliqués côté API ; masquer un bouton dans l’interface n’est pas considéré comme une mesure de sécurité suffisante.

Chaque compte dispose aussi d’un espace **Mon compte** pour mettre à jour ses coordonnées et son mot de passe. Un changement de mot de passe exige la vérification du mot de passe actuel. L’administration peut modifier les coordonnées des étudiants et du personnel, réinitialiser leurs mots de passe et, pour le personnel, gérer le rôle, la commission et la responsabilité.

## Confidentialité et limites

- Les scrutins en brouillon ou ouverts ne sont pas publiés aux étudiants comme résultats. Les rapports publics apparaissent après dépouillement et publication.
- L’API de vote expose les scrutins ouverts et le bulletin de l’électeur, mais pas les résultats non publiés aux électeurs.
- Le système vérifie l’éligibilité et empêche un second vote pour le même étudiant et le même scrutin.
- Le vote à distance est accessible pendant la période d’ouverture.
- Pour un vote présentiel, l’étudiant présente un code temporaire à un agent du bureau ; après confirmation, le droit de voter est accordé pour une durée limitée. Le code expire rapidement et ne contient pas le choix du bulletin.
- La participation et les bulletins sont enregistrés séparément dans l’application. Les rapports applicatifs fournissent des totaux, et non une liste des choix nominatifs.
- Des traces d’audit permettent de vérifier l’intégrité de la chaîne enregistrée.

**Important :** ces propriétés applicatives ne prouvent pas à elles seules un anonymat cryptographique, une vérifiabilité indépendante ni une résistance à un administrateur ayant accès à la base ou au serveur. La chaîne d’audit ne remplace pas un audit de sécurité. Avant un scrutin officiel, faites valider les règles électorales, la configuration, les sauvegardes, la gestion des clés et l’hébergement par les responsables compétents.

## Fonctionnalités

- Authentification et espaces selon le profil.
- Gestion administrative des étudiants, du personnel et des commissions, avec modification des profils et des accès.
- Espace personnel de mise à jour des coordonnées et du mot de passe.
- Import d’étudiants à partir du modèle fourni par l’API.
- Périmètre de commission appliqué aux opérations autorisées.
- Création et configuration de scrutins, choix, listes et candidatures.
- Affichage d’informations et de visuels de candidature.
- Vote blanc et configuration du nombre de choix autorisés.
- Scrutins à distance ou en présentiel avec confirmation de présence.
- Dépouillement, rapports, procès-verbal et publication des résultats.
- Journal d’audit et vérification de son intégrité.
- Interface étudiant, interface de gestion et interface d’administration.

## Architecture

- **Frontend :** React, TypeScript, Vite et React Router.
- **Backend :** FastAPI, SQLAlchemy asynchrone, Pydantic et Alembic.
- **Base de données :** PostgreSQL.
- **Exécution locale :** Docker Compose pour la base et l’API ; Vite pour le frontend.

```text
backend/
  app/
    routers/       Routes API par domaine
    models/        Modèles SQLAlchemy
    schemas/       Schémas d’entrée et de sortie
  alembic/         Migrations de base de données
  tests/           Emplacement des tests backend
frontend/
  src/
    pages/         Pages et parcours utilisateur
    components/    Composants partagés
```

## Démarrage local avec Docker

Prérequis : Git, Docker Desktop avec Docker Compose, Node.js et npm.

Dans PowerShell :

```powershell
git clone https://github.com/Ididilaminou/apex-votev1.git
Set-Location apex-votev1
Copy-Item backend\.env.example backend\.env
```

Ouvrez `backend\.env` et configurez `DATABASE_URL` et `SECRET_KEY`. Pour Compose, l’hôte de la base doit correspondre au nom du service PostgreSQL dans `docker-compose.yml`, et les identifiants doivent correspondre à la configuration PostgreSQL de ce fichier. Les valeurs Compose sont réservées au développement local : remplacez-les avant tout environnement partagé. Ne copiez jamais un fichier `.env` réel dans Git.

Démarrez la base et l’API, puis appliquez les migrations :

```powershell
docker compose up -d --build
docker compose exec backend alembic upgrade head
```

Dans un second terminal, démarrez le frontend :

```powershell
Set-Location frontend
npm install
npm run dev
```

Adresses par défaut :

- Frontend Vite : <http://localhost:5173>
- API : <http://localhost:8000>
- Documentation interactive FastAPI : <http://localhost:8000/docs>
- Contrôle de santé : <http://localhost:8000/health>

Pour arrêter les services sans supprimer les données de la base :

```powershell
docker compose down
```

N’utilisez pas `docker compose down -v` si vous souhaitez conserver les données locales.

## Démarrage sans Docker

Cette option suppose qu’une instance PostgreSQL est déjà disponible et que `backend\.env` contient une URL de connexion compatible avec le pilote asynchrone utilisé par le projet.

Si nécessaire, créez ce fichier depuis la racine du dépôt, puis configurez `DATABASE_URL` pour votre PostgreSQL local :

```powershell
Copy-Item backend\.env.example backend\.env
```

```powershell
Set-Location backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Dans un autre terminal :

```powershell
Set-Location frontend
npm install
npm run dev
```

Si le frontend et l’API ne sont pas sur les adresses locales par défaut, vérifiez la configuration d’URL de l’API dans `frontend/src/api.ts` et les origines CORS configurées par le backend.

## Comptes et données de démonstration

La base de développement actuellement utilisée contient des comptes et des scrutins de démonstration. Ces données ont été ajoutées directement à cette base pour permettre les essais ; **elles ne sont pas créées par `docker compose up` et ne sont pas incluses dans le dépôt**. Une nouvelle installation doit donc créer ses propres données. Les scrutins préfixés `DEMO` ne sont pas des scrutins officiels.

Comptes de personnel de démonstration disponibles dans la base de développement :

| Profil de test | Identifiant |
| --- | --- |
| Administration | `admin.demo@apex-vote.test` |
| Responsable COMIAI | `responsable.comiai@apex-vote.test` |
| Candidatures COMIAI | `candidatures.comiai@apex-vote.test` |
| Responsable COMEL | `responsable.comel@apex-vote.test` |
| Candidatures COMEL | `candidatures.comel@apex-vote.test` |
| Supervision COMEL | `superviseur.comel@apex-vote.test` |
| Audit | `auditeur.demo@apex-vote.test` |

Matricules étudiants de démonstration : `DEMO-L2-001`, `DEMO-L2-002`, `DEMO-L2-003` et `DEMO-L3-001`.

Le mot de passe partagé des comptes de démonstration n’est volontairement pas publié dans ce dépôt. Demandez-le au mainteneur de l’environnement local. Changez ou supprimez ces comptes avant tout partage de la base ou déploiement.

## API

La documentation interactive générée par FastAPI sur `/docs` est la référence la plus à jour. Principales familles de routes :

| Domaine | Routes principales | Usage |
| --- | --- | --- |
| Authentification | `/auth/login`, `/auth/me` | Connexion et identité/permissions de la session. |
| Mon compte | `/account/me` | Consultation et modification sécurisée du profil de l’utilisateur connecté. |
| Commissions | `/committees` | Consultation dans le périmètre autorisé et gestion administrative des commissions. |
| Scrutins | `/elections` | Création et gestion des scrutins selon le rôle et la commission. |
| Étudiants | `/students`, `/students/import` | Gestion, modification et réinitialisation des comptes étudiants, et import. |
| Vote | `/vote/elections`, `/vote/elections/{id}/ballot` | Scrutins ouverts, bulletin, enregistrement du vote et présence. |
| Résultats | `/results/{id}/report`, `/results/{id}/tally`, `/results/{id}/publish` | Rapports, dépouillement et publication selon les droits. |
| Audit | `/audit`, `/audit/verify` | Consultation et vérification des traces selon les droits. |

Les routes précises, paramètres, schémas et codes de réponse sont exposés dans OpenAPI à `/openapi.json` et dans `/docs`.

## Vérifications

- Le frontend a été compilé avec `npm run build`.
- Les parcours de démonstration ont été exercés sur la base locale : connexions de profils, périmètres COMIAI/COMEL, vote présentiel et distant, blocage des résultats avant publication, dépouillement et publication.
- L’intégrité de la chaîne d’audit a été vérifiée sur les données présentes au moment des essais.
- Ces vérifications manuelles ne remplacent pas une suite automatisée complète ni un audit de sécurité indépendant.

Pour reconstruire le frontend :

```powershell
Set-Location frontend
npm run build
```

## Principes de développement

1. Toute permission importante doit être contrôlée côté backend.
2. Les données d’un scrutin restent dans le périmètre de la commission autorisée.
3. Les résultats ne deviennent accessibles aux électeurs qu’après publication.
4. Aucun secret d’environnement, mot de passe ou jeton ne doit être ajouté au dépôt.
5. Les scrutins et comptes DEMO restent réservés au développement et aux essais.
6. Toute utilisation officielle nécessite validation institutionnelle, sauvegardes et revue de sécurité.
