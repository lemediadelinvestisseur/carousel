// Apprentissage par captures d'écran : l'éditeur envoie depuis le dashboard des captures de posts qu'il aime
// (ou qu'il veut éviter). Claude analyse chaque capture, puis réunit toutes les leçons en un « guide de style »
// (data/style-guide.json) donné au rédacteur des carousels et au choix des photos.
//
// Fichiers :
//   data/inspirations/<id>.jpg   la capture
//   data/inspirations/<id>.json  { id, addedAt, kind: "aime" | "evite", brand, note, image, analysis }
//   data/style-guide.json        { updatedAt, count, guide, items: [index des captures] }
// Chaque capture a ses propres fichiers : deux envois en même temps ne s'écrasent pas.
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { ROOT, readJsonIfExists } from "./store.mjs";

export const SHOTS_DIR = "data/inspirations";
export const GUIDE_FILE = "data/style-guide.json";
const MODEL = () => process.env.CLAUDE_MODEL || "claude-opus-5-5";
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
const BRANDS = { investisseur: "Le média de l'investisseur (LMI) : bourse, économie, épargne, French Tech", "21m2": "21m2 : immobilier", all: "les deux comptes" };

const Lessons = z.object({
  accroches: z.array(z.string()).describe("Comment sont écrites les accroches (longueur, construction, chiffres, ton, ponctuation)"),
  structure: z.array(z.string()).describe("Organisation du post ou du carousel (nombre de pages, enchaînement, une idée par page…)"),
  photos: z.array(z.string()).describe("Choix et cadrage des photos (sujet, distance, couleurs, lumière)"),
  ton: z.array(z.string()).describe("Ton et style d'écriture"),
  design: z.array(z.string()).describe("Mise en page : police, couleurs, placement du texte, étiquettes, logo"),
});

const Analysis = z.object({
  what: z.string().describe("Ce que montre la capture, en une phrase (ex : « Couverture d'un carousel de FDMTL sur la SaintéLyon », « Grille de profil Instagram d'Upside »)"),
  summary: z.string().describe("2 ou 3 phrases : ce qui fonctionne (ou ce qui ne va pas, si c'est un exemple à éviter) et pourquoi"),
  hooks: z.array(z.string()).describe("Les accroches lisibles sur la capture, recopiées mot pour mot (vide s'il n'y en a pas)"),
  lessons: Lessons.describe("0 à 4 leçons concrètes par rubrique, formulées comme des consignes réutilisables (« Accroche de 8 à 12 mots qui se termine par un point »). Rubrique vide si la capture ne dit rien dessus"),
});

const Guide = z.object({
  resume: z.string().describe("En 2 ou 3 phrases, ce que l'éditeur aime et ce qu'il veut éviter"),
  accroches: z.array(z.string()).describe("Consignes pour écrire les accroches (3 à 8)"),
  structure: z.array(z.string()).describe("Consignes de structure des carousels (0 à 6)"),
  ton: z.array(z.string()).describe("Consignes de ton (0 à 6)"),
  photos: z.array(z.string()).describe("Consignes pour choisir les photos (0 à 6)"),
  a_eviter: z.array(z.string()).describe("Ce qu'il ne faut pas faire (0 à 8), tiré surtout des exemples à éviter"),
  exemples_accroches: z.array(z.string()).describe("5 à 10 accroches modèles lues sur les captures aimées, mot pour mot"),
  design: z.array(z.string()).describe("Remarques de mise en page (police, couleurs, placement). Elles ne s'appliquent pas toutes seules : elles servent à faire évoluer le template"),
});

const client = () => new Anthropic();
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

/** Type d'image d'après ses premiers octets. */
function mediaType(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[8] === 0x57) return "image/webp";
  if (buf[0] === 0x47 && buf[1] === 0x49) return "image/gif";
  return "image/jpeg";
}

/** Analyse d'une capture par Claude (vision). */
export async function analyzeShot({ imagePath, kind, brand, note }) {
  if (!hasKey()) throw new Error("Pas de clé ANTHROPIC_API_KEY : impossible d'analyser la capture.");
  const buf = fs.readFileSync(path.join(ROOT, imagePath));
  const res = await client().beta.messages.parse({
    model: MODEL(),
    max_tokens: 6000,
    ...FALLBACK,
    output_config: { effort: "medium", format: betaZodOutputFormat(Analysis) },
    system: `Tu es directeur artistique et rédacteur en chef de comptes Instagram de médias éco français. L'éditeur te montre des captures d'écran de posts (souvent de médias concurrents) pour que tu apprennes ce qu'il aime. Tes leçons serviront à rédiger et illustrer ses prochains carousels : elles doivent être concrètes, précises et réutilisables pour n'importe quel sujet, jamais liées au sujet précis de la capture.`,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: mediaType(buf), data: buf.toString("base64") } },
        { type: "text", text: `Compte concerné : ${BRANDS[brand] || BRANDS.all}.
L'éditeur présente cette capture comme ${kind === "evite" ? "un exemple À ÉVITER" : "un exemple À SUIVRE (il aime)"}.
${note ? `Son commentaire : « ${note} »\n` : ""}Analyse la capture : accroches (recopie-les mot pour mot), structure, ton, choix des photos et mise en page. Tiens compte en priorité de son commentaire.` },
      ],
    }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error(`Analyse impossible (stop_reason=${res.stop_reason})`);
  return { ...res.parsed_output, model: res.model };
}

