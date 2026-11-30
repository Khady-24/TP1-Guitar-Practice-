import express from "express";
import mongoose from "mongoose";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { Track, toPublicTrack } from "../models/Track.js";
import { auth } from "../middleware/auth.js";
import { upload, UPLOADS } from "../middleware/upload.js";
import { accessFilter, canAccess } from "../utils/access.js";
import { escapeRegex, pickTrackFields } from "../utils/trackFields.js";
import { styleCondition } from "../utils/styles.js";

/** Routes des pistes, montées sur /api/tracks. Toutes exigent un JWT. */
export const tracksRouter = express.Router();
tracksRouter.use(auth);

/** Lit et borne les paramètres de pagination reçus dans l'URL. */
function readPagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(20, Math.max(1, Number(query.limit) || 5));
  return { page, limit };
}

/**
 * Renvoie une page de pistes correspondant au filtre, des plus récentes aux
 * plus anciennes. `withOwner` ajoute le nom du propriétaire, utile dès que la
 * liste contient les pistes d'autres utilisateurs.
 */
async function findPage(filter, { page, limit }, { withOwner = false } = {}) {
  let query = Track.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  if (withOwner) query = query.populate("ownerId", "name");

  // La lecture des pistes et le comptage total sont parallélisés pour réduire la latence.
  // Promise.all attend que les deux opérations soient terminées avant de continuer et les résultats
  // sont stockés dans les variables items et total.
  const [items, total] = await Promise.all([
    query.lean(),
    Track.countDocuments(filter),
  ]);

  return {
    // toPublicTrack convertit _id en id et n'expose jamais storedName.
    items: items.map(toPublicTrack),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

/** Retourne une page des pistes appartenant exclusivement à l'utilisateur. */
tracksRouter.get("/", async (req, res, next) => {
  try {
    const pagination = readPagination(req.query);
    console.log(
      `[tracks] Lecture page=${pagination.page}, limit=${pagination.limit}, user=${req.auth.sub}`,
    );

    const result = await findPage({ ownerId: req.auth.sub }, pagination);
    console.log(`[tracks] ${result.items.length} piste(s) envoyée(s) sur ${result.total}`);
    res.json(result);
  } catch (error) {
    console.error("[tracks] Erreur de pagination", error);
    next(error);
  }
});

/** Retourne les dernières pistes publiques, tous utilisateurs confondus. */
tracksRouter.get("/recent", async (req, res, next) => {
  try {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 8));
    const items = await Track.find({ visibility: "public" })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("ownerId", "name")
      .lean();

    console.log(`[tracks] ${items.length} piste(s) publique(s) récente(s) envoyée(s)`);
    res.json(items.map(toPublicTrack));
  } catch (error) {
    console.error("[tracks] Erreur de lecture des pistes récentes", error);
    next(error);
  }
});

/**
 * Recherche parmi les pistes accessibles (les miennes et les publiques).
 * `q` cherche un fragment de texte dans le titre, le nom du fichier, le style,
 * les tags et la description ; `style` filtre par valeur exacte (sans tenir
 * compte de la casse), « Autre » regroupant tous les styles hors liste ; `tag` ne garde que les pistes portant exactement ce tag
 * (toute la « famille » d'un tag cliqué).
 */
tracksRouter.get("/search", async (req, res, next) => {
  try {
    const pagination = readPagination(req.query);
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    const style = String(req.query.style ?? "").trim();
    // Les tags sont enregistrés en minuscules : on compare donc en minuscules.
    const tag = String(req.query.tag ?? "").trim().toLowerCase();
    console.log(
      `[tracks] Recherche q="${q}", style="${style}", tag="${tag}", user=${req.auth.sub}`,
    );

    // Toutes les conditions sont combinées avec $and : la règle d'accès est
    // toujours présente, les critères de recherche s'y ajoutent.
    const conditions = [accessFilter(req.auth.sub)];
    if (q) {
      // L'entrée utilisateur est échappée avant de construire l'expression
      // régulière : elle est cherchée comme un texte, jamais interprétée.
      const pattern = new RegExp(escapeRegex(q), "i");
      conditions.push({
        $or: ["title", "originalName", "style", "tags", "description"].map(
          (field) => ({ [field]: pattern }),
        ),
      });
    }
    if (style) conditions.push(styleCondition(style));
    // Sur un champ tableau, { tags: "blues" } signifie « le tableau contient blues ».
    if (tag) conditions.push({ tags: tag });

    const result = await findPage({ $and: conditions }, pagination, { withOwner: true });
    console.log(`[tracks] Recherche : ${result.total} résultat(s)`);
    res.json(result);
  } catch (error) {
    console.error("[tracks] Erreur de recherche", error);
    next(error);
  }
});

/**
 * Reçoit le champ multipart audio et les champs texte de la piste.
 * upload.single("audio") traite un seul fichier et le place dans req.file,
 * tandis que req.body contient les champs texte (title, visibility, style,
 * tags, description).
 * Si le fichier est accepté, il est stocké sur le disque et ses métadonnées sont enregistrées
 * dans MongoDB.
 */
