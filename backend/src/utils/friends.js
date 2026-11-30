import { Friendship } from "../models/Friendship.js";

/*
 * Fonctions utilitaires autour des amitiés. statusFor est une fonction pure
 * (testable sans base) ; friendIdsOf sera réutilisée par le partage et le fil
 * d'activité (étape 3).
 */

/** Renvoie l'autre utilisateur d'une relation, vu depuis userId. */
export function otherUserOf(friendship, userId) {
  const requesterId = String(friendship.requester?._id ?? friendship.requester);
  return requesterId === String(userId) ? friendship.recipient : friendship.requester;
}

/**
 * Statut d'une relation du point de vue de userId :
 * - "friend"   : amitié acceptée ;
 * - "sent"     : j'ai envoyé une invitation en attente ;
 * - "received" : j'ai reçu une invitation en attente ;
 * - "none"     : aucune relation.
 */
export function statusFor(friendship, userId) {
  if (!friendship) return "none";
  if (friendship.status === "accepted") return "friend";
  const requesterId = String(friendship.requester?._id ?? friendship.requester);
  return requesterId === String(userId) ? "sent" : "received";
}

/** Identifiants des amis (relations acceptées) d'un utilisateur. */
export async function friendIdsOf(userId) {
  const links = await Friendship.find({
    status: "accepted",
    $or: [{ requester: userId }, { recipient: userId }],
  })
    .select("requester recipient")
    .lean();
  return links.map((link) => otherUserOf(link, userId));
}

/**
 * Forme publique d'une relation, vue depuis userId : l'autre utilisateur
 * (nom uniquement, jamais l'email), le statut et les dates utiles.
 * `friendship` doit avoir requester et recipient peuplés avec leur nom.
 */
export function toPublicFriendship(friendship, userId) {
  const other = otherUserOf(friendship, userId);
  return {
    id: String(friendship._id),
    user: { id: String(other._id), name: other.name },
    status: statusFor(friendship, userId),
    createdAt: friendship.createdAt,
    acceptedAt: friendship.acceptedAt ?? null,
  };
}
