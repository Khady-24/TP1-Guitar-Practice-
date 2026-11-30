# Rapport du mini-projet — Guitar Practice Cloud (TP4 → TP6)

## 1. Présentation

À partir du prototype des TP1 à 3 (gestion des utilisateurs, upload, liste et
lecture de backing tracks), l'application est devenue un **mini réseau social
de partage de backing tracks** pour guitaristes :

- chaque musicien gère sa bibliothèque et décide, piste par piste, si elle est
  **privée** ou **publique** ;
- les pistes publiques de tous sont visibles dans « Récemment ajoutés » et
  trouvables par un **moteur de recherche** (texte, style, tag) ;
- les musiciens deviennent **amis** par invitation ;
- une piste privée peut être **partagée avec certains amis**, et ce partage
  peut être **stoppé** à tout moment ;
- chacun suit l'**activité de ses amis** et peut **télécharger** les pistes
  auxquelles il a accès.

Stack inchangée : Angular 22 (composants standalone, Signals, Reactive Forms)
côté frontend ; Node.js, Express 5, Mongoose 9, MongoDB Atlas, Multer et JWT
côté backend.

## 2. Travail effectué

Le travail a été préparé avec l'assistant IA (fonctionnalités, interfaces,
choix techniques, découpage), puis réalisé en étapes, chacune sur sa branche
avec ses tests. Le plan est conservé dans [docs/PLAN_TD4.md](docs/PLAN_TD4.md).

| Étape | Contenu | Branche / tag |
|---|---|---|
| 0 | Robustesse : erreur JSON claire si un fichier audio manque, suppression possible d'une piste sans fichier, dossier d'uploads indépendant du dossier courant, découpage du backend en modules | `feat/td4` |
| 1 | Visibilité public/privé, style et tags, « Récemment ajoutés », recherche, page *Découvrir* | `feat/td4`, tag `TD4` |
| 2 | Amis : recherche d'utilisateurs, invitations, acceptation/refus/annulation, retrait | `feat/friends` |
| 3 | Partage avec des amis et arrêt du partage, page *Partagés avec moi*, fil d'*Activité*, téléchargement | `feat/sharing` |
| 4 | Finitions (`.env.example`, README) et ce rapport | `feat/report` |

Ajustements décidés en cours de route :

- **BPM et tonalité retirés** des métadonnées (jugés inutiles), au profit des
  **tags cliquables** : un clic sur `#jam` affiche toute la « famille » de ce tag.
- **Style « Autre »** : liste de styles prédéfinis + « Autre… » avec un champ
  libre (ex. « Bossa nova ») ; dans la recherche, « Autres styles » regroupe
  tous les styles hors liste.

## 3. Fonctionnalités implémentées

### Exigences de la consigne

| Exigence | Réalisation |
|---|---|
| Un fichier public peut être recherché et trouvé par tout le monde | Visibilité `public` ; recherche `GET /api/tracks/search` |
| Afficher « fichiers récemment ajoutés » | Bloc « Récemment ajoutés » de *Découvrir* (`GET /api/tracks/recent`) |
| Un fichier peut être privé | Visibilité `private` par défaut, bascule 🔒/🌍 sur chaque piste |
| Le partager avec des amis | Bouton 🤝 : cases à cocher parmi mes amis (`PUT /api/tracks/:id/shares`) |
| Inviter / ajouter / supprimer des amis | Page *Amis* : recherche, Inviter, Accepter/Refuser, Annuler, Retirer |
| Voir l'activité des amis | Page *Activité* (`GET /api/activity`) |
| Stopper un partage | ✕ à côté du nom de l'ami sur la carte, ou décocher dans le panneau |
| « Search files » | Texte libre (titre, nom de fichier, style, tags, description), filtre par style, filtre par tag |
| Tests unitaires des nouvelles fonctionnalités | 63 tests backend et 54 tests frontend ajoutés (section 6) |
| Rapport `REPORT.md` | Ce document |

### Fonctionnalités supplémentaires

- **Téléchargement** d'une piste accessible, sous son nom d'origine.
- **Tags cliquables** et lien partageable `/discover?tag=…`.
- **Invitation croisée** : si Alice invite Bob alors que Bob l'avait déjà
  invitée, ils deviennent amis directement.
- **Retirer un ami stoppe tous les partages** entre les deux personnes.
- **Fil d'activité cohérent** : un événement disparaît si la piste est
  repassée en privé, si le partage est stoppé ou si la piste est supprimée.

