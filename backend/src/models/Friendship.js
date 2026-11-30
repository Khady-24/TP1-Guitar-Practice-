import mongoose from "mongoose";

/** États possibles d'une relation : invitation en attente, puis amis. */
export const FRIENDSHIP_STATUSES = ["pending", "accepted"];

/**
 * Clé identique pour (A, B) et (B, A) : les deux identifiants triés.
 * Elle permet d'interdire, avec un index unique, deux relations entre les
 * mêmes personnes (par exemple deux invitations croisées).
 */
export function pairKey(userA, userB) {
  return [String(userA), String(userB)].sort().join("_");
}

/*
 * Une amitié est un seul document partagé par les deux utilisateurs.
 * requester a envoyé l'invitation, recipient l'a reçue. Refuser, annuler ou
 * retirer un ami supprime le document : il n'existe pas d'état « refusé »,
 * ce qui permet d'inviter à nouveau plus tard.
 */
const schema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: { type: String, enum: FRIENDSHIP_STATUSES, default: "pending" },
    pairKey: { type: String, required: true, unique: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

/** Calcule pairKey avant la validation, pour qu'il ne soit jamais oublié. */
schema.pre("validate", function () {
  this.pairKey = pairKey(this.requester, this.recipient);
});

export const Friendship = mongoose.model("Friendship", schema);
