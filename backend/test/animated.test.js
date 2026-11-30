import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import { setCredentials } from '../src/lib/auth.js';
import { ffmpegAvailable, probe } from '../src/lib/media.js';

// Banniere animee des series et avatars animes des profils (conversions ffmpeg reelles).
const hasFfmpeg = await ffmpegAvailable();
const skip = !hasFfmpeg && 'ffmpeg absent';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function make(name, args) {
  const out = path.join(tmp, name);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args, out]);
  return out;
}

async function start() {
  const mediaDir = fs.mkdtempSync(path.join(tmp, 'media-'));
  const db = openDatabase(':memory:');
  setCredentials(db, 'moi', 'motdepasse1');
  const app = createApp(db, { mediaDir, processing: false });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'moi', password: 'motdepasse1' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (method, p, body, raw) => {
    const r = await fetch(base + p, {
      method,
      headers: { Cookie: cookie, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* corps non JSON */ }
    return { status: r.status, body: json, headers: r.headers, raw: text };
  };
  const download = async (url, file) => {
    const r = await fetch(base + url.replace(/^\/api/, ''), { headers: { Cookie: cookie } });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return r;
  };
  return { app, db, server, mediaDir, call, download, close: () => { server.close(); db.close(); } };
}

const videoStream = async (file) => (await probe(file)).streams.find((s) => s.codec_type === 'video');
const hasAudio = async (file) => (await probe(file)).streams.some((s) => s.codec_type === 'audio');

test('banniere animee : extrait automatique au milieu d un episode, video importee, retrait', { skip }, async () => {
  // Videos generees AVANT de demarrer le serveur : leur encodage est plus long que le delai keep-alive
  // du serveur de test, et fetch reutiliserait une connexion deja fermee.
  // Episode de 20 s, 1920 px de large, avec son ; clip importe de 12 s.
  const ep = make('ep.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=24', '-f', 'lavfi', '-i', 'sine', '-t', '20',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac']);
  const clip = make('clip.mp4', ['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-t', '12', '-c:v', 'libx264', '-pix_fmt', 'yuv420p']);
  const t = await start();
  try {
    const s = (await t.call('POST', '/series', { title: 'Hanabi' })).body;
    assert.equal(s.loop_url, null);
    // Sans episode pret : refus explicite.
    assert.equal((await t.call('POST', `/series/${s.id}/loop/auto`, {})).status, 400);

    const buf = fs.readFileSync(ep);
    const created = await t.call('POST', `/series/${s.id}/episodes`, { filename: 'Hanabi - 01.mp4', size: buf.length, number: 1 });
    assert.equal(created.status, 201, created.raw);
    const e = created.body;
    assert.equal((await t.call('PUT', `/episodes/${e.id}/upload?offset=0`, undefined, buf)).body.status, 'ready');

    const auto = await t.call('POST', `/series/${s.id}/loop/auto`, {});
    assert.equal(auto.status, 200, auto.raw);
    assert.match(auto.body.loop_url, new RegExp(`^/api/media/loop/${s.id}\\?v=`));
    assert.equal(auto.body.loop_file, undefined); // chemin interne jamais expose
    const got = path.join(tmp, 'loop.mp4');
    const r = await t.download(auto.body.loop_url, got);
    assert.equal(r.headers.get('content-type'), 'video/mp4');
    const v = await videoStream(got);
    assert.equal(v.codec_name, 'h264');
    assert.equal(v.width, 1280); // reduite a 1280 px
    assert.equal(await hasAudio(got), false); // sans le son
    assert.ok(Math.abs(Number((await probe(got)).format.duration) - 6) < 0.3);
    // Visible dans la liste des series (heros de l'accueil).
    assert.equal((await t.call('GET', '/series')).body[0].loop_url, auto.body.loop_url);

    // Video importee : 8 s gardees au plus ; l'ancienne boucle est supprimee du disque.
    const up = await t.call('PUT', `/series/${s.id}/loop`, undefined, fs.readFileSync(clip));
    assert.equal(up.status, 200, up.raw);
    assert.notEqual(up.body.loop_url, auto.body.loop_url);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'loops')).length, 1);
    await t.download(up.body.loop_url, got);
    assert.ok(Math.abs(Number((await probe(got)).format.duration) - 8) < 0.3);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'tmp')).length, 0); // fichier recu supprime

    // Fichier qui n'est pas une video : 422, aucune boucle remplacee.
    const bad = await t.call('PUT', `/series/${s.id}/loop`, undefined, Buffer.from('pas une video'));
    assert.equal(bad.status, 422);
    assert.equal((await t.call('GET', `/series/${s.id}`)).body.loop_url, up.body.loop_url);

    const del = await t.call('DELETE', `/series/${s.id}/loop`);
    assert.equal(del.body.loop_url, null);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'loops')).length, 0);
  } finally {
    t.close();
  }
});

