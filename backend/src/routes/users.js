import express from "express";
import { User } from "../models/User.js";
import { Friendship, pairKey } from "../models/Friendship.js";
import { auth } from "../middleware/auth.js";
import { statusFor } from "../utils/friends.js";
import { escapeRegex } from "../utils/trackFields.js";

/** Routes des utilisateurs, montées sur /api/users. */
export const usersRouter = express.Router();

/**
 * Cherche des musiciens à inviter : fragment du nom, ou email exact.
 * L'email n'est jamais renvoyé ; on ne peut que vérifier qu'un email précis
 * existe, pas parcourir la liste des emails. Chaque résultat indique la
 * relation actuelle avec moi (none, sent, received, friend).
 */
usersRouter.get("/search", auth, async (req, res, next) => {
  try {
    const me = req.auth.sub;
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    if (q.length < 2) {
      return res.status(400).json({ message: "Saisissez au moins 2 caractères" });
    }

    const users = await User.find({
      _id: { $ne: me },
      $or: [{ name: new RegExp(escapeRegex(q), "i") }, { email: q.toLowerCase() }],
    })
      .select("name")
      .sort({ name: 1 })
      .limit(10)
      .lean();

    // Une seule requête pour connaître la relation avec chaque résultat.
    const links = await Friendship.find({
      pairKey: { $in: users.map((user) => pairKey(me, user._id)) },
    }).lean();
    const linkByUser = new Map(
      links.map((link) => [
        String(link.requester) === me ? String(link.recipient) : String(link.requester),
        link,
      ]),
    );

    console.log(`[user] Recherche "${q}" : ${users.length} utilisateur(s)`);
    res.json(
      users.map((user) => {
        const link = linkByUser.get(String(user._id));
        return {
          id: String(user._id),
          name: user.name,
          status: statusFor(link, me),
          // Utile pour accepter ou annuler l'invitation depuis le résultat.
          requestId: link ? String(link._id) : null,
        };
      }),
    );
  } catch (error) {
    console.error("[user] Erreur de recherche d'utilisateurs", error);
    next(error);
  }
});

/** Retourne le profil public de l'utilisateur identifié par le JWT.
 * Les paramètres sont :
 * @param auth - Le middleware qui vérifie le JWT et ajoute req.auth.
 * @param {Object} req - La requête HTTP.
 * @param {Object} res - La réponse HTTP.
 * @param {Function} next - La fonction de middleware suivante.
*/
usersRouter.get("/me", auth, async (req, res, next) => {
  try {
    // req.auth.sub contient l'identifiant MongoDB de l'utilisateur
    // extrait du JWT par le middleware auth. ici req.auth est un objet ajouté par le middleware
    // auth à la requête, et sub est la propriété qui contient l'identifiant de l'utilisateur.
    const user = await User.findById(req.auth.sub);
    if (!user) {
      console.warn(`[user] Profil introuvable : ${req.auth.sub}`);
      return res.status(404).json({ message: "Utilisateur inconnu" });
    }

    console.log(`[user] Profil envoyé : ${user.id}`);
    res.json(user.toPublic());
  } catch (error) {
    console.error("[user] Erreur de lecture du profil", error);
    next(error);
  }
});

/** Modifie uniquement le nom de l'utilisateur connecté. */
usersRouter.put("/me", auth, async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.auth.sub,
      { $set: { name: req.body?.name } },
      { new: true, runValidators: true },
    );

    if (!user) {
      console.warn(`[user] Mise à jour impossible : ${req.auth.sub}`);
      return res.status(404).json({ message: "Utilisateur inconnu" });
    }

    console.log(`[user] Nom mis à jour : ${user.id}`);
    res.json(user.toPublic());
  } catch (error) {
    console.error("[user] Erreur de mise à jour du profil", error);
    next(error);
  }
});
