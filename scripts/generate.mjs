// Génère les carousels demandés par l'éditeur (il donne le lien de l'actu ou le sujet).
// Usage :
//   node scripts/generate.mjs --url https://... [--instructions "angle..."] [--pages 7] [--brand investisseur]
//   node scripts/generate.mjs --topic "Le sujet du carousel" [--pages 5] [--category Bourse]
//   node scripts/generate.mjs --id <id>[,<id>...] [--pages 7] [--instructions "..."]   (« Refaire » un carousel existant)
//   node scripts/generate.mjs --id <id> --action supprimer
//   node scripts/generate.mjs --demo                                      (exemple hors-ligne)
// --pages : nombre total d'images (couverture et dernière page comprises), 1 = image unique, « auto » = Claude choisit.
// --category : étiquette en haut à gauche de la couverture, « auto » = Claude choisit.
// --id avec --url ou --topic : identifiant choisi par le dashboard pour suivre la demande.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadNews, saveNews as saveDb, readJson, makeId, slugify, recordUpdates, ROOT } from "./lib/store.mjs";
import { fetchArticleText, fetchText, stripHtml } from "./lib/rss.mjs";
import { writeCarousel, parsePages, ClaudeUnavailable } from "./lib/writer.mjs";
import { renderCarousel } from "./lib/render.mjs";
import { illustrate } from "./lib/images.mjs";
import { notify, dashboardUrl } from "./lib/notify.mjs";

const { values: args } = parseArgs({
  options: {
    id: { type: "string", default: process.env.INPUT_ID || "" },
    action: { type: "string", default: process.env.INPUT_ACTION || "valider" },
    brand: { type: "string", default: process.env.INPUT_BRAND || "" },
    instructions: { type: "string", default: process.env.INPUT_INSTRUCTIONS || "" },
    url: { type: "string", default: process.env.INPUT_URL || "" },
    topic: { type: "string", default: process.env.INPUT_TOPIC || "" },
    pages: { type: "string", default: process.env.INPUT_PAGES || "" }, // nombre d'images, ou « auto »
    category: { type: "string", default: process.env.INPUT_CATEGORY || "" }, // étiquette, ou « auto »
    demo: { type: "boolean", default: false },
  },
});

const brands = readJson("config/brands.json");
const db = loadNews();
const touched = new Set();
function saveNews(d) {
  saveDb(d);
  recordUpdates({ upsert: [...touched].map((id) => d.items.find((i) => i.id === id)).filter(Boolean) });
}

if (args.demo) {
  const item = {
    id: "demo",
    title: "La BCE baisse ses taux de 0,25 point, une première depuis un an",
    summary: "La Banque centrale européenne a abaissé jeudi son taux de dépôt de 0,25 point à 2,25 %. L'inflation en zone euro est revenue à 2,1 % en octobre. Les marchés anticipent une nouvelle baisse en début d'année prochaine. Les taux des crédits immobiliers pourraient en profiter.",
    link: "https://example.com/demo",
    source: "Exemple",
    publishedAt: new Date().toISOString(),
    brand: args.brand || "investisseur",
  };
  await processItem(item, { save: false, demo: true });
  process.exit(0);
}

/** Nouvelle demande de l'éditeur (lien ou sujet). Si le dashboard a fourni un identifiant déjà connu, on reprend la demande. */
function newItem(id, fields) {
  const existing = id && db.items.find((i) => i.id === id);
  if (existing) return Object.assign(existing, { status: "validated", brand: args.brand || existing.brand });
  const now = new Date().toISOString();
  const item = { id, publishedAt: now, brand: args.brand || "investisseur", status: "validated", manual: true, ...fields };
  db.items.push(item);
  return item;
}

