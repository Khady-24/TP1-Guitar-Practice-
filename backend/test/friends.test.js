import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

/*
 * Tests d'intégration des amis : MongoDB en mémoire (Atlas n'est jamais
 * utilisé), dossier d'uploads temporaire.
 */

let mongo, server, base, uploadsDir;

test.before(async () => {
  uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "gpc-friends-"));
  process.env.UPLOADS_DIR = uploadsDir;

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  // L'index unique sur pairKey doit exister avant les tests de doublons.
  const { Friendship } = await import("../src/models/Friendship.js");
  await Friendship.init();

  const { createApp } = await import("../src/app.js");
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
  await fs.rm(uploadsDir, { recursive: true, force: true });
});

/** Inscrit un utilisateur et renvoie son token, son identifiant et son nom. */
async function register(name) {
  const response = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email: `${name}@example.com`, password: "Password1!" }),
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  return { token: body.token, id: body.user.id, name };
}

/** Appel JSON authentifié. */
async function call(user, method, url, body) {
  const response = await fetch(base + url, {
    method,
    headers: {
      Authorization: `Bearer ${user.token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const invite = (from, to) => call(from, "POST", "/api/friends/requests", { userId: to.id });
const lists = async (user) => (await call(user, "GET", "/api/friends")).body;

test("invitation : visible comme envoyée chez l'un, reçue chez l'autre", async () => {
  const anna = await register("anna-invite");
  const ben = await register("ben-invite");

  const sent = await invite(anna, ben);
  assert.equal(sent.status, 201);
  assert.equal(sent.body.status, "sent");
  assert.deepEqual(sent.body.user, { id: ben.id, name: "ben-invite" });

  const annaLists = await lists(anna);
  assert.equal(annaLists.sent.length, 1);
  assert.equal(annaLists.friends.length, 0);

  const benLists = await lists(ben);
  assert.equal(benLists.received.length, 1);
  assert.equal(benLists.received[0].user.name, "anna-invite");
  assert.equal(benLists.received[0].user.email, undefined);
});

test("acceptation : les deux deviennent amis", async () => {
  const cleo = await register("cleo-accept");
  const dan = await register("dan-accept");
  const { body: request } = await invite(cleo, dan);

  const accepted = await call(dan, "POST", `/api/friends/requests/${request.id}/accept`);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.status, "friend");
  assert.ok(accepted.body.acceptedAt);

  assert.deepEqual((await lists(cleo)).friends.map((f) => f.user.id), [dan.id]);
  assert.deepEqual((await lists(dan)).friends.map((f) => f.user.id), [cleo.id]);
  assert.equal((await lists(dan)).received.length, 0);
});

test("acceptation : seul le destinataire peut accepter", async () => {
  const eva = await register("eva-accept");
  const fred = await register("fred-accept");
  const gus = await register("gus-accept");
  const { body: request } = await invite(eva, fred);

  assert.equal((await call(eva, "POST", `/api/friends/requests/${request.id}/accept`)).status, 404);
  assert.equal((await call(gus, "POST", `/api/friends/requests/${request.id}/accept`)).status, 404);
  assert.equal((await lists(eva)).sent.length, 1);
});

test("refus par le destinataire et annulation par l'expéditeur", async () => {
  const hana = await register("hana-decline");
  const ivan = await register("ivan-decline");

  const { body: first } = await invite(hana, ivan);
  assert.equal((await call(ivan, "DELETE", `/api/friends/requests/${first.id}`)).status, 204);
  assert.equal((await lists(hana)).sent.length, 0);

  // Après un refus, on peut inviter à nouveau, puis annuler soi-même.
  const { body: second } = await invite(hana, ivan);
  assert.equal((await call(hana, "DELETE", `/api/friends/requests/${second.id}`)).status, 204);
  assert.equal((await lists(ivan)).received.length, 0);
});

test("invitation : refus de s'inviter soi-même, utilisateur inconnu, doublon", async () => {
  const jo = await register("jo-errors");
  const kim = await register("kim-errors");

  assert.equal((await invite(jo, jo)).status, 400);
  assert.equal((await invite(jo, { id: new mongoose.Types.ObjectId().toString() })).status, 404);
  assert.equal((await invite(jo, { id: "pas-un-id" })).status, 404);

  assert.equal((await invite(jo, kim)).status, 201);
  const duplicate = await invite(jo, kim);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.message, "Invitation déjà envoyée");
});

test("invitation croisée : inviter quelqu'un qui m'a invité accepte directement", async () => {
  const lea = await register("lea-cross");
  const max = await register("max-cross");
  await invite(lea, max);

  const cross = await invite(max, lea);
  assert.equal(cross.status, 200);
  assert.equal(cross.body.status, "friend");
  assert.equal((await lists(lea)).friends.length, 1);

  const again = await invite(lea, max);
  assert.equal(again.status, 409);
  assert.equal(again.body.message, "Vous êtes déjà amis");
});

test("retirer un ami : l'amitié disparaît pour les deux", async () => {
  const nina = await register("nina-remove");
  const omar = await register("omar-remove");
  const { body: request } = await invite(nina, omar);
  await call(omar, "POST", `/api/friends/requests/${request.id}/accept`);

  assert.equal((await call(omar, "DELETE", `/api/friends/${nina.id}`)).status, 204);
  assert.equal((await lists(nina)).friends.length, 0);
  assert.equal((await lists(omar)).friends.length, 0);
  assert.equal((await call(omar, "DELETE", `/api/friends/${nina.id}`)).status, 404);
});

test("retirer un ami ne supprime pas une simple invitation en attente", async () => {
  const paul = await register("paul-pending");
  const quinn = await register("quinn-pending");
  await invite(paul, quinn);

  assert.equal((await call(paul, "DELETE", `/api/friends/${quinn.id}`)).status, 404);
  assert.equal((await lists(paul)).sent.length, 1);
});

test("recherche d'utilisateurs : par nom, sans moi, avec le statut de la relation", async () => {
  const rose = await register("rose-zorglub");
  const sam = await register("sam-zorglub");
  const tom = await register("tom-zorglub");
  const uma = await register("uma-zorglub");
  await register("vic-zorglub");

  await invite(rose, sam);
  await invite(tom, rose);
  const { body: request } = await invite(rose, uma);
  await call(uma, "POST", `/api/friends/requests/${request.id}/accept`);

  const { status, body } = await call(rose, "GET", "/api/users/search?q=ZORGLUB");
  assert.equal(status, 200);
  const byName = Object.fromEntries(body.map((user) => [user.name, user.status]));
  assert.deepEqual(byName, {
    "sam-zorglub": "sent",
    "tom-zorglub": "received",
    "uma-zorglub": "friend",
    "vic-zorglub": "none",
  });
  assert.ok(body.every((user) => user.email === undefined));
  assert.ok(body.find((user) => user.name === "tom-zorglub").requestId);
});

test("recherche d'utilisateurs : email exact uniquement, 2 caractères minimum", async () => {
  const wes = await register("wes-email");
  await register("xena-email");

  const exact = await call(wes, "GET", "/api/users/search?q=XENA-EMAIL@example.com");
  assert.deepEqual(exact.body.map((user) => user.name), ["xena-email"]);

  // Un fragment d'email ne permet pas de parcourir les adresses.
  const partial = await call(wes, "GET", "/api/users/search?q=example.com");
  assert.deepEqual(partial.body, []);

  assert.equal((await call(wes, "GET", "/api/users/search?q=x")).status, 400);
});

test("routes des amis protégées par JWT", async () => {
  for (const url of ["/api/friends", "/api/users/search?q=ab"]) {
    assert.equal((await fetch(base + url)).status, 401);
  }
});
