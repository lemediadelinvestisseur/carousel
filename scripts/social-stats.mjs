// Statistiques des réseaux : YouTube, Instagram, Page Facebook et X, pour chaque marque.
// Relevé chaque matin (workflow « Statistiques réseaux ») ou à la demande depuis le dashboard (onglet 📊 Réseaux).
// Usage :
//   node scripts/social-stats.mjs [--reseau tous|youtube|instagram|facebook|x] [--marque investisseur]   (relevé)
//   node scripts/social-stats.mjs --mode analyser [--reseau …]                  (relevé + analyse par Claude)
//   node scripts/social-stats.mjs --mode connecter --reseau youtube --marque <m> --code <code> --redirect <url>
//   node scripts/social-stats.mjs --mode connecter --reseau x --marque <m> --compte @moncompte
// Résultats : data/stats/<réseau>.json
import { parseArgs } from "node:util";
import { readJson, loadNews } from "./lib/store.mjs";
import { NETWORKS, NETWORK_NAMES, loadNet, saveNet, analyzeAccount } from "./lib/stats-common.mjs";
import { clientCreds, refreshTokenFor, exchangeCode, sealToken, accessToken, fetchYouTube, SCOPES } from "./lib/youtube.mjs";
import { fetchInstagram, fetchFacebook } from "./lib/meta-stats.mjs";
import { fetchX, cleanUsername } from "./lib/x.mjs";
import { whoAmI } from "./lib/meta.mjs";
import { notify, dashboardUrl } from "./lib/notify.mjs";

const scheduledMonday = process.env.GITHUB_EVENT_NAME === "schedule" && new Date().getUTCDay() === 1;
const { values: args } = parseArgs({
  options: {
    reseau: { type: "string", default: process.env.INPUT_RESEAU || "tous" },
    marque: { type: "string", default: process.env.INPUT_MARQUE || "" },
    mode: { type: "string", default: process.env.INPUT_MODE || (scheduledMonday ? "analyser" : "releve") },
    code: { type: "string", default: process.env.INPUT_CODE || "" },
    redirect: { type: "string", default: process.env.INPUT_REDIRECT || "" },
    compte: { type: "string", default: process.env.INPUT_COMPTE || "" },
  },
});

const brands = readJson("config/brands.json");
if (args.marque && !brands[args.marque]) throw new Error(`Marque inconnue : ${args.marque} (${Object.keys(brands).join(", ")})`);
if (!["releve", "analyser", "connecter"].includes(args.mode)) throw new Error(`Mode inconnu : ${args.mode}`);
const nets = args.reseau === "tous" ? NETWORKS : args.reseau.split(",").map((s) => s.trim());
for (const n of nets) if (!NETWORKS.includes(n)) throw new Error(`Réseau inconnu : ${n} (${NETWORKS.join(", ")})`);
const brandKeys = args.marque ? [args.marque] : Object.keys(brands);
const connecting = args.mode === "connecter";
if (connecting && !args.marque) throw new Error("Pour connecter un compte, indique la marque (--marque)");

const news = loadNews();
const metaEnv = (b) => `META_PAGE_TOKEN_${b.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
const metaMe = {};
async function meta(b) {
  const token = process.env[metaEnv(b)];
  if (!token) return { pending: `Secret ${metaEnv(b)} manquant : c'est le même jeton que pour publier (voir README)` };
  metaMe[b] ||= await whoAmI(token);
  return { token, me: metaMe[b] };
}

class Pending extends Error {}

