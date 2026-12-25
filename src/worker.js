import MODELE from "../index.html";
import ADMIN from "./admin.html";
import P_BLEU from "../partage.jpg";
import P_ROSE from "../partage-rose.jpg";
import P_ROUGE from "../partage-rouge.jpg";
import P_VERT from "../partage-vert.jpg";

const JOUR = 86400, enc = new TextEncoder();
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/wav": "wav" };
const MAX_IMAGE = 4e6, MAX_AUDIO = 12e6;
const PARTAGES = { "partage.jpg": P_BLEU, "partage-rose.jpg": P_ROSE, "partage-rouge.jpg": P_ROUGE, "partage-vert.jpg": P_VERT };
const COULEURS = ["bleu", "rose", "rouge", "vert"];
const RESERVES = new Set(["admin", "api", "media", "partage", "favicon", "robots"]);

class Erreur extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const now = () => Math.floor(Date.now() / 1000);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const alea = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const json = (d, code = 200, h = {}) => new Response(JSON.stringify(d), { status: code, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...h } });
const html = (b, code = 200, h = {}) => new Response(b, { status: code, headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY", "Cache-Control": "no-store", ...h } });

/* ── Base de données : créée toute seule au premier appel ── */
let pret;
const base = env => pret ??= env.DB.batch([
  `CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, tel TEXT NOT NULL DEFAULT '', config TEXT NOT NULL, publie INTEGER NOT NULL DEFAULT 0, cree INTEGER NOT NULL, modifie INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reponses (client TEXT NOT NULL, cle TEXT NOT NULL, presence TEXT NOT NULL, nom TEXT NOT NULL, telephone TEXT NOT NULL, relation TEXT NOT NULL, recu INTEGER NOT NULL, PRIMARY KEY (client, cle))`,
  `CREATE TABLE IF NOT EXISTS essais (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, fin INTEGER NOT NULL)`
].map(q => env.DB.prepare(q))).catch(e => { pret = null; throw e; });

/* Compte les essais dans une fenêtre de temps ; vrai si la limite est dépassée */
async function trop(env, cle, max, duree) {
  const t = now();
  const r = await env.DB.prepare(`INSERT INTO essais VALUES (?1, 1, ?2) ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN fin < ?3 THEN 1 ELSE n + 1 END, fin = CASE WHEN fin < ?3 THEN ?2 ELSE fin END RETURNING n`).bind(cle, t + duree, t).first();
  if (r.n === 1) await env.DB.prepare("DELETE FROM essais WHERE fin < ?").bind(t).run();
  return r.n > max;
}

/* ── Session administrateur : cookie signé avec le mot de passe ── */
async function signer(env, texte) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(texte)));
}
const egal = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function estAdmin(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const m = /(?:^|;\s*)session=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get("Cookie") || "");
  return !!m && +m[1] > now() && egal(m[2], await signer(env, "session:" + m[1]));
}
const cookie = (v, age) => ({ "Set-Cookie": `session=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });

/* ── Nettoyage de la configuration envoyée par le formulaire ── */
const txt = (v, n = 200) => typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, n) : "";
const liste = (v, n, f) => (Array.isArray(v) ? v : []).slice(0, n).map(f).filter(Boolean);
function propre(c, id) {
  c = c && typeof c === "object" ? c : {};
  const o = k => c[k] && typeof c[k] === "object" ? c[k] : {};
  const media = v => typeof v === "string" && new RegExp(`^/media/${id}/[0-9a-f]{20}\\.[a-z0-9]{2,4}$`).test(v) ? v : "";
  const jour = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : "";
  const evt = e => txt(e?.nom, 60) && { nom: txt(e.nom, 60), heure: txt(e.heure, 20) };
  const carte = txt(o("lieu").carte, 1000);
  if (carte && !/^https:\/\//i.test(carte)) throw new Erreur(400, "Le lien Google Maps doit commencer par https://");
  return {
    mariee: txt(c.mariee, 60), marie: txt(c.marie, 60), date: txt(c.date, 80), dateISO: jour(c.dateISO),
    couleur: COULEURS.includes(c.couleur) ? c.couleur : "bleu", musique: media(c.musique),
    photos: { couple: media(o("photos").couple), coupleDetoure: media(o("photos").coupleDetoure), table: media(o("photos").table), tissu: media(o("photos").tissu), modeles: liste(o("photos").modeles, 8, media) },
    textes: { ouverture: txt(o("textes").ouverture), oui: txt(o("textes").oui, 60), verset: txt(o("textes").verset, 600), versetRef: txt(o("textes").versetRef, 80), histoireTitre: txt(o("textes").histoireTitre, 80) },
    histoire: txt(c.histoire, 3000),
    theme: { nom: txt(o("theme").nom, 60), phrase: txt(o("theme").phrase, 300) },
    rsvp: { dateLimite: txt(o("rsvp").dateLimite, 80), limiteISO: jour(o("rsvp").limiteISO), relations: ["Famille du marié", "Famille de la mariée", "Ami(e)", "Collègue"], merciOui: txt(o("rsvp").merciOui, 300), merciNon: txt(o("rsvp").merciNon, 300) },
    programme1: liste(c.programme1, 10, evt), programme2: liste(c.programme2, 10, evt),
    tenueJour: { titre: txt(o("tenueJour").titre, 80), note: txt(o("tenueJour").note, 400), couleurs: liste(o("tenueJour").couleurs, 6, x => Array.isArray(x) && /^#[0-9a-f]{6}$/i.test(x[1]) && [txt(x[0], 40), x[1]]) },
    tenueSoir: { titre: txt(o("tenueSoir").titre, 80), note: txt(o("tenueSoir").note, 400) },
    lieu: { nom: txt(o("lieu").nom, 160), carte },
    cadeaux: { texte: txt(o("cadeaux").texte, 800), options: liste(o("cadeaux").options, 6, g => txt(g?.valeur, 120) && { nom: txt(g.nom, 60), valeur: txt(g.valeur, 120) }) },
    contacts: liste(c.contacts, 6, p => txt(p?.tel, 30).replace(/\D/g, "").length > 5 && { nom: txt(p.nom, 60), tel: txt(p.tel, 30) }),
    messageWhatsApp: txt(c.messageWhatsApp, 300),
    partage: { titre: "", description: txt(o("partage").description, 200), image: media(o("partage").image) }
  };
}
const slugifier = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const verifSlug = v => { const s = slugifier(txt(v, 100)); if (s.length < 3 || RESERVES.has(s)) throw new Erreur(400, "Ce lien n'est pas utilisable : choisissez au moins 3 lettres."); return s; };

/* ── API ── */
const fiche = r => ({ id: r.id, slug: r.slug, tel: r.tel, publie: !!r.publie, modifie: r.modifie, config: JSON.parse(r.config) });
async function lireJson(req) { try { return await req.json(); } catch { throw new Erreur(400, "Données illisibles."); } }
async function viderMedias(env, id, garder = "") {
  let cursor;
  do {
    const l = await env.MEDIA.list({ prefix: id + "/", cursor });
    for (const k of l.keys) if (!garder.includes(k.name)) await env.MEDIA.delete(k.name);
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
}
async function api(req, env, url, p, ctx) {
  const M = req.method;
  if (M !== "GET" && req.headers.get("Origin") !== url.origin) throw new Erreur(403, "Origine refusée.");

  if (p[1] === "login" && M === "POST") {
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10) throw new Erreur(503, "Mot de passe administrateur non configuré (10 caractères minimum).");
    if (await trop(env, "login:" + req.headers.get("CF-Connecting-IP"), 10, 900)) throw new Erreur(429, "Trop d'essais. Réessayez dans 15 minutes.");
    const { motdepasse } = await lireJson(req);
    if (!egal(await signer(env, "mdp:" + motdepasse), await signer(env, "mdp:" + env.ADMIN_PASSWORD))) throw new Erreur(401, "Mot de passe incorrect.");
    const fin = String(now() + 30 * JOUR);
    return json({ ok: true }, 200, cookie(fin + "." + await signer(env, "session:" + fin), 30 * JOUR));
  }
  if (p[1] === "logout" && M === "POST") return json({ ok: true }, 200, cookie("", 0));
  if (!await estAdmin(req, env)) throw new Erreur(401, "Connectez-vous.");
  if (p[1] !== "clients") throw new Erreur(404, "Introuvable.");

  if (!p[2]) {
    if (M === "GET") {
      const { results } = await env.DB.prepare(`SELECT c.id, c.slug, c.tel, c.publie, c.modifie, c.config, COUNT(r.cle) AS total, COALESCE(SUM(r.presence = 'Oui'), 0) AS oui FROM clients c LEFT JOIN reponses r ON r.client = c.id GROUP BY c.id ORDER BY c.cree DESC`).all();
      return json(results.map(r => { const c = JSON.parse(r.config); return { id: r.id, slug: r.slug, tel: r.tel, publie: !!r.publie, mariee: c.mariee, marie: c.marie, date: c.date, total: r.total, oui: r.oui }; }));
    }
    if (M === "POST") {
      const d = await lireJson(req), id = alea(6), c = propre(d.config, id);
      if (!c.mariee || !c.marie) throw new Erreur(400, "Indiquez les deux prénoms.");
      const racine = verifSlug(`${c.mariee} et ${c.marie}`);
      for (let i = 1; i < 30; i++) {
        const slug = i === 1 ? racine : `${racine}-${i}`;
        const r = await env.DB.prepare("INSERT OR IGNORE INTO clients VALUES (?,?,?,?,0,?,?)").bind(id, slug, "", JSON.stringify(c), now(), now()).run();
        if (r.meta.changes) return json({ id, slug });
      }
      throw new Erreur(409, "Trop d'invitations portent ces prénoms.");
    }
  }
  const id = p[2];
  const row = /^[0-9a-f]{12}$/.test(id) && await env.DB.prepare("SELECT * FROM clients WHERE id = ?").bind(id).first();
  if (!row) throw new Erreur(404, "Cette invitation n'existe plus.");

  if (!p[3]) {
    if (M === "GET") return json(fiche(row));
    if (M === "PUT") {
      const d = await lireJson(req), c = propre(d.config, id), slug = verifSlug(d.slug);
      if (!c.mariee || !c.marie) throw new Erreur(400, "Indiquez les deux prénoms.");
      if (await env.DB.prepare("SELECT 1 FROM clients WHERE slug = ? AND id <> ?").bind(slug, id).first()) throw new Erreur(409, "Ce lien est déjà pris par un autre couple.");
      const texte = JSON.stringify(c);
      await env.DB.prepare("UPDATE clients SET slug=?, tel=?, config=?, publie=?, modifie=? WHERE id=?").bind(slug, txt(d.tel, 30), texte, d.publie ? 1 : 0, now(), id).run();
      ctx.waitUntil(viderMedias(env, id, texte));
      return json(fiche(await env.DB.prepare("SELECT * FROM clients WHERE id = ?").bind(id).first()));
    }
    if (M === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM reponses WHERE client = ?").bind(id), env.DB.prepare("DELETE FROM clients WHERE id = ?").bind(id)]);
      await viderMedias(env, id);
      return json({ ok: true });
    }
  }
  if (p[3] === "media" && M === "POST") {
    const type = (req.headers.get("Content-Type") || "").split(";")[0].toLowerCase(), ext = TYPES[type];
    if (!ext) throw new Erreur(415, "Format non accepté. Photos : JPG, PNG ou WebP. Musique : MP3 ou M4A.");
    const max = type.startsWith("audio") ? MAX_AUDIO : MAX_IMAGE;
    if (+req.headers.get("Content-Length") > max) throw new Erreur(413, `Fichier trop lourd (${max / 1e6} Mo maximum).`);
    const b = await req.arrayBuffer();
    if (!b.byteLength || b.byteLength > max) throw new Erreur(413, `Fichier vide ou trop lourd (${max / 1e6} Mo maximum).`);
    const cle = `${id}/${alea(10)}.${ext}`;
    await env.MEDIA.put(cle, b, { metadata: { type } });
    return json({ url: "/media/" + cle });
  }
  if (p[3] === "reponses") {
    if (M === "GET") return json((await env.DB.prepare("SELECT cle, presence, nom, telephone, relation, recu FROM reponses WHERE client = ? ORDER BY recu DESC").bind(id).all()).results);
    if (M === "DELETE" && p[4]) { await env.DB.prepare("DELETE FROM reponses WHERE client = ? AND cle = ?").bind(id, p[4]).run(); return json({ ok: true }); }
  }
  throw new Erreur(405, "Action non prévue.");
}

/* ── Photos et musique (lecture partielle exigée par l'iPhone pour le son) ── */
async function media(req, env, cle) {
  const { value, metadata } = await env.MEDIA.getWithMetadata(cle, "arrayBuffer");
  if (!value) return new Response("Introuvable", { status: 404 });
  const n = value.byteLength, h = { "Content-Type": metadata?.type || "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") || "");
  if (m && (m[1] || m[2])) {
    const a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    if (a > z) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${n}` } });
    return new Response(value.slice(a, z + 1), { status: 206, headers: { ...h, "Content-Range": `bytes ${a}-${z}/${n}` } });
  }
  return new Response(value, { headers: h });
}

