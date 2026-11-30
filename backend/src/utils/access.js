/*
 * Règle d'accès unique aux pistes. Elle existe sous deux formes qui doivent
 * rester équivalentes :
 * - canAccess(track, userId) vérifie une piste déjà chargée ;
 * - accessFilter(userId) produit le filtre MongoDB qui sélectionne
 *   directement les pistes accessibles (listes et recherche).
 */

/** Renvoie l'identifiant d'un utilisateur, qu'il soit peuplé ou non. */
function idOf(user) {
  return String(user?._id ?? user);
}

/** Seul le propriétaire peut modifier, partager ou supprimer une piste. */
export function isOwner(track, userId) {
  if (!track || !userId) return false;
  return idOf(track.ownerId) === String(userId);
}

/** Vrai si le propriétaire a partagé la piste avec cet utilisateur. */
export function isSharedWith(track, userId) {
  if (!track || !userId) return false;
  return (track.sharedWith ?? []).some((user) => idOf(user) === String(userId));
}

/**
 * Une piste est lisible par son propriétaire, par tous si elle est publique,
 * et par les amis avec qui elle a été partagée.
 */
export function canAccess(track, userId) {
  if (!track || !userId) return false;
  return (
    isOwner(track, userId) ||
    track.visibility === "public" ||
    isSharedWith(track, userId)
  );
}

/** Filtre MongoDB équivalent à canAccess pour un utilisateur donné. */
export function accessFilter(userId) {
  return {
    $or: [{ ownerId: userId }, { visibility: "public" }, { sharedWith: userId }],
  };
}
