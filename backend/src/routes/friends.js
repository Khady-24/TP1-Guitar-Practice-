import express from "express";
import mongoose from "mongoose";
import { Friendship, pairKey } from "../models/Friendship.js";
import { User } from "../models/User.js";
import { Track } from "../models/Track.js";
import { auth } from "../middleware/auth.js";
import { toPublicFriendship } from "../utils/friends.js";

/** Routes des amis et des invitations, montées sur /api/friends. Toutes exigent un JWT. */
export const friendsRouter = express.Router();
friendsRouter.use(auth);

/** Charge une relation avec le nom des deux utilisateurs. */
function findWithUsers(filter) {
  return Friendship.find(filter)
    .populate("requester", "name")
    .populate("recipient", "name")
    .sort({ updatedAt: -1 })
    .lean();
}

/**
 * Renvoie en une fois tout ce qu'affiche la page « Amis » :
 * mes amis, les invitations reçues et les invitations envoyées.
 */
friendsRouter.get("/", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const links = await findWithUsers({ $or: [{ requester: me }, { recipient: me }] });
    const all = links.map((link) => toPublicFriendship(link, me));

    console.log(`[friends] ${all.length} relation(s) envoyée(s) à ${me}`);
    res.json({
      friends: all.filter((link) => link.status === "friend"),
      received: all.filter((link) => link.status === "received"),
      sent: all.filter((link) => link.status === "sent"),
    });
  } catch (error) {
    console.error("[friends] Erreur de lecture des amis", error);
    next(error);
  }
});

/**
 * Envoie une invitation à `userId`. Si cette personne m'avait déjà invité,
 * l'invitation existante est acceptée directement (200) au lieu d'en créer
 * une seconde.
 */
friendsRouter.post("/requests", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const userId = String(req.body?.userId ?? "");

    if (userId === me) {
      console.warn(`[friends] ${me} tente de s'inviter lui-même`);
      return res.status(400).json({ message: "Vous ne pouvez pas vous inviter vous-même" });
    }
    if (!mongoose.isValidObjectId(userId) || !(await User.exists({ _id: userId }))) {
      console.warn(`[friends] Invitation vers un utilisateur inconnu : ${userId}`);
      return res.status(404).json({ message: "Utilisateur inconnu" });
    }

    const existing = await Friendship.findOne({ pairKey: pairKey(me, userId) });
    if (existing?.status === "accepted") {
      return res.status(409).json({ message: "Vous êtes déjà amis" });
    }
    if (existing && String(existing.requester) === me) {
      return res.status(409).json({ message: "Invitation déjà envoyée" });
    }

    let friendship;
    let status = 201;
    if (existing) {
      // Invitation croisée : l'autre m'avait déjà invité, on accepte.
      existing.status = "accepted";
      existing.acceptedAt = new Date();
      friendship = await existing.save();
      status = 200;
      console.log(`[friends] Invitation croisée acceptée : ${friendship.id}`);
    } else {
      friendship = await Friendship.create({ requester: me, recipient: userId });
      console.log(`[friends] Invitation envoyée : ${friendship.id} (${me} → ${userId})`);
    }

    await friendship.populate([
      { path: "requester", select: "name" },
      { path: "recipient", select: "name" },
    ]);
    res.status(status).json(toPublicFriendship(friendship, me));
  } catch (error) {
    console.error("[friends] Erreur d'envoi d'invitation", error);
    next(error);
  }
});

/** Accepte une invitation reçue. Seul le destinataire peut le faire. */
friendsRouter.post("/requests/:id/accept", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const friendship = mongoose.isValidObjectId(req.params.id)
      ? await Friendship.findOneAndUpdate(
          { _id: req.params.id, recipient: me, status: "pending" },
          { $set: { status: "accepted", acceptedAt: new Date() } },
          { new: true },
        )
          .populate("requester", "name")
          .populate("recipient", "name")
      : null;

    if (!friendship) {
      console.warn(`[friends] Acceptation impossible : ${req.params.id}`);
      return res.status(404).json({ message: "Invitation inconnue" });
    }

    console.log(`[friends] Invitation acceptée : ${friendship.id}`);
    res.json(toPublicFriendship(friendship, me));
  } catch (error) {
    console.error("[friends] Erreur d'acceptation", error);
    next(error);
  }
});

/**
 * Supprime une invitation en attente : le destinataire la refuse, ou
 * l'expéditeur l'annule. Une amitié déjà acceptée n'est pas concernée.
 */
friendsRouter.delete("/requests/:id", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const deleted = mongoose.isValidObjectId(req.params.id)
      ? await Friendship.findOneAndDelete({
          _id: req.params.id,
          status: "pending",
          $or: [{ requester: me }, { recipient: me }],
        })
      : null;

    if (!deleted) {
      console.warn(`[friends] Invitation introuvable : ${req.params.id}`);
      return res.status(404).json({ message: "Invitation inconnue" });
    }

    console.log(`[friends] Invitation supprimée (refus ou annulation) : ${deleted.id}`);
    res.status(204).end();
  } catch (error) {
    console.error("[friends] Erreur de suppression d'invitation", error);
    next(error);
  }
});

/**
 * Retire un ami. L'amitié est supprimée pour les deux personnes, et tous les
 * partages entre elles sont stoppés : on ne partage qu'avec ses amis.
 */
friendsRouter.delete("/:userId", async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const deleted = mongoose.isValidObjectId(req.params.userId)
      ? await Friendship.findOneAndDelete({
          pairKey: pairKey(me, req.params.userId),
          status: "accepted",
        })
      : null;

    if (!deleted) {
      console.warn(`[friends] Ami introuvable : ${req.params.userId}`);
      return res.status(404).json({ message: "Ami inconnu" });
    }

    const other = req.params.userId;
    const [mine, theirs] = await Promise.all([
      Track.updateMany({ ownerId: me, sharedWith: other }, { $pull: { sharedWith: other } }),
      Track.updateMany({ ownerId: other, sharedWith: me }, { $pull: { sharedWith: me } }),
    ]);
    console.log(
      `[friends] Amitié supprimée : ${me} ✕ ${other} (${mine.modifiedCount + theirs.modifiedCount} partage(s) stoppé(s))`,
    );
    res.status(204).end();
  } catch (error) {
    console.error("[friends] Erreur de suppression d'ami", error);
    next(error);
  }
});
