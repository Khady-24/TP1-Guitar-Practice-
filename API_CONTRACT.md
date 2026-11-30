# Contrat HTTP - TP1 → TP6

Base : `/api`. Sauf inscription et connexion, envoyer `Authorization: Bearer <token>`.

Le contrat HTTP ne dépend pas du choix de persistance : le backend fourni utilise Mongoose et MongoDB. MongoDB conserve les utilisateurs et métadonnées ; les octets des fichiers audio restent sur le disque du serveur.

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/health` | - | `{ "status": "ok" }` |
| POST | `/auth/register` | `{name,email,password}` | `201 {token,user}` |
| POST | `/auth/login` | `{email,password}` | `200 {token,user}` |
| GET | `/users/me` | JWT | `200 User` |
| PUT | `/users/me` | `{name}` + JWT | `200 User` |
| GET | `/tracks?page=1&limit=5` | JWT | `Page<Track>` (mes pistes) |
| GET | `/tracks/recent?limit=8` | JWT | `200 Track[]` (TP4) |
| GET | `/tracks/search?q=&style=&tag=&page=1&limit=5` | JWT | `Page<Track>` (TP4) |
| GET | `/tracks/shared-with-me?page=1&limit=5` | JWT | `Page<Track>` (TP6) |
| POST | `/tracks` | multipart : `audio`, `title` + métadonnées facultatives | `201 Track` |
| PATCH | `/tracks/:id` | JSON partiel + JWT | `200 Track` (TP4) |
| PUT | `/tracks/:id/shares` | `{userIds}` + JWT | `200 Track` (TP6) |
| DELETE | `/tracks/:id/shares/:userId` | JWT | `200 Track` (TP6) |
| GET | `/tracks/:id/audio?download=1` | JWT | flux audio (`download=1` : pièce jointe, TP6) |
| DELETE | `/tracks/:id` | JWT | `204` (bonus) |
| GET | `/users/search?q=` | JWT | `200 UserSearchResult[]` (TP5) |
| GET | `/friends` | JWT | `200 FriendLists` (TP5) |
| POST | `/friends/requests` | `{userId}` + JWT | `201 Friendship` ou `200` si invitation croisée (TP5) |
| POST | `/friends/requests/:id/accept` | JWT | `200 Friendship` (TP5) |
| DELETE | `/friends/requests/:id` | JWT | `204` refus ou annulation (TP5) |
| DELETE | `/friends/:userId` | JWT | `204` retrait d'un ami (TP5) |
| GET | `/activity?limit=20` | JWT | `200 ActivityEvent[]` (TP6) |

`Page<Track>` contient `items`, `page`, `limit` (1 à 20), `total` et `pages`. Formats acceptés : MP3, WAV, OGG et M4A, 25 Mo maximum.

Erreurs courantes : `400` validation, `401` authentification, `404` ressource, `409` email déjà utilisé ou relation déjà existante.

## Objet `Track`

```json
{
  "id": "6ae829c4b7134b6ec8e0ebc6",
  "ownerId": "6ab00a0fb3c48d90f3c625ee",
  "owner": { "id": "6ab00a0fb3c48d90f3c625ee", "name": "Alice" },
  "title": "Blues in A",
  "originalName": "blues.mp3",
  "mimeType": "audio/mpeg",
  "size": 97009,
  "visibility": "private",
  "style": "Blues",
  "tags": ["échauffement", "jam du mardi"],
  "description": "",
  "createdAt": "2026-11-30T21:00:00.000Z"
}
```

- `owner` n'est présent que dans `/tracks/recent`, `/tracks/search` et `/tracks/shared-with-me` (listes qui mélangent plusieurs utilisateurs). L'email du propriétaire n'est jamais exposé.
- `sharedWith` (`[{ "id", "name" }]`, TP6) n'est envoyé **qu'au propriétaire** : `GET /tracks`, `POST /tracks`, `PATCH /tracks/:id` et les routes de partage. Un ami qui reçoit une piste ne voit pas avec qui d'autre elle est partagée.
- Les pistes créées avant le TP4 n'ont pas de visibilité enregistrée : elles sont considérées comme `private`.

## Métadonnées d'une piste (TP4)

| Champ | Type | Règle |
|---|---|---|
| `visibility` | `"private"` \| `"public"` | `private` par défaut |
| `style` | texte | 40 caractères max. Le frontend propose une liste fixe + « Autre » (texte libre précisé par l'utilisateur, ou `Autre` s'il ne précise rien) |
| `tags` | liste de textes | mots-clés libres choisis par le propriétaire pour regrouper ses pistes en « familles ». 10 max, 30 caractères chacun, mis en minuscules, doublons retirés. En multipart : chaîne séparée par des virgules (`"échauffement, jam du mardi"`) |
| `description` | texte | 500 caractères max |

Tout autre champ envoyé (`ownerId`, `storedName`, `size`…) est ignoré.

## Règle d'accès (TP4)

Une piste est **lisible** (audio, recherche) par son propriétaire, par tout utilisateur connecté si elle est `public`, et (TP6) par les amis listés dans `sharedWith`. Seul le propriétaire peut la **modifier** ou la **supprimer**. Une piste inaccessible répond `404` (et non `403`) pour ne pas révéler son existence.

## Détail des routes ajoutées ou modifiées au TP4

### `GET /tracks/recent`

- Auth : JWT.
- Paramètre : `limit` (1 à 20, défaut 8).
- `200` : tableau des dernières pistes **publiques** de tous les utilisateurs, de la plus récente à la plus ancienne, avec `owner`.
- Erreur : `401`.

### `GET /tracks/search`

- Auth : JWT.
- Paramètres (tous facultatifs) :
  - `q` : fragment de texte (100 caractères max), insensible à la casse, cherché dans `title`, `originalName`, `style`, `tags` et `description`. Les caractères spéciaux sont cherchés littéralement.
  - `style` : égalité exacte, insensible à la casse. La valeur spéciale `Autre` regroupe toutes les pistes dont le style est renseigné mais absent de la liste prédéfinie (Blues, Rock, Jazz, Funk, Metal, Pop, Reggae, Country, Latin, Soul — voir `backend/src/utils/styles.js`).
  - `tag` : tag exact (insensible à la casse) ; renvoie toute la « famille » de ce tag.
  - `page`, `limit` : pagination.
- Périmètre : mes pistes (y compris privées) + pistes publiques des autres + pistes partagées avec moi (TP6).
- `200` : `Page<Track>` avec `owner`, du plus récent au plus ancien. Sans critère, renvoie toutes les pistes accessibles.
- Erreur : `401`.

### `POST /tracks`

- Auth : JWT. Corps `multipart/form-data` : `audio` (fichier, obligatoire), `title`, puis les métadonnées facultatives ci-dessus.
- `201` : `Track`.
- Erreurs : `400` fichier absent, format refusé, fichier trop lourd ou métadonnée invalide (le fichier reçu est alors supprimé du disque) ; `401`.

### `PATCH /tracks/:id`

- Auth : JWT, propriétaire uniquement.
- Corps JSON partiel : `title` et/ou n'importe quelle métadonnée, par exemple `{ "visibility": "public" }`.
- `200` : `Track` mis à jour.
- Erreurs : `400` valeur invalide ; `401` ; `404` piste inconnue, identifiant mal formé ou piste d'un autre utilisateur.

### `GET /tracks/:id/audio`

- Auth : JWT, règle d'accès ci-dessus (avant le TP4 : propriétaire uniquement).
- Paramètre facultatif `download=1` (TP6) : ajoute `Content-Disposition: attachment; filename="<nom d'origine>"` pour que le navigateur enregistre le fichier.
- `200` : flux audio avec le `Content-Type` de la piste.
- Erreurs : `401` ; `404 { "message": "Piste inconnue" }` si la piste n'existe pas ou n'est pas accessible ; `404 { "message": "Fichier audio absent du serveur" }` si la métadonnée existe mais que le fichier a disparu du disque.

### `DELETE /tracks/:id`

- Auth : JWT, propriétaire uniquement.
- `204` : métadonnée et fichier supprimés. Si le fichier avait déjà disparu du disque, la métadonnée est quand même supprimée et la réponse reste `204`.
- Erreurs : `401` ; `404` ; `500` si le fichier existe mais n'a pas pu être supprimé.

## Amis (TP5)

Une amitié est **un seul document partagé** par les deux utilisateurs, qui passe de `pending` (invitation) à `accepted` (amis). Refuser, annuler ou retirer un ami supprime ce document : on peut donc réinviter plus tard. L'email d'un autre utilisateur n'est jamais renvoyé.

### Objets

`Friendship` (vu depuis l'utilisateur connecté) :

```json
{
  "id": "6aee1f0c9b7134b6ec8e0f001",
  "user": { "id": "6ab00a0fb3c48d90f3c625ee", "name": "Alice" },
  "status": "received",
  "createdAt": "2026-11-30T21:00:00.000Z",
  "acceptedAt": null
}
```

`status` vaut `friend` (amis), `sent` (j'ai invité), `received` (on m'a invité) ou `none` (aucune relation, uniquement dans la recherche).

`FriendLists` : `{ "friends": Friendship[], "received": Friendship[], "sent": Friendship[] }`, du plus récent au plus ancien.

`UserSearchResult` : `{ "id", "name", "status", "requestId" }` où `requestId` est l'identifiant de la relation existante (pour accepter, refuser ou annuler depuis le résultat), sinon `null`.

### `GET /users/search?q=`

- Auth : JWT.
- `q` (2 à 100 caractères) : fragment du nom (insensible à la casse) **ou email exact**. Un fragment d'email ne renvoie rien : on ne peut pas parcourir les adresses.
- `200` : 10 utilisateurs maximum, triés par nom, sans l'utilisateur connecté.
- Erreurs : `400` moins de 2 caractères ; `401`.

### `GET /friends`

- Auth : JWT. `200` : `FriendLists`. Erreur : `401`.

### `POST /friends/requests`

- Auth : JWT. Corps : `{ "userId": "..." }`.
- `201` : invitation créée (`status: "sent"`).
- `200` : cette personne m'avait déjà invité ; son invitation est acceptée (`status: "friend"`).
- Erreurs : `400` s'inviter soi-même ; `401` ; `404` utilisateur inconnu ou identifiant mal formé ; `409` « Invitation déjà envoyée » ou « Vous êtes déjà amis ».

### `POST /friends/requests/:id/accept`

- Auth : JWT, **destinataire** de l'invitation uniquement.
- `200` : `Friendship` avec `status: "friend"` et `acceptedAt`.
- Erreurs : `401` ; `404` invitation inconnue, déjà acceptée, ou je n'en suis pas le destinataire.

### `DELETE /friends/requests/:id`

- Auth : JWT, destinataire (refus) ou expéditeur (annulation) d'une invitation **en attente**.
- `204`. Erreurs : `401` ; `404` (y compris pour une amitié déjà acceptée : utiliser `DELETE /friends/:userId`).

### `DELETE /friends/:userId`

- Auth : JWT. Retire l'amitié acceptée avec `userId`, pour les deux personnes.
- `204`. **Tous les partages entre les deux personnes sont stoppés** (TP6), dans les deux sens.
- Erreurs : `401` ; `404` si nous ne sommes pas amis (une invitation en attente n'est pas supprimée par cette route).

## Partage entre amis (TP6)

Le propriétaire d'une piste peut la partager avec certains de ses amis, **même si elle est privée**. Les destinataires sont stockés dans `Track.sharedWith`. On ne peut partager qu'avec des amis (relation acceptée).

### `PUT /tracks/:id/shares`

- Auth : JWT, propriétaire uniquement.
- Corps : `{ "userIds": ["...", "..."] }` — la **liste complète** des destinataires. Un ami absent de la liste ne reçoit plus la piste ; `[]` stoppe tous les partages.
- `200` : `Track` avec `sharedWith`. Les nouveaux destinataires reçoivent un événement « partagé avec vous » dans leur fil d'activité.
- Erreurs : `400` `userIds` absent ou qui n'est pas une liste, ou contenant un utilisateur qui n'est pas mon ami (« Vous ne pouvez partager qu'avec vos amis ») ; `401` ; `404` piste inconnue ou qui ne m'appartient pas.

### `DELETE /tracks/:id/shares/:userId`

- Auth : JWT, propriétaire uniquement. **Stoppe le partage** avec un ami : il perd immédiatement l'accès à l'audio, la piste disparaît de sa page « Partagés avec moi » et de son fil d'activité.
- `200` : `Track` avec la liste `sharedWith` restante.
- Erreurs : `401` ; `404` piste inconnue, qui ne m'appartient pas, ou pas partagée avec cet utilisateur.

### `GET /tracks/shared-with-me`

- Auth : JWT. Paramètres : `page`, `limit`.
- `200` : `Page<Track>` des pistes dont je fais partie de `sharedWith`, avec `owner`, de la plus récente à la plus ancienne.
- Erreur : `401`.

## Fil d'activité (TP6)

### `GET /activity`

- Auth : JWT. Paramètre : `limit` (1 à 50, défaut 20).
- `200` : événements de **mes amis**, du plus récent au plus ancien :

```json
[
  {
    "id": "6aee2a8c9b7134b6ec8e0f0a1",
    "type": "shared",
    "actor": { "id": "6ab00a0fb3c48d90f3c625ee", "name": "Alice" },
    "track": { "id": "...", "title": "Jam du mardi", "owner": { "id": "...", "name": "Alice" }, "...": "..." },
    "createdAt": "2026-11-30T21:00:00.000Z"
  }
]
```

- `type` vaut `published` (un ami a publié une piste : upload public ou passage en public) ou `shared` (un ami a partagé une piste **avec moi**). Le partage d'un ami avec quelqu'un d'autre n'apparaît pas.
- Un événement n'est renvoyé que si la piste est **toujours accessible** : repasser une piste en privé, stopper un partage ou supprimer la piste le fait disparaître du fil. Supprimer une piste supprime aussi ses événements.
- Sans ami, la réponse est `[]`.
- Erreur : `401`.