## 4. Interfaces

Navigation : **Ma bibliothèque · Découvrir · Partagés · Activité · Amis · Profil**.

| Page | Contenu |
|---|---|
| Ma bibliothèque | Formulaire d'upload (titre, fichier, visibilité, style + « Autre », tags). Cartes avec badge 🔒/🌍 cliquable, tags cliquables, « 🤝 Partagée avec Bob ✕ », boutons ▶ lire, 🤝 partager, ⬇ télécharger, 🗑 supprimer. Panneau de partage avec cases à cocher |
| Découvrir | « Récemment ajoutés » (pistes publiques, avec leur auteur) et recherche (texte, style, tag). Badges : 🌍 Publique, 🔒 Privée (la vôtre), 🤝 Partagée avec vous |
| Partagés | Pistes que mes amis ont partagées avec moi, avec lecture et téléchargement |
| Activité | « Vera a partagé « Jam » avec vous », « Ugo a publié « Riff » », avec lecture |
| Amis | Recherche de musiciens (bouton adapté à la relation : Inviter, Invitation envoyée, Accepter/Refuser, ✓ Ami) ; invitations reçues, mes amis, invitations envoyées |

Une navigation par onglets a été préférée à un tableau de bord unique : chaque
page a un rôle clair, et elle est plus simple à tester et à présenter.

## 5. Choix techniques

### Organisation du backend

L'ancien `app.js` (462 lignes) a été découpé, sans changer le comportement
des routes existantes :

```text
backend/src/
├── app.js              assemble middlewares, routeurs et gestion d'erreurs
├── middleware/         auth.js (JWT), upload.js (Multer)
├── routes/             auth, users, tracks, friends, activity
├── models/             User, Track, Friendship, Activity
└── utils/              access.js, friends.js, trackFields.js, styles.js
```

Les fonctions de `utils/` sont **pures** (sans base de données), donc testables
unitairement.

### Modèle de données

| Modèle | Champs ajoutés ou créés | Remarques |
|---|---|---|
| `Track` | `visibility`, `style`, `tags`, `description`, `sharedWith` | Index pour « mes pistes », « récemment ajoutés », filtre par tag et « partagés avec moi » |
| `Friendship` (nouveau) | `requester`, `recipient`, `status` (`pending`/`accepted`), `pairKey`, `acceptedAt` | **Un seul document** par paire d'utilisateurs ; `pairKey` (les deux ids triés) porte un index unique |
| `Activity` (nouveau) | `actor`, `type` (`published`/`shared`), `track`, `recipients` | Enregistré au moment de l'action |

### Règle d'accès unique

Toute la sécurité de lecture repose sur une seule règle, écrite sous deux
formes testées pour rester équivalentes (`utils/access.js`) :