/** Toutes les captures analysées, de la plus récente à la plus ancienne. */
export function listShots() {
  const dir = path.join(ROOT, SHOTS_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json"))
    .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""));
}

/** Réunit les leçons de toutes les captures en un guide de style. */
export async function buildGuide(shots) {
  const analyzed = shots.filter((s) => s.analysis);
  if (!analyzed.length) return null;
  const rows = analyzed.slice(0, 60).map((s) => ({
    exemple: s.kind === "evite" ? "À ÉVITER" : "À SUIVRE",
    compte: s.brand || "all",
    commentaire_editeur: s.note || undefined,
    capture: s.analysis.what,
    analyse: s.analysis.summary,
    accroches_lues: s.analysis.hooks,
    lecons: s.analysis.lessons,
    date: s.addedAt?.slice(0, 10),
  }));
  const res = await client().beta.messages.parse({
    model: MODEL(),
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "medium", format: betaZodOutputFormat(Guide) },
    system: `Tu réunis les leçons tirées des captures d'écran envoyées par l'éditeur en un guide de style court, que l'on donnera tel quel au rédacteur IA de ses carousels Instagram (comptes : ${BRANDS.investisseur} ; ${BRANDS["21m2"]}).
Règles :
- Garde ce qui revient souvent ou ce que l'éditeur a dit lui-même (ses commentaires priment). Fusionne les doublons, tranche les contradictions en faveur des captures les plus récentes.
- Formule des consignes claires et actionnables, en français, valables pour n'importe quel sujet. Pas de généralités creuses.
- Si une consigne ne vaut que pour un compte, commence-la par « (LMI) » ou « (21m2) ».
- Les exemples d'accroches sont recopiés mot pour mot des captures aimées : ils montrent le style, pas des faits à réutiliser.`,
    messages: [{ role: "user", content: `CAPTURES ANALYSÉES (de la plus récente à la plus ancienne) :\n${JSON.stringify(rows, null, 1)}\n\nÉcris le guide de style.` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error(`Synthèse impossible (stop_reason=${res.stop_reason})`);
  return { ...res.parsed_output, model: res.model };
}

/** Index des captures pour le dashboard. */
export function shotIndex(shots) {
  return shots.map((s) => ({ id: s.id, addedAt: s.addedAt, kind: s.kind, brand: s.brand, note: s.note || "", image: s.image, what: s.analysis?.what || "", summary: s.analysis?.summary || "", error: s.error || null }));
}

// --- Utilisation par le rédacteur et le choix des photos ---------------------------
const list = (title, arr) => (arr?.length ? `${title} :\n${arr.map((r) => `- ${r}`).join("\n")}\n` : "");

/** Consignes tirées des captures, pour le prompt du rédacteur (vide s'il n'y en a pas). */
export function guidePrompt() {
  const g = readJsonIfExists(GUIDE_FILE, null)?.guide;
  if (!g) return "";
  return `CE QUE L'ÉDITEUR AIME — appris des captures d'écran qu'il m'a montrées. Ces consignes priment sur les exemples généraux ci-dessus, jamais sur la limite juridique ni sur l'exactitude des faits :
${g.resume ? `${g.resume}\n` : ""}${list("Accroches", g.accroches)}${list("Structure", g.structure)}${list("Ton", g.ton)}${list("Photos", g.photos)}${list("À éviter", g.a_eviter)}${g.exemples_accroches?.length ? `Accroches modèles (pour le style seulement, jamais pour les faits) :\n${g.exemples_accroches.map((h) => `« ${h} »`).join("\n")}\n` : ""}`;
}

/** Goûts de l'éditeur pour les photos (pour le choix des images). */
export function photoTaste() {
  const g = readJsonIfExists(GUIDE_FILE, null)?.guide;
  return g?.photos?.length ? `Goûts de l'éditeur pour les photos (appris de ses captures) : ${g.photos.join(" ; ")}` : "";
}
