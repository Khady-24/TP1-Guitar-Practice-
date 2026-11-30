import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { accessFilter, canAccess, isOwner, isSharedWith } from "../src/utils/access.js";
import {
  escapeRegex,
  parseTags,
  pickTrackFields,
} from "../src/utils/trackFields.js";
import { Track, toPublicTrack } from "../src/models/Track.js";
import { styleCondition } from "../src/utils/styles.js";
import { pairKey } from "../src/models/Friendship.js";
import { otherUserOf, statusFor } from "../src/utils/friends.js";

// Ces tests unitaires ne nécessitent pas MongoDB : ils vérifient des
// fonctions pures et la validation des schémas en mémoire.

const alice = new mongoose.Types.ObjectId();
const bob = new mongoose.Types.ObjectId();

test("canAccess : le propriétaire lit sa piste privée", () => {
  assert.equal(canAccess({ ownerId: alice, visibility: "private" }, String(alice)), true);
});

test("canAccess : un autre utilisateur ne lit pas une piste privée", () => {
  assert.equal(canAccess({ ownerId: alice, visibility: "private" }, String(bob)), false);
});

test("canAccess : tout le monde lit une piste publique", () => {
  assert.equal(canAccess({ ownerId: alice, visibility: "public" }, String(bob)), true);
});

test("canAccess : piste ou utilisateur absent → refus", () => {
  assert.equal(canAccess(null, String(alice)), false);
  assert.equal(canAccess({ ownerId: alice, visibility: "public" }, undefined), false);
});

test("isOwner fonctionne aussi avec un ownerId peuplé", () => {
  const track = { ownerId: { _id: alice, name: "Alice" }, visibility: "public" };
  assert.equal(isOwner(track, String(alice)), true);
  assert.equal(isOwner(track, String(bob)), false);
});

test("canAccess : un ami lit une piste privée partagée avec lui, pas les autres", () => {
  const carol = new mongoose.Types.ObjectId();
  const track = { ownerId: alice, visibility: "private", sharedWith: [bob] };
  assert.equal(canAccess(track, String(bob)), true);
  assert.equal(canAccess(track, String(carol)), false);
});

test("isSharedWith fonctionne avec des destinataires peuplés ou non", () => {
  assert.equal(isSharedWith({ sharedWith: [{ _id: bob, name: "Bob" }] }, String(bob)), true);
  assert.equal(isSharedWith({ sharedWith: [bob] }, String(alice)), false);
  assert.equal(isSharedWith({}, String(bob)), false);
});

test("accessFilter combine propriétaire, pistes publiques et partages", () => {
  assert.deepEqual(accessFilter("u1"), {
    $or: [{ ownerId: "u1" }, { visibility: "public" }, { sharedWith: "u1" }],
  });
});

test("toPublicTrack n'expose sharedWith qu'avec withShares", () => {
  const track = {
    _id: new mongoose.Types.ObjectId(),
    ownerId: alice,
    title: "T",
    sharedWith: [{ _id: bob, name: "Bob" }],
  };
  assert.equal(toPublicTrack(track).sharedWith, undefined);
  assert.deepEqual(toPublicTrack(track, { withShares: true }).sharedWith, [
    { id: String(bob), name: "Bob" },
  ]);
});

test("parseTags : chaîne séparée par des virgules, minuscules, sans doublons ni vides", () => {
  assert.deepEqual(parseTags(" Blues, shuffle,,BLUES , 12 bars "), [
    "blues",
    "shuffle",
    "12 bars",
  ]);
});

test("parseTags accepte un tableau", () => {
  assert.deepEqual(parseTags(["Rock", " rock", "Funk"]), ["rock", "funk"]);
});

test("pickTrackFields ignore les champs non modifiables", () => {
  const fields = pickTrackFields({
    title: "Blues in A",
    visibility: "public",
    ownerId: "pirate",
    storedName: "../../etc/passwd",
    size: 1,
  });
  assert.deepEqual(fields, { title: "Blues in A", visibility: "public" });
});

test("pickTrackFields ne renvoie que les clés présentes (mise à jour partielle)", () => {
  assert.deepEqual(pickTrackFields({ tags: "Jam" }), { tags: ["jam"] });
  assert.deepEqual(pickTrackFields({ bpm: 90, key: "Am" }), {});
  assert.deepEqual(pickTrackFields({}), {});
});

test("escapeRegex neutralise les caractères spéciaux", () => {
  const pattern = new RegExp(escapeRegex("(blues).*"), "i");
  assert.equal(pattern.test("my (Blues).* track"), true);
  assert.equal(pattern.test("blues rock"), false);
});

test("schéma Track : valeurs par défaut de la visibilité et des métadonnées", () => {
  const track = new Track({
    ownerId: alice,
    title: "Blues",
    originalName: "b.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 42,
  });
  assert.equal(track.visibility, "private");
  assert.deepEqual([...track.tags], []);
  assert.equal(track.validateSync(), undefined);
});

test("schéma Track : visibilité inconnue et trop de tags refusés", () => {
  const track = new Track({
    ownerId: alice,
    title: "Blues",
    originalName: "b.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 42,
    visibility: "friends-of-friends",
    tags: Array.from({ length: 11 }, (_, i) => `tag${i}`),
  });
  const error = track.validateSync();
  assert.ok(error.errors.visibility);
  assert.ok(error.errors.tags);
});

test("toPublicTrack n'expose jamais storedName et ajoute le propriétaire peuplé", () => {
  const publicTrack = toPublicTrack({
    _id: new mongoose.Types.ObjectId(),
    ownerId: { _id: alice, name: "Alice" },
    title: "Blues",
    originalName: "b.mp3",
    storedName: "secret.mp3",
    mimeType: "audio/mpeg",
    size: 42,
    visibility: "public",
    tags: ["blues"],
  });
  assert.equal(publicTrack.storedName, undefined);
  assert.deepEqual(publicTrack.owner, { id: String(alice), name: "Alice" });
  assert.equal(publicTrack.ownerId, String(alice));
});

test("styleCondition : un style de la liste est comparé exactement", () => {
  const { style } = styleCondition("blues");
  assert.equal(style.test("Blues"), true);
  assert.equal(style.test("Blues rock"), false);
});

test("styleCondition : « Autre » regroupe les styles renseignés hors liste", () => {
  const { style } = styleCondition("autre");
  assert.deepEqual(style.$nin, [null, ""]);
  assert.equal(style.$not.test("Rock"), true);
  assert.equal(style.$not.test("Bossa nova"), false);
});

test("pairKey est identique dans les deux sens", () => {
  assert.equal(pairKey(alice, bob), pairKey(bob, alice));
  assert.notEqual(pairKey(alice, bob), pairKey(alice, new mongoose.Types.ObjectId()));
});

test("statusFor : statut d'une relation vu par chacun des deux utilisateurs", () => {
  const pending = { requester: alice, recipient: bob, status: "pending" };
  assert.equal(statusFor(pending, String(alice)), "sent");
  assert.equal(statusFor(pending, String(bob)), "received");
  assert.equal(statusFor({ ...pending, status: "accepted" }, String(bob)), "friend");
  assert.equal(statusFor(undefined, String(alice)), "none");
});

test("otherUserOf renvoie l'autre personne de la relation", () => {
  const link = { requester: alice, recipient: bob };
  assert.equal(otherUserOf(link, String(alice)), bob);
  assert.equal(otherUserOf(link, String(bob)), alice);
});