const HANDLERS = {
  async youtube(b, acc, data) {
    const creds = clientCreds();
    data.oauth = creds ? { clientId: creds.id, scopes: SCOPES } : null;
    if (!creds) throw new Pending("Ajoute les secrets YOUTUBE_CLIENT_ID et YOUTUBE_CLIENT_SECRET (voir README), puis touche « Vérifier »");
    if (connecting && args.code) {
      if (!args.redirect) throw new Error("Adresse de retour manquante (--redirect)");
      const t = await exchangeCode({ code: args.code, redirectUri: args.redirect, creds });
      if (!/yt-analytics/.test(t.scope)) throw new Error("L'accès aux statistiques YouTube n'a pas été accordé : reconnecte la chaîne en cochant toutes les cases");
      acc.auth = { refresh: sealToken(t.refresh, creds), connectedAt: new Date().toISOString() };
      console.log("  YouTube : chaîne connectée, jeton enregistré (chiffré)");
    }
    const refresh = refreshTokenFor(b, acc, creds);
    if (!refresh) throw new Pending(acc.auth?.refresh ? "Jeton de la chaîne illisible (secret YOUTUBE_CLIENT_SECRET changé ?) : touche « 🔌 Reconnecter »" : "Chaîne pas encore connectée : touche « 🔌 Connecter la chaîne »");
    await fetchYouTube({ token: await accessToken(refresh, creds), acc });
  },
  async instagram(b, acc) {
    const m = await meta(b);
    if (m.pending) throw new Pending(m.pending);
    if (!m.me.igId) throw new Pending("Aucun compte Instagram professionnel n'est relié à la Page Facebook de cette marque");
    await fetchInstagram({ token: m.token, igId: m.me.igId, acc, news });
  },
  async facebook(b, acc) {
    const m = await meta(b);
    if (m.pending) throw new Pending(m.pending);
    await fetchFacebook({ token: m.token, pageId: m.me.pageId, acc, news });
  },
  async x(b, acc) {
    if (connecting && args.compte) acc.username = cleanUsername(args.compte);
    if (!process.env.X_BEARER_TOKEN) throw new Pending("Ajoute le secret X_BEARER_TOKEN (voir README)");
    if (!acc.username) throw new Pending("Indique ton compte X : touche « 🔌 Connecter »");
    await fetchX({ bearer: process.env.X_BEARER_TOKEN, username: acc.username, acc });
  },
};

const report = [];
for (const net of nets) {
  const data = loadNet(net);
  for (const b of brandKeys) {
    const acc = (data.accounts[b] ||= {});
    const wasOk = acc.ok === true;
    acc.checkedAt = new Date().toISOString();
    console.log(`→ ${NETWORK_NAMES[net]} · ${brands[b].name}`);
    try {
      await HANDLERS[net](b, acc, data);
      Object.assign(acc, { ok: true, pending: false, error: null, updatedAt: new Date().toISOString() });
      report.push({ net, b, ok: true, name: acc.profile?.name });
    } catch (e) {
      const pending = e instanceof Pending;
      Object.assign(acc, { ok: false, pending, error: e.message });
      console.log(`  ${pending ? "⏳" : "✗"} ${e.message}`);
      report.push({ net, b, ok: false, pending, error: e.message, wasOk });
    }
    if (args.mode === "analyser" && acc.ok) {
      try {
        const a = await analyzeAccount({ network: net, brand: brands[b], acc });
        if (a) Object.assign(acc, { analysis: a, analysisAt: new Date().toISOString() });
      } catch (e) { console.log(`  Analyse IA en échec : ${e.message}`); }
    }
  }
  saveNet(net, data);
}

// Notifications : connexion d'un compte, analyse de la semaine, ou compte qui vient de tomber en panne.
const link = (net) => (dashboardUrl() ? `${dashboardUrl()}/?projet=reseaux&reseau=${net}` : undefined);
if (connecting) {
  const r = report[0];
  if (r) await notify(r.ok
    ? { title: `✅ ${NETWORK_NAMES[r.net]} connecté — ${brands[r.b].name}`, message: `${r.name || ""} : statistiques disponibles dans le dashboard`, click: link(r.net), tags: ["white_check_mark"] }
    : { title: `⚠️ ${NETWORK_NAMES[r.net]} — connexion impossible`, message: r.error, click: link(r.net), tags: ["warning"], priority: 4 });
} else {
  for (const r of report.filter((x) => !x.ok && !x.pending && x.wasOk)) {
    await notify({ title: `⚠️ Stats ${NETWORK_NAMES[r.net]} en panne — ${brands[r.b].name}`, message: r.error, click: link(r.net), tags: ["warning"], priority: 4 });
  }
  if (args.mode === "analyser") {
    const analysed = report.filter((r) => r.ok);
    if (analysed.length) await notify({ title: "🧠 Réseaux — nouvelle analyse de tes stats", message: analysed.map((r) => `${NETWORK_NAMES[r.net]} ${brands[r.b].short || r.b}`).join(" · "), click: link(analysed[0].net), tags: ["bar_chart"] });
  }
}

const failed = report.filter((r) => !r.ok && !r.pending);
console.log(`\n${report.filter((r) => r.ok).length} compte(s) à jour, ${report.filter((r) => r.pending).length} à configurer, ${failed.length} en erreur.`);
process.exit(failed.length ? 1 : 0);