async function itemFromUrl(url) {
  let title = url;
  let summary = "";
  try {
    const html = await fetchText(url);
    title = stripHtml(html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || url);
    summary = stripHtml(html.match(/<meta[^>]+(?:name|property)="(?:og:)?description"[^>]+content="([^"]+)"/i)?.[1] || "");
  } catch (e) {
    console.warn(`Impossible de lire ${url}: ${e.message}`);
  }
  let source = "";
  try { source = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  return newItem(args.id.trim() || makeId(title + url), {
    title, summary, link: url, source,
    ...(/visualcapitalist\.com|voronoiapp\.com/i.test(url) ? { kind: "data" } : {}),
  });
}

function itemFromTopic(topic) {
  const t = topic.trim().replace(/\s+/g, " ");
  return newItem(args.id.trim() || makeId(t + Date.now()), { title: t.length > 140 ? t.slice(0, 137) + "…" : t, topic: topic.trim(), summary: "", link: "", source: "Sujet libre" });
}

/** Couvertures des derniers carousels de la marque (publiés d'abord), pour le profil affiché sur la dernière page. */
function recentCovers(brandKey, exceptId) {
  const isPub = (i) => Object.values(i.published || {}).some((v) => v && (v.id || v.url));
  return db.items
    // Jamais une couverture sans photo ; d'abord les carousels publiés (déjà validés), puis ceux avec photo.
    .filter((i) => i.brand === brandKey && i.id !== exceptId && i.status === "done" && i.carousel?.dir && i.carousel.coverPhoto !== false)
    .sort((a, b) => Number(isPub(b)) - Number(isPub(a)) || Number(!!b.carousel.coverPhoto) - Number(!!a.carousel.coverPhoto) || (b.generatedAt || "").localeCompare(a.generatedAt || ""))
    .map((i) => path.join(ROOT, i.carousel.dir, "slide-01.jpg"))
    .filter((f) => fs.existsSync(f))
    .slice(0, 3)
    .map((f) => `data:image/jpeg;base64,${fs.readFileSync(f).toString("base64")}`);
}

async function processItem(item, { save = true, demo = false } = {}) {
  const brandKey = args.brand || item.brand;
  const brand = brands[brandKey];
  if (!brand) throw new Error(`Marque inconnue : ${brandKey}`);
  item.brand = brandKey;
  // Titres enregistrés avant le décodage des entités HTML (« march&eacute; ») : corrigés au passage.
  if (/&[a-z#0-9]+;/i.test(item.title || "")) item.title = stripHtml(item.title);
  if (/&[a-z#0-9]+;/i.test(item.summary || "")) item.summary = stripHtml(item.summary);
  item.status = "generating";
  touched.add(item.id);
  if (save) saveNews(db);

  console.log(`→ ${brand.name} : ${item.title}${item.pages ? ` (${item.pages} page${item.pages > 1 ? "s" : ""})` : ""}`);
  const hasKey = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
  const articleText = demo || !item.link || item.link.includes("news.google.com") ? "" : await fetchArticleText(item.link);
  const carousel = demo && !hasKey
    ? { ...readJson("templates/demo.json"), slides: readJson("templates/demo.json").slides.map((s) => (s.kind === "cta" ? { ...s, title: brand.cta, body: brand.handle } : s)) }
    : await writeCarousel({ item, brand, articleText, instructions: args.instructions || item.instructions, pages: item.pages, category: item.category });
  // Sujet libre : le titre affiché dans le dashboard devient l'accroche de la couverture.
  if (!demo && item.topic && !item.link) item.title = String(carousel.slides[0]?.title || item.title).replace(/\*\*/g, "");

  const day = (item.publishedAt || new Date().toISOString()).slice(0, 10);
  const rel = path.posix.join("carousels", day, `${brandKey}-${slugify(item.title, 40)}-${item.id}`);
  const outDir = path.join(ROOT, rel);
  fs.rmSync(outDir, { recursive: true, force: true }); // « Refaire » : on repart d'un dossier propre
  const images = ["photo", "story"].includes(brand.template) && !demo ? await illustrate({ slides: carousel.slides, item, coverQueries: carousel.cover_image_queries || [] }) : [];
  if (["photo", "story"].includes(brand.template) && !demo && !images[0]) throw new Error("Aucune photo de couverture correcte trouvée. Relance avec une consigne (ex : « photo de la Bourse de Paris »).");
  carousel.ctaThumbs = recentCovers(brandKey, item.id);
  const files = await renderCarousel({ carousel, brand, outDir, sourceLabel: item.source, images });
  // Description du post : le texte seul (ni hashtags ni sources, à la demande de l'éditeur).
  const caption = String(carousel.caption || "").replace(/\n*(?:#[\p{L}\p{N}_]+\s*)+$/u, "").trim();
  fs.writeFileSync(path.join(outDir, "caption.txt"), caption + "\n");
  fs.writeFileSync(path.join(outDir, "carousel.json"), JSON.stringify({ item, carousel }, null, 2) + "\n");

  // « Refaire » d'un sujet libre : l'accroche (donc le nom du dossier) a pu changer, on retire l'ancienne version.
  if (item.carousel?.dir && item.carousel.dir !== rel) fs.rmSync(path.join(ROOT, item.carousel.dir), { recursive: true, force: true });
  item.status = "done";
  item.generatedAt = new Date().toISOString();
  item.carousel = { dir: rel, files, generator: carousel.generator, format: carousel.format, slides: carousel.slides.length, category: carousel.category, hooks: carousel.hook_alternatives || [], coverPhoto: !!images[0] };
  item.error = null;
  if (save) saveNews(db);
  console.log(`  ✓ ${files.length} fichiers dans ${rel}`);

  const dash = dashboardUrl();
  await notify({
    title: `🎠 Carousel prêt — ${brand.short || brand.name}`,
    message: item.title,
    click: dash ? `${dash}/?item=${item.id}` : undefined,
    tags: ["white_check_mark"],
  });
}

let targets = [];
if (args.url) targets = [await itemFromUrl(args.url.trim())];
else if (args.topic.trim()) targets = [itemFromTopic(args.topic)];
else if (args.id) {
  const ids = args.id.split(",").map((s) => s.trim()).filter(Boolean);
  targets = db.items.filter((i) => ids.includes(i.id));
  const missing = ids.filter((id) => !targets.find((t) => t.id === id));
  if (missing.length) console.warn(`Actus introuvables : ${missing.join(", ")}`);
} else targets = db.items.filter((i) => i.status === "validated");

// « Supprimer » : on efface les images et le carousel disparaît du dashboard.
if (args.action === "supprimer") {
  for (const i of targets) {
    if (i.published && Object.keys(i.published).length) { console.log(`  ${i.title} : déjà publié, conservé`); continue; }
    if (i.carousel?.dir) fs.rmSync(path.join(ROOT, i.carousel.dir), { recursive: true, force: true });
    Object.assign(i, { status: "rejected", deletedAt: new Date().toISOString(), carousel: null, generatedAt: null, schedules: [], scheduled: null, error: null, publishError: null, instructions: null });
    touched.add(i.id);
    console.log(`  🗑 ${i.title}`);
  }
  saveNews(db);
  process.exit(0);
}

if (args.instructions) targets.forEach((i) => (i.instructions = args.instructions));
// Nombre de pages et étiquette : « auto » (ou 0) rend la main à Claude ; vide = on garde le choix précédent.
if (args.pages) targets.forEach((i) => (i.pages = parsePages(args.pages) || null));
if (args.category) targets.forEach((i) => (i.category = args.category.trim().toLowerCase() === "auto" ? null : args.category.trim()));
let failed = 0;
for (const item of targets) {
  try {
    await processItem(item);
  } catch (err) {
    failed++;
    item.status = "error";
    item.error = err.message;
    saveNews(db);
    console.error(`  ✗ ${item.title}: ${err.stack || err.message}`);
    // Jamais de carousel au rabais : on prévient plutôt l'éditeur.
    const dash = dashboardUrl();
    await notify({
      title: err instanceof ClaudeUnavailable ? "⚠️ Claude indisponible : carousel non généré" : "❌ Carousel non généré",
      message: `${item.title}\n→ ${err.message}`,
      click: dash ? `${dash}/?item=${item.id}` : undefined,
      tags: ["warning"],
      priority: 4,
    }).catch(() => {});
    if (err instanceof ClaudeUnavailable) {
      for (const rest of targets.slice(targets.indexOf(item) + 1)) { Object.assign(rest, { status: "error", error: err.message }); touched.add(rest.id); }
      saveNews(db);
      break;
    }
  }
}
if (!targets.length) console.log("Rien à générer.");
process.exit(failed ? 1 : 0);
