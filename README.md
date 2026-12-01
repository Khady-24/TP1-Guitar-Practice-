#  Guitar Practice Cloud

**Le réseau social des backing tracks pour guitaristes.** Chaque musicien
dépose ses pistes d'accompagnement, choisit lesquelles publier, en partage
d'autres en privé avec ses amis, et découvre celles de la communauté.

Projet Angular + Node.js réalisé du TP1 au TP6 (le mini-projet couvre les TP4 à TP6).

##  Vidéo de démonstration

**▶ [Voir la démonstration sur YouTube](https://youtu.be/u42eMmn4eL4)** (3 min 52)

[![Vidéo de démonstration de Guitar Practice Cloud](https://img.youtube.com/vi/u42eMmn4eL4/hqdefault.jpg)](https://youtu.be/u42eMmn4eL4)

Deux comptes, Alice et Bruno : upload avec style et tags, publication, famille
de tag, recherche, invitation d'ami, partage d'une piste privée, écoute et
téléchargement chez l'ami, fil d'activité, puis arrêt du partage.

## Aperçu

| Ma bibliothèque | Partager avec des amis |
|---|---|
| ![Ma bibliothèque : upload, badges 🔒/🌍, tags et destinataires](docs/screenshots/01-bibliotheque.png) | ![Panneau de partage avec les amis à cocher](docs/screenshots/02-partage.png) |

| Découvrir | Une « famille » de tag |
|---|---|
| ![Récemment ajoutés et recherche](docs/screenshots/03-decouvrir.png) | ![Toutes les pistes portant un tag](docs/screenshots/04-famille-tag.png) |

| Amis | Partagés avec moi | Activité des amis |
|---|---|---|
| ![Recherche de musiciens et invitations](docs/screenshots/05-amis.png) | ![Pistes partagées par mes amis](docs/screenshots/06-partages.png) | ![Fil d'activité](docs/screenshots/07-activite.png) |

## Fonctionnalités

- **Bibliothèque personnelle** : upload (MP3, WAV, OGG, M4A, 25 Mo max) avec
  barre de progression, lecture, téléchargement, suppression.
- **Public ou privé** : chaque piste est privée par défaut ; un clic sur le
  badge 🔒/🌍 la publie ou la repasse en privé.
- **Style et tags** : un style (liste + « Autre… » en texte libre) et des tags
  libres qui regroupent les pistes en « familles ».
- **Découvrir** : les pistes publiques « Récemment ajoutées » et un moteur de
  recherche par texte, par style et par tag.
- **Amis** : recherche de musiciens, invitations (envoyer, accepter, refuser,
  annuler), retrait d'un ami.
- **Partage privé** : partager une piste privée avec certains amis seulement,
  et **stopper le partage** à tout moment.
- **Partagés avec moi** : les pistes que mes amis m'ont partagées.
- **Activité** : le fil de ce que mes amis publient ou partagent avec moi.

## Points originaux

- **Une seule règle d'accès pour toute l'application.** `canAccess` (pour une
  piste) et `accessFilter` (le même critère en requête MongoDB) décident qui
  peut écouter quoi : le propriétaire, tout le monde si la piste est publique,
  les amis à qui elle est partagée. Des tests vérifient que les deux formes
  restent d'accord. Une piste inaccessible répond **404 et non 403**, pour ne
  pas révéler qu'une piste privée existe.
- **Tags « familles » cliquables.** Un clic sur `#échauffement` affiche toute
  la famille ; le filtre est dans l'URL (`/discover?tag=échauffement`), donc
  le lien se partage et le bouton retour fonctionne.
- **Style « Autre » intelligent.** On choisit un style dans la liste ou on
  précise le sien (« Bossa nova ») ; en recherche, « Autres styles » regroupe
  tous les styles hors liste.
- **Un partage qui se stoppe vraiment.** Retirer un ami (✕) lui coupe l'accès
  immédiatement : audio, page « Partagés » et fil d'activité. Retirer un ami
  de sa liste stoppe tous les partages entre vous, dans les deux sens.
- **Un fil d'activité honnête.** Il ne montre que ce que l'on peut réellement
  écouter : une piste repassée en privé ou un partage stoppé disparaît du fil.
- **Invitation croisée.** Si Alice invite Bob alors que Bob l'avait déjà
  invitée, ils deviennent amis directement, sans doublon.
- **Respect de la vie privée.** L'email des autres utilisateurs n'est jamais
  renvoyé par l'API (on peut chercher un email exact, pas parcourir les
  adresses) ; un ami qui reçoit une piste ne voit pas avec qui d'autre elle
  est partagée.
- **127 tests automatisés**, dont des tests d'intégration sur un **vrai
  MongoDB lancé en mémoire** : la base Atlas n'est jamais touchée.

## Technologies

| Frontend | Backend |
|---|---|
| Angular 22 (composants standalone, Signals, Reactive Forms, contrôle de flux `@if`/`@for`) | Node.js, Express 5 |
| Angular Material (snackbar) | MongoDB Atlas + Mongoose 9 |
| Vitest | JWT (authentification), bcrypt (mots de passe), Multer (uploads) |
| | `node:test` + `mongodb-memory-server` |

```text
backend/src/
├── routes/        auth, users, tracks, friends, activity
├── models/        User, Track, Friendship, Activity
├── middleware/    auth (JWT), upload (Multer)
└── utils/         règle d'accès, amis, normalisation des champs, styles

frontend-starter/src/app/
├── components/    bibliothèque, découvrir, partagés, activité, amis, profil, connexion
└── shared/        services HTTP, modèles, guard, intercepteur, lecteur audio
```

## Installation et lancement

Prérequis : Node.js 22 ou plus récent, un compte MongoDB Atlas
([ATLAS_SETUP.md](ATLAS_SETUP.md)).

**Backend** (terminal 1) :

```bash
cd backend
cp .env.example .env    # puis renseigner MONGODB_URI et JWT_SECRET
npm install
npm start               # http://localhost:3000/api/health
```

**Frontend** (terminal 2) :

```bash
cd frontend-starter
npm install
npm start               # http://localhost:4200
```

Compte de démonstration : `demo@example.com` / `Demo1234!`. Pour essayer les
amis et le partage, créer un second compte dans une fenêtre de navigation privée.

Après une modification du **backend**, l'arrêter (Ctrl+C) puis relancer
`npm start` : Node ne recharge pas le code (le frontend, lui, se recharge seul).

## Tests

```bash
cd backend && npm test            # 65 tests : unitaires + intégration
cd frontend-starter && npm test   # 62 tests : services et composants
```

Les tests backend démarrent un MongoDB en mémoire (`mongodb-memory-server`) et
un dossier d'uploads temporaire : ils n'ont pas besoin du fichier `.env`. Le
premier lancement télécharge le binaire MongoDB. La version 7.0 est épinglée
dans `backend/package.json` (MongoDB 8.2 exige macOS 14 ou plus récent).

## Documentation

- [REPORT.md](REPORT.md) : rapport du mini-projet (travail effectué, choix
  techniques, fonctionnalités, résultats détaillés des tests, difficultés) ;
- [API_CONTRACT.md](API_CONTRACT.md) : toutes les routes de l'API, avec
  paramètres, réponses et erreurs ;
- [docs/PLAN_TD4.md](docs/PLAN_TD4.md) : plan et découpage du mini-projet ;
- [SUJET_ETUDIANT_TP1.md](SUJET_ETUDIANT_TP1.md),
  [SUJET_ETUDIANT_TP2.md](SUJET_ETUDIANT_TP2.md),
  [SUJET_ETUDIANT_TP3.md](SUJET_ETUDIANT_TP3.md) : sujets des TP1 à TP3.

| Tag Git | Contenu |
|---|---|
| `TD1` → `TD3` | Prototype : authentification, upload, liste paginée, lecture, suppression, tests |
| `TD4` | Public/privé, style et tags, recherche, « Récemment ajoutés » |
| `TD5` | Amis et invitations |
| `TD6` | Partage entre amis, activité, téléchargement, rapport |

Aucun fichier uploadé, fichier `.env` ni dossier `node_modules` n'est versionné.