/* ── Page d'un couple ── */
const q = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function page(row, url) {
  const c = JSON.parse(row.config), ton = c.couleur || "bleu", adresse = `${url.origin}/${row.slug}`;
  const titre = `${c.mariee} & ${c.marie} ${c.textes.oui}`, desc = c.partage.description, image = url.origin + (c.partage.image || (ton === "bleu" ? "/partage.jpg" : `/partage-${ton}.jpg`));
  c.enLigne = true; c.rsvp.endpoint = `/${row.slug}/rsvp`; c.partage = { titre, description: desc, url: adresse, image };
  const m = (k, v, a = "property") => `<meta ${a}="${k}" content="${q(v)}">`;
  const og = [m("description", desc, "name"), m("og:type", "website"), m("og:locale", "fr_FR"), m("og:title", titre), m("og:description", desc), m("og:url", adresse), m("og:image", image), m("og:image:width", "1200"), m("og:image:height", "630"), m("twitter:card", "summary_large_image", "name")].join("\n");
  const data = JSON.stringify(c).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  return MODELE
    .replace('<html lang="fr">', () => `<html lang="fr" data-couleur="${ton}">`)
    .replace(/<title>[^]*?<\/title>/, () => `<title>${q(titre)}</title>`)
    .replace(/<!-- OG:DEBUT -->[^]*?<!-- OG:FIN -->/, () => og)
    .replace(/<!-- CONFIG:CLIENT[^>]*-->/, () => `<script>Object.assign(CONFIG, ${data})</script>`);
}
const info = (t, code) => html(`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Invitation</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#DCEEFB;color:#14205C;font:18px/1.6 Georgia,serif;text-align:center"><p style="padding:24px;max-width:26em">${t}</p>`, code);

