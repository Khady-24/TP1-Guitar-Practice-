import mongoose from "mongoose";

/**
 * Types d'événements du fil d'activité :
 * - "published" : une piste devient publique (upload public ou passage en public) ;
 * - "shared"    : une piste est partagée avec un ou plusieurs amis (recipients).
 */
export const ACTIVITY_TYPES = ["published", "shared"];

/*
 * Un événement est enregistré au moment où il se produit, ce qui permet
 * d'afficher « Alice a partagé X avec vous » à la bonne date, même si la
 * piste a été créée bien avant. Le fil vérifie à la lecture que la piste est
 * toujours accessible : stopper un partage ou repasser une piste en privé
 * fait donc disparaître l'événement correspondant.
 */
const schema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    track: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Track",
      required: true,
      index: true,
    },
    // Destinataires d'un partage ; vide pour une publication (visible par tous les amis).
    recipients: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
  },
  { timestamps: true },
);

// Cet index accélère la lecture du fil : événements de mes amis, par date.
schema.index({ actor: 1, createdAt: -1 });

export const Activity = mongoose.model("Activity", schema);
