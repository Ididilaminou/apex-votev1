
# APEX DIGITAL CAMPUS

## Plateforme numérique de gestion de la vie étudiante de l'IAI-Cameroun

**Module principal : APEX VOTE**

Version : 1.0.0
Statut : En cours de développement
Établissement cible : Institut Africain d'Informatique – Centre du Cameroun

---

# 1. Présentation du projet

APEX DIGITAL CAMPUS est un projet de plateforme numérique institutionnelle destiné à moderniser, centraliser et faciliter la gestion de certaines activités de la vie étudiante à l'IAI-Cameroun.

Son premier module, APEX VOTE, est consacré à l'organisation et à la gestion des élections étudiantes.

L'objectif est de proposer une solution fiable, sécurisée, accessible et évolutive permettant de gérer différents types de scrutins, tout en garantissant la transparence des opérations et la protection des données des étudiants.

APEX DIGITAL CAMPUS a vocation à évoluer progressivement vers un véritable environnement numérique étudiant intégrant plusieurs services institutionnels.

# 2. Vision et objectifs

## 2.1 Vision

Construire une plateforme numérique de référence pour la gestion de la vie étudiante, capable d'accompagner la transformation numérique de l'IAI-Cameroun.

## 2.2 Objectifs principaux

- Moderniser l'organisation des élections étudiantes.
- Réduire les contraintes administratives et matérielles.
- Faciliter la participation des étudiants.
- Améliorer la transparence des processus électoraux.
- Renforcer la sécurité des opérations de vote.
- Centraliser la gestion des étudiants, des comités et des élections.
- Conserver des traces d'audit des opérations administratives.
- Préparer l'intégration de nouveaux services numériques.

# 3. Modules fonctionnels

## 3.1 APEX VOTE

Module principal consacré aux élections et consultations.

Types de scrutins envisagés :

- Élections du bureau des étudiants.
- Élections Miss et Mister IAI.
- Élections des délégués de classe.
- Élections associatives.
- Référendums internes.
- Consultations et sondages étudiants.

Chaque élection dispose de ses propres paramètres, notamment son type, son comité responsable, sa période, ses candidats et son mode de vote.

## 3.2 Évolutions futures

La plateforme pourra accueillir progressivement :

- APEX POLLS : consultations et sondages.
- APEX STUDENT : espace personnel étudiant.
- APEX SERVICES : services administratifs numériques.
- APEX EVENTS : événements et activités étudiantes.
- APEX COMMUNITY : vie associative et communautaire.

Ces modules restent des perspectives d'évolution et ne sont pas encore considérés comme développés.

# 4. Acteurs de la plateforme

## 4.1 Administrateur général

Il assure l'administration globale de la plateforme.

Ses responsabilités comprennent :

- Gestion des comptes étudiants.
- Importation des listes officielles.
- Gestion des utilisateurs du personnel.
- Création et gestion des comités.
- Création et configuration des élections.
- Attribution des responsabilités et permissions.
- Supervision générale de la plateforme.

L'administrateur ne doit pas pouvoir consulter le choix individuel d'un électeur.

## 4.2 Membres des comités

Les comités sont créés selon les besoins de l'établissement.

Ils peuvent notamment :

- Gérer les élections qui leur sont attribuées.
- Enregistrer les candidatures officiellement validées.
- Gérer les informations des candidats.
- Suivre les opérations relevant de leurs responsabilités.
- Participer aux procédures de clôture et de validation selon leurs permissions.

Un comité ne doit accéder qu'aux élections qui lui sont attribuées.

## 4.3 Étudiants

Les étudiants peuvent :

- Se connecter à leur espace personnel.
- Consulter les élections auxquelles ils sont éligibles.
- Consulter les candidats, listes et programmes.
- Participer aux scrutins autorisés.
- Recevoir une confirmation de participation.
- Consulter les résultats officiellement publiés.

## 4.4 Auditeurs

Les auditeurs disposent d'un accès de consultation aux éléments nécessaires à la vérification des opérations.

Ils ne doivent pas accéder aux choix individuels des électeurs.