test('banniere animee automatique : creee pour les series sans banniere, jamais recreee apres un retrait', { skip }, async () => {
  const ep = make('auto.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24', '-t', '10', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p']);
  const t = await start();
  try {
    const s = (await t.call('POST', '/series', { title: 'Auto' })).body;
    const empty = (await t.call('POST', '/series', { title: 'Vide' })).body;
    const buf = fs.readFileSync(ep);
    const e = (await t.call('POST', `/series/${s.id}/episodes`, { filename: 'Auto - 01.mp4', size: buf.length, number: 1 })).body;
    await t.call('PUT', `/episodes/${e.id}/upload?offset=0`, undefined, buf);

    await t.app.locals.refreshLoops(); // ce que fait le serveur au demarrage
    const after = (await t.call('GET', '/series')).body;
    assert.match(after.find((x) => x.id === s.id).loop_url, /^\/api\/media\/loop\//);
    assert.equal(after.find((x) => x.id === empty.id).loop_url, null); // aucun episode : rien a faire
    assert.equal(after[0].loop_auto, undefined); // reglage interne non expose

    // Retrait a la main : plus jamais recreee automatiquement.
    await t.call('DELETE', `/series/${s.id}/loop`);
    await t.app.locals.refreshLoops();
    assert.equal((await t.call('GET', `/series/${s.id}`)).body.loop_url, null);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'loops')).length, 0);
    // Une banniere creee a la main reactive le mode automatique (utile si elle est remplacee plus tard).
    assert.equal((await t.call('POST', `/series/${s.id}/loop/auto`, {})).status, 200);
  } finally {
    t.close();
  }
});

test('avatar anime : GIF converti en boucle carree, garde au changement de prenom, retire avec un emoji', { skip }, async () => {
  const gif = make('a.gif', ['-f', 'lavfi', '-i', 'testsrc2=size=400x300:rate=10', '-t', '6']);
  const t = await start();
  try {
    const me = (await t.call('GET', '/me/profiles')).body.find((p) => p.is_main);
    const up = await t.call('PUT', `/me/profiles/${me.id}/animation`, undefined, fs.readFileSync(gif));
    assert.equal(up.status, 200, up.raw);
    const anim = up.body.avatar.anim;
    assert.match(anim, /^[0-9a-f-]{36}$/);
    assert.ok(up.body.avatar.emoji && up.body.avatar.color); // repli pour les anciens affichages

    const vid = path.join(tmp, 'av.mp4');
    const r = await t.download(`/api/media/avatar/${anim}.mp4`, vid);
    assert.equal(r.headers.get('content-type'), 'video/mp4');
    const v = await videoStream(vid);
    assert.deepEqual([v.width, v.height], [256, 256]); // carre recadre
    assert.ok(Number((await probe(vid)).format.duration) <= 4.1); // 4 s au plus
    const poster = await t.call('GET', `/media/avatar/${anim}.jpg`);
    assert.equal(poster.headers.get('content-type'), 'image/jpeg');
    assert.equal((await t.call('GET', '/media/avatar/..%2F..%2Fcals.db')).status, 404);

    // Changement de prenom en renvoyant le meme avatar : l'animation reste.
    const renamed = await t.call('PUT', `/me/profiles/${me.id}`, { name: 'Moi', avatar: up.body.avatar });
    assert.equal(renamed.body.avatar.anim, anim);
    // Une animation inventee par le client n'est jamais acceptee.
    const forged = await t.call('PUT', `/me/profiles/${me.id}`, { name: 'Moi', avatar: { ...up.body.avatar, anim: '00000000-0000-0000-0000-000000000000' } });
    assert.equal(forged.body.avatar.anim, undefined);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'avatars')).length, 0); // fichiers de l'ancienne supprimes

    // Nouvel avatar anime puis retrait explicite.
    const again = await t.call('PUT', `/me/profiles/${me.id}/animation`, undefined, fs.readFileSync(gif));
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'avatars')).length, 2); // .mp4 + .jpg
    const removed = await t.call('DELETE', `/me/profiles/${me.id}/animation`);
    assert.equal(removed.body.avatar.anim, undefined);
    assert.equal(removed.body.avatar.emoji, again.body.avatar.emoji);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'avatars')).length, 0);

    // Un profil (droits de spectateur) peut animer son propre avatar ; la suppression du profil nettoie ses fichiers.
    const kid = (await t.call('POST', '/me/profiles', { name: 'Tom' })).body;
    await t.call('POST', '/me/profile', { id: kid.id });
    const own = await t.call('PUT', `/me/profiles/${kid.id}/animation`, undefined, fs.readFileSync(gif));
    assert.equal(own.status, 200, own.raw);
    assert.equal((await t.call('PUT', `/me/profiles/${me.id}/animation`, undefined, fs.readFileSync(gif))).status, 403);
    await t.call('POST', '/me/profile', { id: me.id });
    assert.equal((await t.call('DELETE', `/me/profiles/${kid.id}`)).status, 204);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'avatars')).length, 0);

    // Fichier illisible : 422 et aucun fichier laisse.
    assert.equal((await t.call('PUT', `/me/profiles/${me.id}/animation`, undefined, Buffer.from('GIF89a????'))).status, 422);
    assert.equal(fs.readdirSync(path.join(t.mediaDir, 'avatars')).length, 0);
  } finally {
    t.close();
  }
});
