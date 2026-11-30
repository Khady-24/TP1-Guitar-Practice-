# Plan du mini-projet (TP4 → TP6)

Branche de travail : `feat/td4` (partie de `main` = tag `TD3`).

## Objectif

Transformer Guitar Practice Cloud en **mini réseau social de partage de
backing tracks** : chaque musicien gère sa bibliothèque, publie certaines
pistes, en partage d'autres avec ses amis et découvre celles de la communauté.

## Fonctionnalités retenues

| # | Fonctionnalité | Détail |
|---|---|---|
| A | Visibilité | Une piste est `private` (défaut) ou `public`, modifiable après l'upload |
| B | Métadonnées | Style, tags (mots-clés libres qui regroupent des pistes en « familles »), description. BPM et tonalité retirés à la demande |
| C | Récemment ajoutés | Dernières pistes publiques de tous les utilisateurs |
| D | Recherche | Texte libre, style, tag exact (clic sur un tag) parmi les pistes accessibles |
| E | Amis | Recherche d'utilisateurs, invitation, acceptation/refus, suppression |
| F | Partage privé | Partager une piste privée avec des amis, révoquer le partage |
| G | Activité des amis | Fil des pistes publiées ou partagées par mes amis |
| H | Téléchargement | Télécharger une piste accessible |
| Bonus | Favoris | Si le temps le permet |

**Règle d'accès unique** (`canAccess`) : une piste est lisible par son
propriétaire, par tout le monde si elle est publique, et par les
utilisateurs listés dans `sharedWith`. Seul le propriétaire peut la modifier,
la partager ou la supprimer.

## Interface

Navigation par onglets : **Ma bibliothèque** · **Découvrir** · **Partagés** ·
**Activité** · **Amis** · **Profil**.

## Choix techniques

- Backend découpé en modules : `middleware/` (auth, upload), `routes/`
  (auth, users, tracks, friends), `utils/` (règles d'accès, normalisation).
- Le dossier des uploads est calculé depuis l'emplacement du backend (et non
  depuis le dossier courant) et peut être surchargé par `UPLOADS_DIR`.
- Recherche par expression régulière échappée et insensible à la casse
  (correspondance partielle : « blu » trouve « Blues »).
- Tests backend d'intégration avec `mongodb-memory-server` (MongoDB en
  mémoire, Atlas n'est jamais touché) + tests unitaires des fonctions pures.
- Tests frontend Vitest avec `HttpTestingController`.
- `API_CONTRACT.md` mis à jour à chaque nouvelle route.

## Étapes

| Étape | Contenu | Statut |
|---|---|---|
| 0 | Robustesse : 404 JSON si le fichier audio manque, suppression possible d'une piste sans fichier, dossier d'uploads indépendant du dossier courant | ✅ |
| 1 | Visibilité, métadonnées, `canAccess`, récemment ajoutés, recherche, page *Découvrir*, badge et bascule 🔒/🌍 | ✅ |
| 2 | Amis : recherche d'utilisateurs, invitations, acceptation/refus, suppression, page *Amis* | ✅ |
| 3 | Partage avec des amis + révocation, *Partagés avec moi*, *Activité*, téléchargement | ✅ |
| 4 | Finitions (`.env.example`, README), `REPORT.md` avec résultats des tests. Bonus favoris non réalisé | ✅ |
