import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

/*
 * Tests d'intégration : un vrai serveur MongoDB est lancé en mémoire par
 * mongodb-memory-server (Atlas n'est jamais utilisé) et les fichiers sont
 * écrits dans un dossier temporaire grâce à UPLOADS_DIR.
 */

let mongo, server, base, uploadsDir;

test.before(async () => {
  uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "gpc-uploads-"));
  // UPLOADS_DIR doit être défini avant l'import de l'application, car le
  // dossier des uploads est calculé au chargement du module.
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

/** Inscrit un utilisateur et renvoie son token et son identifiant. */
async function register(name) {
  const response = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email: `${name}@example.com`, password: "Password1!" }),
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  return { token: body.token, id: body.user.id };
}

/** Envoie un faux MP3 avec les champs texte donnés. */
async function uploadTrack(user, fields = {}) {
  const form = new FormData();
  form.append("audio", new Blob(["ID3 fake audio"], { type: "audio/mpeg" }), "riff.mp3");
  for (const [name, value] of Object.entries(fields)) form.append(name, value);

  const response = await fetch(`${base}/api/tracks`, {
    method: "POST",
    headers: { Authorization: `Bearer ${user.token}` },
    body: form,
  });
  return { status: response.status, body: await response.json() };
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
  return {
    status: response.status,
    type: response.headers.get("content-type") ?? "",
    body: text && response.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text,
  };
}

test("upload : piste privée par défaut avec métadonnées normalisées", async () => {
  const alice = await register("alice-upload");
  const { status, body } = await uploadTrack(alice, {
    title: "Blues in A",
    style: "Blues",
    tags: "Shuffle, 12 bars, shuffle",
    description: "Pour travailler la pentatonique",
  });

  assert.equal(status, 201);
  assert.equal(body.visibility, "private");
  assert.equal(body.style, "Blues");
  assert.deepEqual(body.tags, ["shuffle", "12 bars"]);
  assert.equal(body.storedName, undefined);
});

test("upload : métadonnée invalide → 400 et fichier nettoyé du disque", async () => {
  const alice = await register("alice-invalid");
  const before = await fs.readdir(uploadsDir);
  const { status } = await uploadTrack(alice, { visibility: "everyone" });
  assert.equal(status, 400);
  assert.deepEqual(await fs.readdir(uploadsDir), before);
});

test("audio : piste privée lisible par son propriétaire, invisible pour les autres", async () => {
  const alice = await register("alice-private");
  const bob = await register("bob-private");
  const { body: track } = await uploadTrack(alice, { title: "Secret" });

  const own = await call(alice, "GET", `/api/tracks/${track.id}/audio`);
  assert.equal(own.status, 200);
  assert.match(own.type, /audio\/mpeg/);

  const other = await call(bob, "GET", `/api/tracks/${track.id}/audio`);
  assert.equal(other.status, 404);
  assert.equal(other.body.message, "Piste inconnue");
});