async function rsvp(req, env, row) {
  if (+req.headers.get("Content-Length") > 5000) throw new Erreur(413, "Trop long.");
  if (await trop(env, `rsvp:${row.id}:${req.headers.get("CF-Connecting-IP")}`, 60, 3600)) throw new Erreur(429, "Trop de réponses. Réessayez plus tard.");
  const f = new URLSearchParams(await req.text()), g = (k, n) => txt(f.get(k) ?? "", n);
  const presence = g("presence", 3), nom = g("nom", 120), tel = g("telephone", 30), relation = g("relation", 60), num = tel.replace(/\D/g, "");
  if (!["Oui", "Non"].includes(presence) || nom.length < 2 || num.length < 8 || num.length > 15 || !JSON.parse(row.config).rsvp.relations.includes(relation)) throw new Erreur(400, "Réponse incomplète.");
  // même nom + même numéro = l'invité corrige sa réponse
  const cle = hex(await crypto.subtle.digest("SHA-256", enc.encode(num + "|" + slugifier(nom) + "|" + (slugifier(nom) ? "" : nom)))).slice(0, 24);
  await env.DB.prepare("INSERT INTO reponses VALUES (?,?,?,?,?,?,?) ON CONFLICT(client, cle) DO UPDATE SET presence=excluded.presence, nom=excluded.nom, telephone=excluded.telephone, relation=excluded.relation, recu=excluded.recu").bind(row.id, cle, presence, nom, tel, relation, now()).run();
  return json({ ok: true });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname.split("/").filter(Boolean), lecture = req.method === "GET" || req.method === "HEAD";
    try {
      if (!p.length) return Response.redirect(url.origin + "/admin", 302);
      if (Object.hasOwn(PARTAGES, p[0])) return new Response(PARTAGES[p[0]], { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" } });
      if (p[0] === "admin" && !p[1]) return html(ADMIN, 200, { "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" });
      if (p[0] === "media" && p.length === 3 && lecture) return await media(req, env, `${p[1]}/${p[2]}`);
      if (/\./.test(p[0])) return new Response("Introuvable", { status: 404 });
      await base(env);
      if (p[0] === "api") return await api(req, env, url, p, ctx);
      const row = await env.DB.prepare("SELECT * FROM clients WHERE slug = ?").bind(p[0].toLowerCase()).first();
      const visible = row && (row.publie || await estAdmin(req, env));
      if (visible && p.length === 1 && lecture) return html(page(row, url));
      if (visible && p.length === 2 && p[1] === "rsvp" && req.method === "POST") return await rsvp(req, env, row);
      return info("Cette invitation n'est pas disponible. Vérifiez le lien reçu auprès des mariés.", 404);
    } catch (e) {
      if (e instanceof Erreur) return json({ erreur: e.message }, e.code);
      console.error(e.stack || e);
      return json({ erreur: "Le serveur a rencontré un problème. Réessayez." }, 500);
    }
  }
};
