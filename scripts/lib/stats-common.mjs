// Statistiques des réseaux (YouTube, Instagram, Facebook, X) : stockage, appels HTTP, chiffrement
// des jetons enregistrés dans le dépôt, et analyse par Claude de ce qui marche.
//
// Un fichier par réseau : data/stats/<réseau>.json
//   { network, updatedAt, accounts: { <marque>: Compte } }
// Compte :
//   { ok, pending, error, checkedAt, updatedAt,
//     profile: { name, handle, url, avatar, followers, following, posts, totalViews },
//     daily:   { "AAAA-MM-JJ": { followers, views, reach, … } },     ← courbes (cumulées d'un relevé à l'autre)
//     items:   [ { id, title, url, thumb, publishedAt, kind, views, likes, … } ],  ← vidéos / posts
//     breakdowns: { traffic: [[clé, valeur]], … },
//     analysis, analysisAt }
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { ROOT, readJsonIfExists, writeSideFile } from "./store.mjs";

export const NETWORKS = ["youtube", "instagram", "facebook", "x"];
export const NETWORK_NAMES = { youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", x: "X" };
const KEEP_DAYS = 800;
const MAX_ITEMS = 300;

const fileOf = (net) => `data/stats/${net}.json`;

export function loadNet(net) {
  const d = readJsonIfExists(fileOf(net), null) || {};
  return { network: net, updatedAt: null, accounts: {}, ...d };
}

export function saveNet(net, data) {
  fs.mkdirSync(path.join(ROOT, "data/stats"), { recursive: true });
  data.updatedAt = new Date().toISOString();
  for (const acc of Object.values(data.accounts)) prune(acc);
  writeSideFile(fileOf(net), data);
}

function prune(acc) {
  if (acc.daily) {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    const days = Object.keys(acc.daily).sort();
    const sorted = {};
    for (const d of days) if (d >= cutoff) sorted[d] = acc.daily[d];
    acc.daily = sorted;
  }
  if (Array.isArray(acc.items)) {
    acc.items.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
    acc.items = acc.items.slice(0, MAX_ITEMS);
  }
}

/** Ajoute des valeurs aux courbes du compte : { "AAAA-MM-JJ": { clé: valeur } }. Les valeurs nulles n'écrasent rien. */
export function mergeDaily(acc, byDay) {
  acc.daily = acc.daily || {};
  for (const [day, vals] of Object.entries(byDay)) {
    const row = (acc.daily[day] = acc.daily[day] || {});
    for (const [k, v] of Object.entries(vals)) if (v != null && Number.isFinite(v)) row[k] = v;
  }
}

/** Fusionne la liste des vidéos / posts : les chiffres du dernier relevé remplacent les anciens, rien n'est perdu. */
export function mergeItems(acc, fresh) {
  const byId = new Map((acc.items || []).map((i) => [i.id, i]));
  for (const it of fresh) {
    const clean = Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined && v !== null && !(typeof v === "number" && !Number.isFinite(v))));
    byId.set(it.id, { ...byId.get(it.id), ...clean });
  }
  acc.items = [...byId.values()];
}

export const today = () => new Date().toISOString().slice(0, 10);
export const daysAgo = (n, from = Date.now()) => new Date(from - n * 864e5).toISOString().slice(0, 10);
/** Jour d'une valeur « period=day » de Meta : end_time = fin de journée (minuit heure du Pacifique). */
export const metaDay = (endTime) => new Date(Date.parse(endTime) - 12 * 3600e3).toISOString().slice(0, 10);
export const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
export const firstLine = (s, n = 140) => {
  const t = String(s || "").split("\n").map((x) => x.trim()).find(Boolean) || "";
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

/** Appel HTTP JSON avec un message d'erreur lisible. */
export async function getJson(url, { method = "GET", headers = {}, body, label = "API", timeout = 60000 } = {}) {
  const res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeout), redirect: "follow" });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text.slice(0, 300) }; }
  if (!res.ok || data.error) {
    const e = data.error;
    const msg = typeof e === "string" ? `${e}${data.error_description ? ` : ${data.error_description}` : ""}`
      : e?.message || data.detail || data.title || data.errors?.[0]?.message || data.raw || `HTTP ${res.status}`;
    const err = new Error(`${label} ${res.status} : ${msg}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// --- Jetons enregistrés dans le dépôt (chiffrés) -----------------------------------------
// Le jeton longue durée de YouTube est obtenu depuis le dashboard (bouton « Connecter ») : il ne peut pas
// être ajouté aux secrets GitHub par le workflow, il est donc enregistré dans data/stats/youtube.json,
// chiffré (AES-256-GCM) avec une clé dérivée du secret YOUTUBE_CLIENT_SECRET. Sans ce secret, il est illisible.
function keyFrom(secret) {
  return crypto.createHash("sha256").update(`carousel-stats:${secret}`).digest();
}
export function seal(text, secret) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64")}`;
}
export function unseal(blob, secret) {
  if (!blob || !blob.startsWith("v1:")) return null;
  const buf = Buffer.from(blob.slice(3), "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", keyFrom(secret), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}

// --- Analyse par Claude --------------------------------------------------------------------
const MODEL = () => process.env.CLAUDE_MODEL || "claude-opus-5-5";
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

const Insights = z.object({
  summary: z.string().describe("Bilan en 3 à 5 phrases : niveau actuel, tendance récente (période vs période précédente), ce qui ressort le plus"),
  what_works: z.array(z.string()).describe("Ce qui fait performer les contenus, chaque point appuyé sur des chiffres réels (cite les titres)"),
  what_to_avoid: z.array(z.string()).describe("Ce qui sous-performe, chiffres à l'appui"),
  formats: z.string().describe("Formats, durées et types de contenus qui marchent le mieux sur ce réseau (ou « pas assez de données »)"),
  best_times: z.string().describe("Meilleurs jours et heures de publication d'après les données (ou « pas assez de données »)"),
  next_actions: z.array(z.string()).describe("3 à 6 actions concrètes à faire cette semaine pour progresser (sujets, formats, titres, rythme…)"),
  confidence: z.enum(["faible", "moyenne", "bonne"]).describe("Fiabilité des conclusions selon le volume de données"),
});

const sumWin = (rows, k) => {
  const vals = rows.map((r) => r[k]).filter((v) => v != null);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0)) : null;
};

