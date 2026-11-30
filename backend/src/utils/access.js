/*
 * Règle d'accès unique aux pistes. Elle existe sous deux formes qui doivent
 * rester équivalentes :
 * - canAccess(track, userId) vérifie une piste déjà chargée ;
 * - accessFilter(userId) produit le filtre MongoDB qui sélectionne
 *   directement les pistes accessibles (listes et recherche).
 */

/** Renvoie l'identifiant du propriétaire, que `ownerId` soit peuplé ou non. */
function ownerIdOf(track) {
  return String(track.ownerId?._id ?? track.ownerId);
}

/** Seul le propriétaire peut modifier, partager ou supprimer une piste. */
export function isOwner(track, userId) {
  if (!track || !userId) return false;
  return ownerIdOf(track) === String(userId);
}

/** Une piste est lisible par son propriétaire, ou par tous si elle est publique. */
export function canAccess(track, userId) {
  if (!track || !userId) return false;
  return isOwner(track, userId) || track.visibility === "public";
}

/** Filtre MongoDB équivalent à canAccess pour un utilisateur donné. */
export function accessFilter(userId) {
  return { $or: [{ ownerId: userId }, { visibility: "public" }] };
}
