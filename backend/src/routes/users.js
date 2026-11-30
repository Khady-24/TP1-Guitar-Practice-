import express from "express";
import { User } from "../models/User.js";
import { auth } from "../middleware/auth.js";

/** Routes du profil de l'utilisateur connecté, montées sur /api/users. */
export const usersRouter = express.Router();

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
