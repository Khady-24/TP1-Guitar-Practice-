import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

/*
 * Tests d'intégration du partage entre amis, de la page « Partagés avec moi »,
 * du fil d'activité et du téléchargement. MongoDB en mémoire, dossier
 * d'uploads temporaire.
 */

let mongo, server, base, uploadsDir;

test.before(async () => {
  uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "gpc-sharing-"));
  process.env.UPLOADS_DIR = uploadsDir;

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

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

async function call(user, method, url, body) {
  const response = await fetch(base + url, {
    method,
    headers: {
      Authorization: `Bearer ${user.token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = response.headers.get("content-type") ?? "";
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text && type.includes("json") ? JSON.parse(text) : text,
  };
}

async function uploadTrack(user, fields = {}) {
  const form = new FormData();
  form.append("audio", new Blob(["ID3 fake audio"], { type: "audio/mpeg" }), "jam session.mp3");
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  const response = await fetch(`${base}/api/tracks`, {
    method: "POST",
    headers: { Authorization: `Bearer ${user.token}` },
    body: form,
  });
  assert.equal(response.status, 201);
  return response.json();
}

/** Rend deux utilisateurs amis (invitation puis acceptation). */
async function befriend(a, b) {
  const { body: request } = await call(a, "POST", "/api/friends/requests", { userId: b.id });
  await call(b, "POST", `/api/friends/requests/${request.id}/accept`);
}

const share = (owner, track, ...friends) =>
  call(owner, "PUT", `/api/tracks/${track.id}/shares`, { userIds: friends.map((f) => f.id) });

test("partage : un ami lit une piste privée partagée, les autres non", async () => {
  const alma = await register("alma-share");
  const bruno = await register("bruno-share");
  const chen = await register("chen-share");
  await befriend(alma, bruno);
  const track = await uploadTrack(alma, { title: "Privée partagée" });

  assert.equal((await call(bruno, "GET", `/api/tracks/${track.id}/audio`)).status, 404);

  const shared = await share(alma, track, bruno);
  assert.equal(shared.status, 200);
  assert.deepEqual(shared.body.sharedWith, [{ id: bruno.id, name: "bruno-share" }]);
  assert.equal(shared.body.visibility, "private");

  assert.equal((await call(bruno, "GET", `/api/tracks/${track.id}/audio`)).status, 200);
  assert.equal((await call(chen, "GET", `/api/tracks/${track.id}/audio`)).status, 404);
});

test("partage : refusé avec un non-ami, réservé au propriétaire, corps validé", async () => {
  const dina = await register("dina-share");
  const eli = await register("eli-share");
  const fay = await register("fay-share");
  await befriend(dina, eli);
  const track = await uploadTrack(dina);

  const notFriend = await share(dina, track, fay);
  assert.equal(notFriend.status, 400);
  assert.equal(notFriend.body.message, "Vous ne pouvez partager qu'avec vos amis");

  // Eli est ami avec Dina mais n'est pas propriétaire : la piste « n'existe pas ».
  assert.equal((await share(eli, track, dina)).status, 404);

  const badBody = await call(dina, "PUT", `/api/tracks/${track.id}/shares`, { userIds: "x" });
  assert.equal(badBody.status, 400);
});

test("stopper un partage avec un ami : il perd l'accès immédiatement", async () => {
  const gaby = await register("gaby-stop");
  const hugo = await register("hugo-stop");
  const iris = await register("iris-stop");
  await befriend(gaby, hugo);
  await befriend(gaby, iris);
  const track = await uploadTrack(gaby);
  await share(gaby, track, hugo, iris);

  const stopped = await call(gaby, "DELETE", `/api/tracks/${track.id}/shares/${hugo.id}`);
  assert.equal(stopped.status, 200);
  assert.deepEqual(stopped.body.sharedWith.map((u) => u.name), ["iris-stop"]);

  assert.equal((await call(hugo, "GET", `/api/tracks/${track.id}/audio`)).status, 404);
  assert.equal((await call(iris, "GET", `/api/tracks/${track.id}/audio`)).status, 200);

  // Stopper un partage qui n'existe plus → 404.
  assert.equal(
    (await call(gaby, "DELETE", `/api/tracks/${track.id}/shares/${hugo.id}`)).status,
    404,
  );
});

test("stopper tous les partages avec une liste vide", async () => {
  const jade = await register("jade-stop-all");
  const kofi = await register("kofi-stop-all");
  await befriend(jade, kofi);
  const track = await uploadTrack(jade);
  await share(jade, track, kofi);

  const cleared = await call(jade, "PUT", `/api/tracks/${track.id}/shares`, { userIds: [] });
  assert.deepEqual(cleared.body.sharedWith, []);
  assert.equal((await call(kofi, "GET", `/api/tracks/${track.id}/audio`)).status, 404);
});

test("retirer un ami stoppe les partages dans les deux sens", async () => {
  const lina = await register("lina-unfriend");
  const marc = await register("marc-unfriend");
  await befriend(lina, marc);
  const linaTrack = await uploadTrack(lina);
  const marcTrack = await uploadTrack(marc);
  await share(lina, linaTrack, marc);
  await share(marc, marcTrack, lina);

  assert.equal((await call(lina, "DELETE", `/api/friends/${marc.id}`)).status, 204);

  assert.equal((await call(marc, "GET", `/api/tracks/${linaTrack.id}/audio`)).status, 404);
  assert.equal((await call(lina, "GET", `/api/tracks/${marcTrack.id}/audio`)).status, 404);
});

test("mes pistes : la liste des destinataires n'est visible que par le propriétaire", async () => {
  const nils = await register("nils-owner");
  const olga = await register("olga-owner");
  await befriend(nils, olga);
  const track = await uploadTrack(nils, { title: "Narval secret" });
  await share(nils, track, olga);

  const mine = await call(nils, "GET", "/api/tracks");
  assert.deepEqual(mine.body.items[0].sharedWith, [{ id: olga.id, name: "olga-owner" }]);

  const received = await call(olga, "GET", "/api/tracks/shared-with-me");
  assert.equal(received.body.items[0].sharedWith, undefined);
});

test("partagés avec moi : uniquement les pistes reçues, avec le propriétaire", async () => {
  const paz = await register("paz-received");
  const quim = await register("quim-received");
  await befriend(paz, quim);
  const shared = await uploadTrack(paz, { title: "Pour Quim" });
  await uploadTrack(paz, { title: "Pas pour Quim" });
  await uploadTrack(paz, { title: "Publique", visibility: "public" });
  await share(paz, shared, quim);

  const { status, body } = await call(quim, "GET", "/api/tracks/shared-with-me");
  assert.equal(status, 200);
  assert.deepEqual(body.items.map((t) => t.title), ["Pour Quim"]);
  assert.equal(body.items[0].owner.name, "paz-received");
  assert.equal(body.total, 1);
});

test("recherche : les pistes partagées avec moi sont trouvables", async () => {
  const rui = await register("rui-search");
  const sara = await register("sara-search");
  await befriend(rui, sara);
  const track = await uploadTrack(rui, { title: "Xylophone partagé" });

  const before = await call(sara, "GET", "/api/tracks/search?q=xylophone");
  assert.equal(before.body.total, 0);

  await share(rui, track, sara);
  const after = await call(sara, "GET", "/api/tracks/search?q=xylophone");
  assert.deepEqual(after.body.items.map((t) => t.title), ["Xylophone partagé"]);
});

test("activité : publications et partages de mes amis, du plus récent au plus ancien", async () => {
  const tina = await register("tina-activity");
  const ugo = await register("ugo-activity");
  const vera = await register("vera-activity");
  const stranger = await register("walt-activity");
  await befriend(tina, ugo);
  await befriend(tina, vera);

  await uploadTrack(ugo, { title: "Ugo publie", visibility: "public" });
  const forTina = await uploadTrack(vera, { title: "Vera partage" });
  await share(vera, forTina, tina);
  await uploadTrack(ugo, { title: "Ugo garde privé" });
  await uploadTrack(stranger, { title: "Inconnu publie", visibility: "public" });

  const { status, body } = await call(tina, "GET", "/api/activity");
  assert.equal(status, 200);
  assert.deepEqual(
    body.map((event) => [event.type, event.actor.name, event.track.title]),
    [
      ["shared", "vera-activity", "Vera partage"],
      ["published", "ugo-activity", "Ugo publie"],
    ],
  );
  assert.equal(body[0].track.owner.name, "vera-activity");
});

test("activité : passer une piste en public crée un événement, la repasser en privé le masque", async () => {
  const xavi = await register("xavi-toggle");
  const yara = await register("yara-toggle");
  await befriend(xavi, yara);
  const track = await uploadTrack(xavi, { title: "Bascule" });

  assert.deepEqual((await call(yara, "GET", "/api/activity")).body, []);

  await call(xavi, "PATCH", `/api/tracks/${track.id}`, { visibility: "public" });
  const published = (await call(yara, "GET", "/api/activity")).body;
  assert.deepEqual(published.map((e) => e.type), ["published"]);

  await call(xavi, "PATCH", `/api/tracks/${track.id}`, { visibility: "private" });
  assert.deepEqual((await call(yara, "GET", "/api/activity")).body, []);
});

test("activité : un partage d'un ami avec quelqu'un d'autre n'apparaît pas", async () => {
  const zoe = await register("zoe-others");
  const abel = await register("abel-others");
  const bea = await register("bea-others");
  await befriend(zoe, abel);
  await befriend(abel, bea);
  const track = await uploadTrack(abel, { title: "Pour Bea seulement" });
  await share(abel, track, bea);

  assert.deepEqual((await call(zoe, "GET", "/api/activity")).body, []);
  assert.equal((await call(bea, "GET", "/api/activity")).body.length, 1);
});

test("activité : stopper le partage retire l'événement du fil du destinataire", async () => {
  const cyril = await register("cyril-revoke");
  const dora = await register("dora-revoke");
  await befriend(cyril, dora);
  const track = await uploadTrack(cyril);
  await share(cyril, track, dora);
  assert.equal((await call(dora, "GET", "/api/activity")).body.length, 1);

  await call(cyril, "DELETE", `/api/tracks/${track.id}/shares/${dora.id}`);
  assert.deepEqual((await call(dora, "GET", "/api/activity")).body, []);
});

test("activité : supprimer une piste supprime ses événements", async () => {
  const emil = await register("emil-delete");
  const flor = await register("flor-delete");
  await befriend(emil, flor);
  const track = await uploadTrack(emil, { visibility: "public" });
  assert.equal((await call(flor, "GET", "/api/activity")).body.length, 1);

  await call(emil, "DELETE", `/api/tracks/${track.id}`);
  const { Activity } = await import("../src/models/Activity.js");
  assert.equal(await Activity.countDocuments({ track: track.id }), 0);
  assert.deepEqual((await call(flor, "GET", "/api/activity")).body, []);
});

test("téléchargement : ?download=1 envoie le fichier en pièce jointe avec son nom d'origine", async () => {
  const gil = await register("gil-download");
  const track = await uploadTrack(gil);

  const download = await call(gil, "GET", `/api/tracks/${track.id}/audio?download=1`);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition"), /attachment; filename="jam session\.mp3"/);

  const stream = await call(gil, "GET", `/api/tracks/${track.id}/audio`);
  assert.equal(stream.headers.get("content-disposition"), null);
});

test("routes de partage et d'activité protégées par JWT", async () => {
  for (const url of ["/api/activity", "/api/tracks/shared-with-me"]) {
    assert.equal((await fetch(base + url)).status, 401);
  }
});
