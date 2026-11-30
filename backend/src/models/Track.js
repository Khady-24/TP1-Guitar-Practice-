import mongoose from "mongoose";

/** Valeurs possibles de la visibilité d'une piste. */
export const VISIBILITIES = ["private", "public"];

/*
 * Ce schéma conserve les métadonnées d'une piste. Le fichier audio lui-même
 * reste sur le disque ; storedName contient le nom technique utilisé côté
 * serveur et n'est jamais exposé par toPublic().
 */
const schema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },

    // Une piste est privée par défaut : la publier est un choix explicite.
    visibility: { type: String, enum: VISIBILITIES, default: "private" },

    // Métadonnées musicales facultatives, utilisées par la recherche.
    style: { type: String, trim: true, maxlength: 40, default: "" },
    // Mots-clés libres choisis par le propriétaire pour regrouper ses pistes
    // en « familles » (ex. « échauffement », « jam du mardi »).
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
      default: [],
      validate: {
        validator: (tags) => tags.length <= 10,
        message: "10 tags maximum",
      },
    },
    description: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);

// Cet index accélère la liste des pistes d'un utilisateur triées par date.
schema.index({ ownerId: 1, createdAt: -1 });
// Cet index accélère la liste « Récemment ajoutés » (pistes publiques par date).
schema.index({ visibility: 1, createdAt: -1 });
// Cet index accélère le filtre par tag (clic sur un tag dans « Découvrir »).
schema.index({ tags: 1 });

/**
 * Convertit une piste (document Mongoose ou objet issu de `.lean()`) en objet
 * sûr pour le frontend. Si `ownerId` a été peuplé avec `populate("ownerId",
 * "name")`, le nom du propriétaire est exposé dans `owner` (jamais son email).
 */
export function toPublicTrack(track) {
  const populated =
    track.ownerId && !(track.ownerId instanceof mongoose.Types.ObjectId);
  const ownerId = populated ? track.ownerId._id : track.ownerId;

  return {
    id: String(track._id),
    ownerId: String(ownerId),
    owner: populated
      ? { id: String(ownerId), name: track.ownerId.name }
      : undefined,
    title: track.title,
    originalName: track.originalName,
    mimeType: track.mimeType,
    size: track.size,
    visibility: track.visibility ?? "private",
    style: track.style ?? "",
    tags: track.tags ? [...track.tags] : [],
    description: track.description ?? "",
    createdAt: track.createdAt,
  };
}

/**
 * Convertit un document Mongoose en objet sûr pour le frontend.
 * L'identifiant MongoDB devient la propriété simple `id` attendue par Angular.
 */
schema.methods.toPublic = function () {
  console.debug(`[track-model] Préparation de la piste publique ${this.id}`);
  return toPublicTrack(this);
};

export const Track = mongoose.model("Track", schema);