# 5. Modes de vote

Le mode de vote est configurable pour chaque élection.

Deux modes sont prévus :

- Présentiel : participation dans un cadre physique organisé et contrôlé.
- À distance : participation depuis un emplacement extérieur autorisé.

Exemples de configuration :

| Élection               | Mode envisagé |
| ----------------------- | -------------- |
| Bureau des étudiants   | Présentiel    |
| Miss et Mister IAI      | À distance    |
| Délégués de classe   | Présentiel    |
| Élections associatives | Configurable   |
| Référendums           | Configurable   |

Les modalités définitives devront être validées par les autorités compétentes de l'établissement.

# 6. Architecture technique

## 6.1 Backend

Technologies utilisées :

- Python
- FastAPI
- SQLAlchemy
- Pydantic
- PostgreSQL
- Alembic
- Argon2id
- JWT

Le backend assure la logique métier, les contrôles d'accès, la gestion des données et les opérations électorales.

## 6.2 Frontend

Technologies prévues :

- React
- Vite
- TypeScript

Le frontend sera chargé de fournir les interfaces adaptées aux différents profils d'utilisateurs.

## 6.3 Infrastructure

- Docker
- Docker Compose
- PostgreSQL 17
- API REST
- Documentation OpenAPI / Swagger

# 7. Organisation du projet

Structure actuelle et cible :

```text
apex-vote/
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── database.py
│   │   │   └── security.py
│   │   │
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── utils/
│   │   ├── deps.py
│   │   └── main.py
│   │
│   ├── alembic/
│   ├── tests/
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env
│
├── frontend/
│
├── docker-compose.yml
├── .gitignore
└── README.md
```

# 8. Modèle de données

Les principales entités actuellement prévues sont :

| Table             | Responsabilité                   |
| ----------------- | --------------------------------- |
| students          | Informations des étudiants       |
| committees        | Comités électoraux              |
| users             | Comptes du personnel              |
| elections         | Élections et paramètres         |
| candidates        | Candidats et listes               |
| participations    | Suivi des droits de participation |
| ballots           | Bulletins de vote                 |
| ballot_selections | Choix associés aux bulletins     |
| audit_log         | Journal des opérations           |

Les contraintes relationnelles permettent notamment de contrôler la cohérence entre les élections, les candidats et les bulletins.

La conception de l'anonymat électoral devra être renforcée par un mécanisme cryptographique indépendant et vérifié avant toute utilisation officielle.

# 9. Sécurité

La sécurité constitue un axe fondamental du projet.

Mesures déjà intégrées ou prévues :

- Hachage des mots de passe avec Argon2id.
- Authentification par JWT.
- Vérification des rôles.
- Protection des routes sensibles.
- Contraintes d'intégrité en base de données.
- Journalisation des opérations.
- Contrôle des droits de participation.
- Prévention des votes multiples.
- Sauvegardes et procédures de restauration.
- Protection contre les accès non autorisés.
- Tests de sécurité et audits indépendants.

Pour les élections officielles, la plateforme devra également intégrer une architecture garantissant la séparation entre identité de l'électeur et contenu du bulletin.

La séparation de tables ne constitue pas, à elle seule, une garantie d'anonymat.

Aucune garantie absolue de sécurité ou d'anonymat ne doit être annoncée avant validation technique indépendante.

# 10. Installation en environnement de développement

## Prérequis

- Windows 11 ou environnement compatible.
- Python 3.12.
- Docker Desktop.
- Docker Compose.
- Git (recommandé).

## Démarrage

Cloner le projet :

```bash
git clone URL_DU_DEPOT
cd apex-vote
```

Créer et configurer le fichier :

```text
backend/.env
```

Les paramètres doivent notamment inclure :

```env
APP_NAME=APEX VOTE
DATABASE_URL=postgresql+asyncpg://apex:VOTRE_MOT_DE_PASSE@db:5432/apex_vote
SECRET_KEY=VOTRE_CLE_SECRETE
```

Ne jamais publier le fichier `.env`.

Démarrer les services :

```bash
docker compose up -d --build
```

Appliquer les migrations :

