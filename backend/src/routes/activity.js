import express from "express";
import { Activity } from "../models/Activity.js";
import { toPublicTrack } from "../models/Track.js";
import { auth } from "../middleware/auth.js";
import { canAccess } from "../utils/access.js";
import { friendIdsOf } from "../utils/friends.js";

/** Fil d'activité des amis, monté sur /api/activity. Exige un JWT. */
export const activityRouter = express.Router();
activityRouter.use(auth);

/**
 * Renvoie les derniers événements de mes amis :
 * - les pistes qu'ils ont publiées ;
 * - les pistes qu'ils ont partagées avec moi.
 * Un événement dont la piste a été supprimée, repassée en privé ou dont le
 * partage a été stoppé est ignoré : le fil ne montre que ce que je peux écouter.
 */
activityRouter.get("/", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const friendIds = await friendIdsOf(me);

    if (friendIds.length === 0) {
      console.log(`[activity] Aucun ami pour ${me} : fil vide`);
      return res.json([]);
    }

    // On lit un peu plus que la limite, car certains événements seront
    // filtrés s'ils ne sont plus accessibles.
    const events = await Activity.find({
      actor: { $in: friendIds },
      $or: [{ type: "published" }, { type: "shared", recipients: me }],
    })
      .sort({ createdAt: -1 })
      .limit(limit * 2)
      .populate("actor", "name")
      .populate({ path: "track", populate: { path: "ownerId", select: "name" } })
      .lean();

    const visible = events
      .filter((event) => event.actor && canAccess(event.track, me))
      .slice(0, limit)
      .map((event) => ({
        id: String(event._id),
        type: event.type,
        actor: { id: String(event.actor._id), name: event.actor.name },
        track: toPublicTrack(event.track),
        createdAt: event.createdAt,
      }));

    console.log(`[activity] ${visible.length} événement(s) envoyé(s) à ${me}`);
    res.json(visible);
  } catch (error) {
    console.error("[activity] Erreur de lecture du fil", error);
    next(error);
  }
});