/** Chiffres globaux : 28 derniers jours vs les 28 précédents. */
export function periodTotals(acc, keys) {
  const days = Object.keys(acc.daily || {}).sort();
  const last = days.at(-1);
  if (!last) return null;
  const end = Date.parse(last + "T12:00:00Z");
  const inWin = (from, to) => days.filter((d) => d > daysAgo(from, end) && d <= daysAgo(to, end)).map((d) => acc.daily[d]);
  const cur = inWin(28, 0), prev = inWin(56, 28);
  const out = { jusqu_au: last };
  for (const k of keys) out[k] = { "28_derniers_jours": sumWin(cur, k), "28_jours_precedents": sumWin(prev, k) };
  return out;
}

export async function analyzeAccount({ network, brand, acc, log = console.log }) {
  if (!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)) { log("  Analyse IA ignorée : clé ANTHROPIC_API_KEY absente"); return null; }
  const items = (acc.items || []).filter((i) => i.publishedAt);
  if (items.length < 3) { log("  Analyse IA ignorée : moins de 3 contenus"); return null; }
  const paris = (iso) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  const rows = items.slice(0, 120).map(({ id, thumb, url, ...i }) => ({ ...i, publishedAt: paris(i.publishedAt) }));
  const metricKeys = [...new Set(Object.values(acc.daily || {}).flatMap((r) => Object.keys(r)))].filter((k) => k !== "followers");
  const totals = periodTotals(acc, metricKeys);
  const client = new Anthropic();
  const res = await client.beta.messages.parse({
    model: MODEL(),
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "high", format: betaZodOutputFormat(Insights) },
    system: `Tu es analyste de contenu ${NETWORK_NAMES[network]}. Tu étudies les statistiques réelles d'un compte de média français pour dire à son éditeur ce qui marche et quoi faire ensuite.
LE COMPTE : ${brand.name} — ${brand.description || ""}
AUDIENCE VISÉE : ${brand.audience || "?"}
Règles :
- Appuie chaque conclusion sur les chiffres fournis et compare à la médiane du compte. Cite les titres des contenus.
- Distingue ce qui fait de la PORTÉE (vues, portée, impressions) de ce qui fait RÉAGIR ou S'ABONNER.
- Les contenus récents (moins de 3 jours) n'ont pas fini leur carrière : ne les juge pas encore.
- Les champs « carousel_type » et « carousel_sujet » indiquent un carousel créé avec l'outil de l'éditeur : dis quels types et sujets marchent.
- Méfie-toi des conclusions sur 1 ou 2 contenus : dis-le.
- Écris en français, tutoiement, sans jargon, phrases courtes.`,
    messages: [{ role: "user", content: `PROFIL :\n${JSON.stringify(acc.profile)}\n\nCHIFFRES GLOBAUX :\n${JSON.stringify(totals, null, 1)}\n\nRÉPARTITIONS (90 derniers jours) :\n${JSON.stringify(acc.breakdowns || {})}\n\nCONTENUS (du plus récent au plus ancien, chiffres cumulés depuis la publication) :\n${JSON.stringify(rows, null, 1)}\n\nAnalyse ce compte.` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) { log(`  Analyse IA impossible (stop_reason=${res.stop_reason})`); return null; }
  log(`  Analyse IA terminée (${res.model})`);
  return { ...res.parsed_output, model: res.model };
}