tracksRouter.post("/", upload.single("audio"), async (req, res, next) => {
  try {
    if (!req.file) {
      console.warn(`[tracks] Upload sans fichier par ${req.auth.sub}`);
      return res.status(400).json({ message: "Fichier audio requis" });
    }

    const fields = pickTrackFields(req.body);
    const track = await Track.create({
      ...fields,
      ownerId: req.auth.sub,
      title: fields.title || req.file.originalname,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });

    console.log(`[tracks] Upload enregistré : ${track.id} (${track.visibility})`);
    res.status(201).json(track.toPublic());
  } catch (error) {
    console.error("[tracks] Erreur après l'enregistrement du fichier", error);

    // Si MongoDB échoue après l'écriture sur disque (validation refusée par
    // exemple), on tente de nettoyer le fichier orphelin. L'erreur de
    // nettoyage est elle aussi loguée.
    if (req.file) {
      const uploadedPath = path.join(UPLOADS, req.file.filename);
      try {
        await fsPromises.unlink(uploadedPath);
        console.log(`[tracks] Fichier temporaire supprimé : ${uploadedPath}`);
      } catch (cleanupError) {
        console.error(
          `[tracks] Impossible de supprimer le fichier temporaire ${uploadedPath}`,
          cleanupError,
        );
      }
    }
    next(error);
  }
});

/**
 * Modifie partiellement une piste : titre, visibilité et métadonnées.
 * Seul le propriétaire peut le faire ; pour les autres, la piste « n'existe
 * pas » (404), ce qui évite de révéler l'existence d'une piste privée.
 */
tracksRouter.patch("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Piste inconnue" });
    }

    const track = await Track.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!track) {
      console.warn(`[tracks] Modification impossible : ${req.params.id}`);
      return res.status(404).json({ message: "Piste inconnue" });
    }

    // set + save déclenche les validateurs du schéma (enum, nombre de tags…).
    track.set(pickTrackFields(req.body));
    await track.save();

    console.log(`[tracks] Piste modifiée : ${track.id} (${track.visibility})`);
    res.json(track.toPublic());
  } catch (error) {
    console.error("[tracks] Erreur de modification", error);
    next(error);
  }
});

/** Envoie le contenu binaire d'une piste si l'utilisateur y a accès. */
tracksRouter.get("/:id/audio", async (req, res, next) => {
  try {
    const track = mongoose.isValidObjectId(req.params.id)
      ? await Track.findById(req.params.id).select("+storedName")
      : null;

    // Une piste privée d'un autre utilisateur est traitée comme inexistante.
    if (!canAccess(track, req.auth.sub)) {
      console.warn(`[tracks] Audio introuvable ou interdit : ${req.params.id}`);
      return res.status(404).json({ message: "Piste inconnue" });
    }

    const audioPath = path.join(UPLOADS, track.storedName);
    res.type(track.mimeType);
    // Ce callback permet de loguer le succès ou l'erreur du transfert.
    res.sendFile(audioPath, (error) => {
      if (error) {
        // ENOENT : la métadonnée existe mais le fichier a disparu du disque
        // (dossier déplacé, synchronisation cloud…). On renvoie un message
        // clair plutôt que la page HTML 404 par défaut d'Express.
        if (error.code === "ENOENT" && !res.headersSent) {
          console.error(`[tracks] Fichier audio absent du disque : ${audioPath}`, error);
          return res
            .status(404)
            .type("application/json")
            .json({ message: "Fichier audio absent du serveur" });
        }
        console.error(`[tracks] Erreur d'envoi audio ${track.id}`, error);
        if (!res.headersSent) next(error);
        return;
      }
      console.log(`[tracks] Audio envoyé : ${track.id}`);
    });
  } catch (error) {
    console.error("[tracks] Erreur de préparation du flux audio", error);
    next(error);
  }
});

/** Supprime la métadonnée et le fichier physique correspondant. */
tracksRouter.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Piste inconnue" });
    }

    const track = await Track.findOneAndDelete({
      _id: req.params.id,
      ownerId: req.auth.sub,
    }).select("+storedName");

    if (!track) {
      console.warn(`[tracks] Suppression impossible : ${req.params.id}`);
      return res.status(404).json({ message: "Piste inconnue" });
    }

    const audioPath = path.join(UPLOADS, track.storedName);
    try {
      await fsPromises.unlink(audioPath);
      console.log(`[tracks] Fichier supprimé : ${audioPath}`);
    } catch (error) {
      // Si le fichier avait déjà disparu, la suppression a quand même atteint
      // son but : on le signale dans les logs et on répond 204. Cela permet
      // de nettoyer une piste dont le fichier a été perdu.
      if (error.code === "ENOENT") {
        console.warn(`[tracks] Fichier déjà absent, métadonnée supprimée : ${audioPath}`);
        return res.status(204).end();
      }
      // Toute autre erreur n'est volontairement pas ignorée : l'administrateur
      // doit voir ce fichier orphelin si sa suppression échoue.
      console.error(`[tracks] Fichier audio non supprimé : ${audioPath}`, error);
      return res.status(500).json({
        message: "Métadonnée supprimée, mais fichier audio non supprimé",
      });
    }

    res.status(204).end();
  } catch (error) {
    console.error("[tracks] Erreur de suppression", error);
    next(error);
  }
});
