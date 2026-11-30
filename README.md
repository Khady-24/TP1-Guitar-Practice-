# Guitar Practice Cloud — package étudiant

Ce dépôt contient uniquement les ressources nécessaires aux trois TP :
`backend/` et `frontend-starter/`, ainsi que les sujets et documents utiles.

## Mini-projet (TP4 → TP6)

À partir du TP4, l'application est devenue un **mini réseau social de partage
de backing tracks** : pistes publiques ou privées, style et tags, recherche,
« Récemment ajoutés », amis (invitations), partage d'une piste privée avec
certains amis (et arrêt du partage), page « Partagés avec moi », fil
d'activité des amis et téléchargement.

- [REPORT.md](REPORT.md) : rapport du mini-projet (travail effectué, choix techniques, fonctionnalités, résultats des tests) ;
- [docs/PLAN_TD4.md](docs/PLAN_TD4.md) : plan et découpage en étapes ;
- [API_CONTRACT.md](API_CONTRACT.md) : toutes les routes, y compris celles du mini-projet.

## Prérequis

- Node.js 22 ou plus récent ;
- un compte MongoDB Atlas par binôme ;
- Git et un navigateur récent.
- Un IDE de qualité
- Recommandé : un abonnement à un 

Consulter [ATLAS_SETUP.md](ATLAS_SETUP.md) pour créer la base de données.

## Démarrer le backend

```bash
cd backend
cp .env.example .env
```

Renseigner dans `.env` l’URI MongoDB Atlas et le secret JWT. Ne jamais publier
ce fichier ni copier un secret dans le code Angular.

```bash
npm install
npm start
```

Le backend écoute normalement sur `http://localhost:3000`.

## Démarrer le frontend

Dans un autre terminal :

```bash
cd frontend-starter
npm install
npm start
```

Ouvrir `http://localhost:4200`. Le compte de démonstration est
`demo@example.com` / `Demo1234!`.

Après toute modification du **backend**, l'arrêter (Ctrl+C) et relancer
`npm start` : Node ne recharge pas le code. Le frontend, lui, se recharge seul.

## Lancer les tests

```bash
cd backend && npm test            # API : unitaires + intégration
cd frontend-starter && npm test   # Angular : Vitest
```

Les tests backend lancent un MongoDB **en mémoire** (`mongodb-memory-server`) :
ils n'utilisent jamais la base Atlas et n'ont pas besoin du fichier `.env`.
Le premier lancement télécharge le binaire MongoDB, ce qui peut prendre un moment. La
version 7.0 est épinglée dans `backend/package.json`, car MongoDB 8.2 exige
macOS 14 ou plus récent.

## Documents de travail

- [SUJET_ETUDIANT_TP1.md](SUJET_ETUDIANT_TP1.md), [SUJET_ETUDIANT_TP2.md](SUJET_ETUDIANT_TP2.md) et [SUJET_ETUDIANT_TP3.md](SUJET_ETUDIANT_TP3.md) : missions des trois séances ;
- [API_CONTRACT.md](API_CONTRACT.md) : endpoints, authentification et formats échangés ;
- [RAPPORT_IA_MODELE.md](RAPPORT_IA_MODELE.md) : modèle de compte rendu.
- [CONSEILS_POUR_UTIISER_ASSISTANT_AI.md](CONSEILS_POUR_UTIISER_ASSISTANT_AI.md) : utiliser correctement un assistant IA, quel que soit l’outil choisi.

Le backend contient également ses propres consignes pour les assistants :
[`backend/AGENTS.md`](backend/AGENTS.md), [`backend/CLAUDE.md`](backend/CLAUDE.md),
[`backend/GEMINI.md`](backend/GEMINI.md) et
[`backend/best-practices.md`](backend/best-practices.md). Elles couvrent
Node.js, Express, Mongoose, MongoDB, l’authentification, Multer, les uploads,
les logs et les tests.

Les fichiers audio présents dans `frontend-starter/fichiers-audio-de-test/` sont
des fixtures fournies pour les essais. Aucun fichier uploadé, dossier de
dépendances (`node_modules`), fichier `.env` ou identifiant local n’est inclus.
