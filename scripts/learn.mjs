// Apprentissage par captures d'écran (envoyées depuis le dashboard, onglet « 🎓 Apprentissage »).
// Usage :
//   node scripts/learn.mjs --mode ajouter --id <id> --data <base64 jpeg> [--kind aime|evite] [--brand investisseur|21m2|all] [--note "..."]
//   node scripts/learn.mjs --mode ajouter --id <id> --path data/inspirations/<id>.jpg ...   (image déjà déposée par le dashboard)
//   node scripts/learn.mjs --mode ajouter --file capture.png ...                             (en local)
//   node scripts/learn.mjs --mode supprimer --id <id>
//   node scripts/learn.mjs --mode analyser                                                  (refait le guide de style)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";
import { ROOT, writeSideFile } from "./lib/store.mjs";
import { SHOTS_DIR, GUIDE_FILE, analyzeShot, listShots, buildGuide, shotIndex } from "./lib/learn.mjs";
import { notify, dashboardUrl } from "./lib/notify.mjs";

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: process.env.INPUT_MODE || "ajouter" },
    id: { type: "string", default: process.env.INPUT_ID || "" },
    data: { type: "string", default: process.env.INPUT_DATA || "" },
    path: { type: "string", default: process.env.INPUT_PATH || "" },
    file: { type: "string", default: "" },
    kind: { type: "string", default: process.env.INPUT_KIND || "aime" },
    brand: { type: "string", default: process.env.INPUT_BRAND || "all" },
    note: { type: "string", default: process.env.INPUT_NOTE || "" },
  },
});

const id = (args.id || crypto.randomBytes(5).toString("hex")).replace(/[^a-z0-9]/gi, "").slice(0, 20);
const dir = path.join(ROOT, SHOTS_DIR);
fs.mkdirSync(dir, { recursive: true });
const metaFile = path.join(dir, `${id}.json`);
let added = null;

if (args.mode === "ajouter") {
  let image = args.path.trim();
  if (image && (!image.startsWith(`${SHOTS_DIR}/`) || image.includes(".."))) throw new Error(`Chemin d'image refusé : ${image}`);
  if (!image) {
    const buf = args.file ? fs.readFileSync(args.file) : Buffer.from(args.data.replace(/^data:[^,]+,/, ""), "base64");
    if (buf.length < 1000) throw new Error("Capture vide ou illisible.");
    image = `${SHOTS_DIR}/${id}.jpg`;
    fs.writeFileSync(path.join(ROOT, image), buf);
  }
  if (!fs.existsSync(path.join(ROOT, image))) throw new Error(`Capture introuvable : ${image}`);
  const meta = { id, addedAt: new Date().toISOString(), kind: args.kind === "evite" ? "evite" : "aime", brand: ["investisseur", "21m2"].includes(args.brand) ? args.brand : "all", note: args.note.trim().slice(0, 2000), image };
  try {
    meta.analysis = await analyzeShot({ imagePath: image, kind: meta.kind, brand: meta.brand, note: meta.note });
    console.log(`✓ ${meta.analysis.what}\n  ${meta.analysis.summary}`);
  } catch (e) {
    meta.error = e.message;
    console.error(`✗ Analyse impossible : ${e.message}`);
  }
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2) + "\n");
  added = meta;
} else if (args.mode === "supprimer") {
  for (const f of fs.readdirSync(dir).filter((f) => f.startsWith(`${id}.`))) fs.rmSync(path.join(dir, f));
  console.log(`🗑 Capture ${id} supprimée.`);
} else if (args.mode !== "analyser") {
  throw new Error(`Mode inconnu : ${args.mode}`);
}

// Guide de style refait à partir de toutes les captures (une capture en échec n'empêche pas la synthèse).
const shots = listShots();
const previous = JSON.parse(fs.existsSync(path.join(ROOT, GUIDE_FILE)) ? fs.readFileSync(path.join(ROOT, GUIDE_FILE), "utf8") : "null");
let guide = previous?.guide || null;
try {
  guide = shots.some((s) => s.analysis) ? await buildGuide(shots) : null;
} catch (e) {
  console.error(`✗ Guide de style non mis à jour : ${e.message}`);
}
writeSideFile(GUIDE_FILE, { updatedAt: new Date().toISOString(), count: shots.length, guide, items: shotIndex(shots) });
console.log(`Guide de style : ${shots.length} capture(s)${guide ? `, ${guide.accroches?.length || 0} consignes d'accroche` : ""}.`);

if (added) {
  const dash = dashboardUrl();
  await notify({
    title: added.analysis ? "🎓 Capture analysée" : "⚠️ Capture non analysée",
    message: added.analysis ? added.analysis.summary.slice(0, 280) : added.error,
    click: dash ? `${dash}/?onglet=apprentissage` : undefined,
    tags: [added.analysis ? "mortar_board" : "warning"],
  }).catch(() => {});
  if (!added.analysis) process.exitCode = 1;
}
