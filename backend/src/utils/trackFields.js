/*
 * Les données envoyées par le navigateur ne sont jamais utilisées telles
 * quelles : seuls les champs modifiables sont retenus, puis convertis dans le
 * type attendu par le schéma. Les contraintes (longueurs, nombre de tags,
 * valeurs de visibilité) restent vérifiées par les validateurs Mongoose.
 */

const TEXT_FIELDS = ["title", "visibility", "style", "description"];

/**
 * Transforme les tags reçus en tableau propre. Un formulaire multipart envoie
 * une chaîne « blues, shuffle » ; un client JSON peut envoyer un tableau.
 */
export function parseTags(value) {
  const raw = Array.isArray(value) ? value : String(value ?? "").split(",");
  const tags = raw
    .map((tag) => String(tag).trim().toLowerCase())
    .filter((tag) => tag.length > 0);
  // Set supprime les doublons tout en conservant l'ordre de saisie.
  return [...new Set(tags)];
}

/**
 * Extrait d'un corps de requête les champs modifiables d'une piste.
 * Seules les clés présentes dans `body` apparaissent dans le résultat, ce qui
 * permet une mise à jour partielle (PATCH).
 */
export function pickTrackFields(body = {}) {
  const fields = {};

  for (const name of TEXT_FIELDS) {
    if (body[name] !== undefined) fields[name] = String(body[name]);
  }
  if (body.tags !== undefined) fields.tags = parseTags(body.tags);

  return fields;
}

/**
 * Échappe les caractères spéciaux d'une expression régulière. Sans cela, une
 * recherche comme « (blues » provoquerait une erreur, et « .* » permettrait
 * de construire des expressions coûteuses côté serveur.
 */
export function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