```bash
docker compose exec backend alembic upgrade head
```

Vérifier l'état des conteneurs :

```bash
docker compose ps
```

# 11. Accès à l'API

Adresse locale :

```text
http://127.0.0.1:8000
```

Documentation interactive :

```text
http://127.0.0.1:8000/docs
```

Vérification de disponibilité :

```text
http://127.0.0.1:8000/health
```

## Routes d'authentification actuellement développées

| Méthode | Route               | Fonction                                  |
| -------- | ------------------- | ----------------------------------------- |
| POST     | /auth/login/student | Connexion étudiant                       |
| POST     | /auth/login/staff   | Connexion personnel                       |
| GET      | /auth/me            | Identification de l'utilisateur connecté |

# 12. État actuel du développement

## Fonctionnalités déjà réalisées

- Initialisation du backend FastAPI.
- Configuration PostgreSQL.
- Intégration de SQLAlchemy.
- Configuration d'Alembic.
- Création des premiers modèles de données.
- Migration initiale de la base de données.
- Hachage des mots de passe avec Argon2id.
- Génération et vérification des jetons JWT.
- Dépendances d'authentification.
- Contrôle des rôles.
- Connexion des étudiants et du personnel.
- Identification de l'utilisateur connecté.
- Création du premier compte administrateur.
- Vérification de l'état de l'API.

## Fonctionnalités en cours

- Gestion administrative des étudiants.
- Création et modification des comptes.
- Importation des listes officielles.
- Gestion des comités.
- Gestion des utilisateurs et permissions.
- Gestion des élections.
- Gestion des candidatures.
- Système de participation et de vote.

## Fonctionnalités restant à concevoir et valider

- Architecture cryptographique d'anonymat.
- Vérifiabilité indépendante des scrutins.
- Gestion complète des bulletins.
- Dépouillement et publication des résultats.
- Interface frontend.
- Tests automatisés.
- Protection contre les tentatives répétées de connexion.
- Audit de sécurité indépendant.
- Déploiement sécurisé en production.

# 13. Règles importantes de développement

1. Chaque fonctionnalité doit être testée avant de passer à la suivante.
2. Les permissions doivent être contrôlées côté backend.
3. Aucun étudiant ne doit pouvoir créer librement un compte sans validation du processus institutionnel.
4. Un étudiant ne doit pas voter plusieurs fois pour un même droit de vote.
5. Les comités ne doivent accéder qu'à leurs élections attribuées.
6. Les résultats ne doivent pas être visibles avant leur publication officielle.
7. Les choix individuels ne doivent jamais être exposés à l'administration.
8. Les données de production doivent être sauvegardées.
9. Les secrets ne doivent jamais être intégrés au dépôt Git.
10. Les décisions électorales réglementaires doivent être validées par l'établissement.

# 14. Feuille de route

| Phase    | Objectif                                  |
| -------- | ----------------------------------------- |
| Phase 1  | Infrastructure et authentification        |
| Phase 2  | Gestion administrative des étudiants     |
| Phase 3  | Gestion des comités et permissions       |
| Phase 4  | Création et configuration des élections |
| Phase 5  | Gestion des candidatures                  |
| Phase 6  | Architecture de vote sécurisé           |
| Phase 7  | Participation et bulletins                |
| Phase 8  | Dépouillement, audit et résultats       |
| Phase 9  | Interface frontend complète              |
| Phase 10 | Tests, validation et déploiement         |

# 15. Conclusion

APEX DIGITAL CAMPUS ambitionne de devenir un outil numérique structurant pour la communauté de l'IAI-Cameroun.

APEX VOTE constitue la première pierre de cette vision.

Le développement privilégie une architecture évolutive, une sécurité rigoureuse, une expérience utilisateur accessible et une organisation institutionnelle cohérente.

L'objectif final n'est pas simplement de remplacer le vote papier par un formulaire numérique, mais de construire un véritable système électoral dont les opérations pourront être contrôlées, auditées et vérifiées.

**APEX DIGITAL CAMPUS — Construire aujourd'hui le campus numérique de demain.**