- `canAccess(track, userId)` : vérifie une piste déjà chargée (audio, fil d'activité) ;
- `accessFilter(userId)` : le même critère en filtre MongoDB (recherche).

Une piste est lisible par son **propriétaire**, par **tous si elle est
publique**, et par les **amis listés dans `sharedWith`**. Seul le propriétaire
peut la modifier, la partager ou la supprimer. Une piste inaccessible répond
**404 et non 403**, pour ne pas révéler l'existence d'une piste privée.

### Partage et activité

- `PUT /tracks/:id/shares` reçoit la **liste complète** des destinataires.
  L'interface (cases à cocher) n'a ainsi qu'un appel à faire, et une liste
  vide stoppe tous les partages. Le serveur vérifie que chaque destinataire
  est bien un ami.
- `DELETE /tracks/:id/shares/:userId` stoppe le partage avec un seul ami (✕).
- Le fil d'activité ne pouvait pas être déduit des pistes seules : une piste
  n'a qu'une date de création, pas de date de partage. D'où le modèle
  `Activity`. À la lecture, chaque événement est filtré par `canAccess` : le
  fil ne montre que ce que l'utilisateur peut réellement écouter.

### Recherche

- Expression régulière **échappée** et insensible à la casse : « blu » trouve
  « Blues », et une saisie comme `(live)` ou `.*` est cherchée comme du texte,
  jamais interprétée.
- Le filtre par tag utilise l'égalité sur le tableau (`{ tags: "jam" }`),
  servie par un index.
- Ce choix (plutôt qu'un index texte MongoDB) permet la correspondance
  partielle, utile sur un petit volume.

### Confidentialité et sécurité

- L'**email des autres utilisateurs n'est jamais renvoyé**. La recherche
  d'utilisateurs accepte un fragment de nom ou un **email exact** : on peut
  vérifier une adresse connue, pas parcourir la liste des adresses.
- La liste `sharedWith` n'est envoyée **qu'au propriétaire** : un ami qui
  reçoit une piste ne voit pas avec qui d'autre elle est partagée.
- Les champs envoyés par le navigateur passent par une **liste blanche**
  (`pickTrackFields`) : `ownerId`, `storedName` ou `size` sont ignorés.
- Les identifiants sont vérifiés avec `mongoose.isValidObjectId` avant chaque
  recherche.
- Les pistes créées avant le TP4 n'ont pas de visibilité enregistrée : elles
  sont considérées comme **privées**, donc rien n'a été publié sans action de
  l'utilisateur.

### Frontend

- Un service par ressource (`TrackService`, `FriendService`,
  `ActivityService`) ; les composants ne font jamais d'appel HTTP directement.
- État local en **Signals** ; formulaires en **Reactive Forms**.
- Le tag sélectionné dans *Découvrir* est stocké dans l'URL (`?tag=`), ce qui
  permet le lien depuis la bibliothèque, le bouton retour et le partage du lien.
- `TrackPlayer` regroupe la lecture et le téléchargement des pages
  *Partagés* et *Activité*. L'audio exige le JWT : il est récupéré en `Blob`
  puis lu ou enregistré via une URL d'objet, libérée ensuite.
- L'identifiant de l'utilisateur est lu dans le JWT stocké
  (`AuthService.userId`), **uniquement pour l'affichage** (badge « la vôtre » /
  « partagée avec vous ») : c'est l'API qui vérifie les droits.

## 6. Tests

### Lancer les tests

```bash
cd backend && npm test            # node:test
cd frontend-starter && npm test   # Vitest
```

Les tests d'intégration du backend lancent un **MongoDB en mémoire**
(`mongodb-memory-server`) et écrivent les fichiers dans un dossier temporaire
(`UPLOADS_DIR`) : ils n'utilisent jamais la base Atlas ni le dossier
d'uploads réel. Ils envoient de vraies requêtes HTTP à l'application Express
(inscription, upload multipart, appels JSON).

### Résultats (30/11/2026, branche `feat/report`)

**Backend : 65 tests, 65 réussis, 0 échec.**

| Fichier | Tests | Contenu |
|---|---:|---|
| `test/api.test.js` | 2 | Existant (TP1–3) : santé de l'API, schémas |
| `test/utils.test.js` | 22 | Unitaires : `canAccess`/`accessFilter` (propriétaire, public, partage), normalisation des tags, liste blanche des champs, échappement des regex, filtre de style « Autre », `pairKey`, statut d'une relation, validation des schémas, `toPublicTrack` (pas de `storedName`, `sharedWith` réservé au propriétaire) |
| `test/tracks.test.js` | 15 | Intégration : upload avec métadonnées, privé par défaut, nettoyage du fichier si validation refusée, accès à l'audio, PATCH réservé au propriétaire, récemment ajoutés, recherche (fragment, style, « Autre », tag, caractères spéciaux), fichier absent → 404 JSON, suppression d'une piste sans fichier, JWT obligatoire |
| `test/friends.test.js` | 11 | Intégration : invitation envoyée/reçue, acceptation (par le destinataire uniquement), refus, annulation, réinvitation, doublons, s'inviter soi-même, invitation croisée, retrait, recherche d'utilisateurs (statuts, email exact uniquement, email jamais renvoyé) |
| `test/sharing.test.js` | 15 | Intégration : partage avec un ami, refus avec un non-ami, réservé au propriétaire, arrêt du partage (un ami, tous), retrait d'un ami → partages stoppés dans les deux sens, `sharedWith` invisible pour le destinataire, page « Partagés avec moi », recherche des pistes partagées, fil d'activité (publications, partages, masquage après arrêt du partage, passage en privé ou suppression), téléchargement en pièce jointe |

**Frontend : 62 tests, 62 réussis, 0 échec (12 fichiers).**

| Fichier | Tests | Contenu |
|---|---:|---|
| `auth.guard.spec.ts`, `auth.interceptor.spec.ts`, `auth.service.spec.ts` | 6 | Existants (TP3) |
| `track.service.spec.ts` | 11 | 2 existants + récents, recherche (critères vides non envoyés), upload avec métadonnées, PATCH, partagés avec moi, PUT/DELETE des partages, téléchargement |
| `friend.service.spec.ts` | 6 | Liste, recherche, invitation, acceptation, refus/annulation, retrait |
| `activity.service.spec.ts` | 3 | Fil d'activité ; lecture de l'identifiant dans le JWT (valide, absent, mal formé) |
| `music.spec.ts` | 2 | Normalisation des tags, style « Autre » |
| `tracks-page.spec.ts` | 9 | Badge et bascule de visibilité (succès, refus de l'API), lien des tags, champ « Autre », affichage des destinataires, panneau de partage (cases cochées, enregistrement), arrêt du partage depuis la carte |
| `discover-page.spec.ts` | 9 | Chargement initial, recherche, filtre par tag via l'URL, clic sur un tag, effacement, erreur de l'API, badges public / la vôtre / partagée avec vous |
| `friends-page.spec.ts` | 9 | Listes, validation de la recherche, bouton adapté à chaque statut, invitation puis rafraîchissement, acceptation, refus, retrait avec et sans confirmation, erreur de l'API |
| `shared-page.spec.ts` | 4 | Liste avec l'auteur, état vide, pagination, téléchargement |
| `activity-page.spec.ts` | 3 | Phrases « a partagé … avec vous » / « a publié … », état vide, erreur de l'API |

Le build de production Angular (`ng build`) réussit sans avertissement.

Ces tests vérifient l'API et les composants isolément. L'ensemble des
fonctionnalités a en plus été vérifié manuellement dans le navigateur, avec
deux comptes (invitation, partage puis arrêt du partage, activité) ; il
n'existe pas de test de bout en bout automatisé.

## 7. Difficultés rencontrées

- **Fichiers audio disparus (404 à la lecture).** Le projet était sur le
  Bureau, synchronisé par iCloud, qui avait remplacé des fichiers uploadés par
  des fichiers fantômes `.icloud`. MongoDB connaissait la piste mais le
  fichier n'était plus sur le disque, d'où un 404 HTML peu parlant. Le projet
  a été déplacé hors iCloud, les fichiers ont été restaurés depuis leurs
  originaux, et le backend renvoie désormais un message clair
  (« Fichier audio absent du serveur ») et permet de supprimer une telle piste.
- **Mauvaise version lancée.** Un ancien backend et une copie du tag `TD1`
  tournaient en même temps que la bonne version. Après vérification des
  dossiers de travail des processus, on a repris le dépôt à jour (tag `TD3`)
  dans `~/Projets`.
- **Backend non redémarré.** Après une modification, le frontend se recharge
  seul mais pas Node : l'ancien backend renvoyait des pistes sans `tags`, et
  l'affichage plantait (cartes vides). La consigne « redémarrer le backend
  après chaque modification » a été ajoutée au README.
- **MongoDB en mémoire incompatible.** La version 8.2 téléchargée par défaut
  exige macOS 14 (machine en macOS 13.4) ; la version 7.0 a été épinglée dans
  `backend/package.json`.

## 8. Limites et pistes d'amélioration

- **Favoris** (bonus prévu) : non réalisés.
- **Pas de temps réel** : invitations et activité apparaissent après
  rechargement ou clic sur « Actualiser » (pas de WebSocket ni de compteur
  dans la navigation).
- **Fil d'activité non paginé** : les 20 derniers événements accessibles.
- **Liste des styles dupliquée** entre `backend/src/utils/styles.js` et
  `frontend-starter/src/app/shared/music.ts` (un commentaire le signale) ; une
  route `GET /api/styles` éviterait cette duplication.
- **Contenu des fichiers non analysé** : le type MIME envoyé par le navigateur
  est contrôlé, pas le contenu réel du fichier.
- **Pas de tests de bout en bout** (Playwright par exemple) pour les parcours
  à deux comptes.
- Les fichiers d'instructions de `frontend-starter/` (`CLAUDE.md`,
  `AGENTS.md`) interdisent encore de modifier `backend/`, règle valable pour
  les TP1–3 mais plus pour le mini-projet.

## 9. Documents associés

- [API_CONTRACT.md](API_CONTRACT.md) : toutes les routes, avec paramètres,
  réponses et erreurs ;
- [docs/PLAN_TD4.md](docs/PLAN_TD4.md) : plan et découpage ;
- [README.md](README.md) : installation, démarrage et tests.