test("PATCH : le propriétaire publie sa piste, elle devient lisible par tous", async () => {
  const alice = await register("alice-publish");
  const bob = await register("bob-publish");
  const { body: track } = await uploadTrack(alice, { title: "Rock jam" });

  const updated = await call(alice, "PATCH", `/api/tracks/${track.id}`, {
    visibility: "public",
    style: "Rock",
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.visibility, "public");
  assert.equal(updated.body.style, "Rock");
  assert.equal(updated.body.title, "Rock jam");

  const other = await call(bob, "GET", `/api/tracks/${track.id}/audio`);
  assert.equal(other.status, 200);
});

test("PATCH : un autre utilisateur ne peut pas modifier la piste (404)", async () => {
  const alice = await register("alice-patch");
  const bob = await register("bob-patch");
  const { body: track } = await uploadTrack(alice, { visibility: "public" });

  const attempt = await call(bob, "PATCH", `/api/tracks/${track.id}`, { title: "Volée" });
  assert.equal(attempt.status, 404);
});

test("PATCH : valeur invalide → 400, identifiant mal formé → 404", async () => {
  const alice = await register("alice-patch-invalid");
  const { body: track } = await uploadTrack(alice);

  const tooManyTags = Array.from({ length: 11 }, (_, i) => `tag${i}`);
  assert.equal(
    (await call(alice, "PATCH", `/api/tracks/${track.id}`, { tags: tooManyTags })).status,
    400,
  );
  assert.equal(
    (await call(alice, "PATCH", `/api/tracks/${track.id}`, { visibility: "friends" })).status,
    400,
  );
  assert.equal((await call(alice, "PATCH", "/api/tracks/pas-un-id", { title: "x" })).status, 404);
});

test("recent : uniquement les pistes publiques, les plus récentes d'abord, avec le nom du propriétaire", async () => {
  const carol = await register("carol-recent");
  await uploadTrack(carol, { title: "Recent private" });
  await uploadTrack(carol, { title: "Recent public 1", visibility: "public" });
  await uploadTrack(carol, { title: "Recent public 2", visibility: "public" });

  const { status, body } = await call(carol, "GET", "/api/tracks/recent?limit=20");
  assert.equal(status, 200);
  assert.ok(body.every((track) => track.visibility === "public"));

  const titles = body.map((track) => track.title);
  assert.ok(!titles.includes("Recent private"));
  assert.ok(titles.indexOf("Recent public 2") < titles.indexOf("Recent public 1"));
  assert.equal(body[0].owner.name, "carol-recent");
  assert.equal(body[0].owner.email, undefined);
});

test("search : fragment de texte, mes pistes privées incluses, celles des autres exclues", async () => {
  const dave = await register("dave-search");
  const erin = await register("erin-search");
  await uploadTrack(dave, { title: "Zydeco groove", visibility: "public" });
  await uploadTrack(dave, { title: "Zydeco secret" });
  await uploadTrack(erin, { title: "Zydeco erin draft" });

  const { status, body } = await call(erin, "GET", "/api/tracks/search?q=zyde&limit=20");
  assert.equal(status, 200);
  const titles = body.items.map((track) => track.title).sort();
  assert.deepEqual(titles, ["Zydeco erin draft", "Zydeco groove"]);
  assert.equal(body.total, 2);
});

test("search : filtre par style, recherche dans les tags", async () => {
  const frank = await register("frank-search");
  await uploadTrack(frank, { title: "Quokka funk", style: "Funk", tags: "quokkatag", visibility: "public" });
  await uploadTrack(frank, { title: "Quokka rock", style: "Rock", visibility: "public" });

  const byStyle = await call(frank, "GET", "/api/tracks/search?q=quokka&style=funk");
  assert.deepEqual(byStyle.body.items.map((t) => t.title), ["Quokka funk"]);

  const byText = await call(frank, "GET", "/api/tracks/search?q=QUOKKATAG");
  assert.deepEqual(byText.body.items.map((t) => t.title), ["Quokka funk"]);
});

test("search : le style « Autre » regroupe les styles hors liste", async () => {
  const jade = await register("jade-style");
  await uploadTrack(jade, { title: "Narval bossa", style: "Bossa nova" });
  await uploadTrack(jade, { title: "Narval autre", style: "Autre" });
  await uploadTrack(jade, { title: "Narval blues", style: "Blues" });
  await uploadTrack(jade, { title: "Narval sans style" });

  const other = await call(jade, "GET", "/api/tracks/search?q=narval&style=Autre&limit=20");
  assert.deepEqual(other.body.items.map((t) => t.title).sort(), ["Narval autre", "Narval bossa"]);

  const precise = await call(jade, "GET", "/api/tracks/search?q=narval&style=bossa%20nova");
  assert.deepEqual(precise.body.items.map((t) => t.title), ["Narval bossa"]);
});

test("search : le filtre tag renvoie toute la famille, tag exact uniquement", async () => {
  const hugo = await register("hugo-tag");
  const ines = await register("ines-tag");
  await uploadTrack(hugo, { title: "Wombat 1", tags: "wombat-family, warmup", visibility: "public" });
  await uploadTrack(hugo, { title: "Wombat 2", tags: "Wombat-Family" });
  await uploadTrack(ines, { title: "Wombat 3", tags: "wombat-family" });
  await uploadTrack(hugo, { title: "Wombat cousin", tags: "wombat-family-2", visibility: "public" });

  const own = await call(hugo, "GET", "/api/tracks/search?tag=WOMBAT-FAMILY&limit=20");
  assert.deepEqual(own.body.items.map((t) => t.title).sort(), ["Wombat 1", "Wombat 2"]);

  // Ines voit sa piste privée et la piste publique de Hugo, pas sa piste privée.
  const other = await call(ines, "GET", "/api/tracks/search?tag=wombat-family&limit=20");
  assert.deepEqual(other.body.items.map((t) => t.title).sort(), ["Wombat 1", "Wombat 3"]);
});

test("search : les caractères spéciaux sont cherchés comme du texte", async () => {
  const gina = await register("gina-search");
  await uploadTrack(gina, { title: "Solo (live) v2" });

  const special = await call(gina, "GET", `/api/tracks/search?q=${encodeURIComponent("(live)")}`);
  assert.equal(special.status, 200);
  assert.deepEqual(special.body.items.map((t) => t.title), ["Solo (live) v2"]);

  const wildcard = await call(gina, "GET", `/api/tracks/search?q=${encodeURIComponent(".*")}`);
  assert.equal(wildcard.body.total, 0);
});

test("audio : fichier disparu du disque → 404 JSON explicite", async () => {
  const henri = await register("henri-missing");
  const { body: track } = await uploadTrack(henri);
  const { Track } = await import("../src/models/Track.js");
  const stored = await Track.findById(track.id).select("+storedName");
  await fs.unlink(path.join(uploadsDir, stored.storedName));

  const response = await call(henri, "GET", `/api/tracks/${track.id}/audio`);
  assert.equal(response.status, 404);
  assert.match(response.type, /application\/json/);
  assert.equal(response.body.message, "Fichier audio absent du serveur");
});

test("delete : une piste dont le fichier a disparu peut quand même être supprimée", async () => {
  const iris = await register("iris-missing");
  const { body: track } = await uploadTrack(iris);
  const { Track } = await import("../src/models/Track.js");
  const stored = await Track.findById(track.id).select("+storedName");
  await fs.unlink(path.join(uploadsDir, stored.storedName));

  assert.equal((await call(iris, "DELETE", `/api/tracks/${track.id}`)).status, 204);
  assert.equal(await Track.exists({ _id: track.id }), null);
});

test("routes des pistes protégées par JWT", async () => {
  for (const url of ["/api/tracks/recent", "/api/tracks/search?q=a"]) {
    const response = await fetch(base + url);
    assert.equal(response.status, 401);
  }
});
