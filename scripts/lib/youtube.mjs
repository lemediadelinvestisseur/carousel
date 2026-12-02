// Statistiques YouTube : API YouTube Data v3 (chaîne, vidéos) + API YouTube Analytics v2 (vues par jour,
// durée de visionnage, abonnés, sources de trafic, âge, pays…). Lecture seule.
//
// Accès : un « client OAuth » Google (secrets YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET), puis la chaîne est
// connectée depuis le dashboard (bouton « Connecter ») : le jeton longue durée est enregistré chiffré dans
// data/stats/youtube.json. Le secret YOUTUBE_REFRESH_TOKEN_<MARQUE>, s'il existe, est prioritaire.
import { getJson, mergeDaily, mergeItems, daysAgo, num, seal, unseal } from "./stats-common.mjs";

export const SCOPES = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/yt-analytics.readonly"];
const DATA = () => process.env.YOUTUBE_API_URL || "https://www.googleapis.com/youtube/v3"; // *_URL : tests uniquement
const ANALYTICS = () => process.env.YT_ANALYTICS_URL || "https://youtubeanalytics.googleapis.com/v2";
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
const SHORTS_URL = () => process.env.YT_SHORTS_URL || "https://www.youtube.com/shorts";

export function clientCreds() {
  const id = process.env.YOUTUBE_CLIENT_ID, secret = process.env.YOUTUBE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

const envName = (brand) => `YOUTUBE_REFRESH_TOKEN_${brand.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;

/** Jeton longue durée de la chaîne d'une marque : celui enregistré (chiffré) par « Connecter », sinon le secret GitHub. */
export function refreshTokenFor(brand, acc, creds) {
  if (acc?.auth?.refresh && creds) {
    try { return unseal(acc.auth.refresh, creds.secret); } catch { /* secret changé : jeton illisible */ }
  }
  return process.env[envName(brand)] || null;
}

/** Échange le code reçu par le dashboard après « Connecter » contre un jeton longue durée. */
export async function exchangeCode({ code, redirectUri, creds }) {
  const body = new URLSearchParams({ code, client_id: creds.id, client_secret: creds.secret, redirect_uri: redirectUri, grant_type: "authorization_code" });
  const t = await getJson(TOKEN_URL(), { method: "POST", body, label: "Google", headers: { "content-type": "application/x-www-form-urlencoded" } });
  if (!t.refresh_token) throw new Error("Google n'a pas renvoyé de jeton longue durée : retire l'accès de l'app sur myaccount.google.com/permissions puis reconnecte la chaîne");
  return { refresh: t.refresh_token, access: t.access_token, scope: t.scope || "" };
}

export const sealToken = (refresh, creds) => seal(refresh, creds.secret);

export async function accessToken(refresh, creds) {
  const body = new URLSearchParams({ refresh_token: refresh, client_id: creds.id, client_secret: creds.secret, grant_type: "refresh_token" });
  try {
    const t = await getJson(TOKEN_URL(), { method: "POST", body, label: "Google", headers: { "content-type": "application/x-www-form-urlencoded" } });
    return t.access_token;
  } catch (e) {
    if (/invalid_grant/.test(e.message)) throw new Error("Accès à la chaîne expiré ou retiré : reconnecte-la depuis le dashboard (si ça revient chaque semaine, passe l'app Google en « Production »)");
    throw e;
  }
}

const qs = (p) => new URLSearchParams(Object.entries(p).filter(([, v]) => v != null && v !== "")).toString();
const data = (path, params, token) => getJson(`${DATA()}/${path}?${qs(params)}`, { headers: { authorization: `Bearer ${token}` }, label: "YouTube" });

/** Rapport YouTube Analytics → lignes { colonne: valeur }. */
async function report(params, token) {
  const r = await getJson(`${ANALYTICS()}/reports?${qs({ ids: "channel==MINE", ...params })}`, { headers: { authorization: `Bearer ${token}` }, label: "YouTube Analytics" });
  const cols = (r.columnHeaders || []).map((c) => c.name);
  return (r.rows || []).map((row) => Object.fromEntries(row.map((v, i) => [cols[i], v])));
}

/** Premier jeu de métriques accepté (les métriques disponibles varient selon les chaînes). */
async function reportFirst(variants, params, token, log, label) {
  let last;
  for (const metrics of variants) {
    try { return await report({ ...params, metrics }, token); } catch (e) { last = e; }
  }
  log(`  YouTube : ${label} indisponible (${last?.message?.slice(0, 140)})`);
  return null;
}

const isoSeconds = (d) => {
  const m = String(d || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null;
};

/** Un Short ? youtube.com/shorts/<id> répond directement pour un Short et redirige vers /watch sinon. */
async function isShort(id) {
  try {
    const res = await fetch(`${SHORTS_URL()}/${id}`, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(10000) });
    if (res.status === 200) return true;
    return res.status >= 300 && res.status < 400 && /\/watch/.test(res.headers.get("location") || "") ? false : null;
  } catch { return null; }
}

/** Relevé complet d'une chaîne. Met à jour le compte `acc` (profil, courbes, vidéos, répartitions). */
export async function fetchYouTube({ token, acc, log = console.log }) {
  const maxVideos = Number(process.env.YOUTUBE_MAX_VIDEOS || 200);

  // 1. Chaîne
  const ch = (await data("channels", { part: "snippet,statistics,contentDetails", mine: "true" }, token)).items?.[0];
  if (!ch) throw new Error("Aucune chaîne YouTube sur ce compte Google (reconnecte en choisissant le compte de la chaîne)");
  const st = ch.statistics || {};
  const handle = ch.snippet.customUrl ? (ch.snippet.customUrl.startsWith("@") ? ch.snippet.customUrl : `@${ch.snippet.customUrl}`) : null;
  acc.profile = {
    id: ch.id,
    name: ch.snippet.title,
    handle,
    url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${ch.id}`,
    avatar: ch.snippet.thumbnails?.medium?.url || ch.snippet.thumbnails?.default?.url || null,
    followers: st.hiddenSubscriberCount ? null : num(st.subscriberCount),
    followersRounded: num(st.subscriberCount) >= 1000, // YouTube arrondit le nombre d'abonnés au-delà de 1 000
    posts: num(st.videoCount),
    totalViews: num(st.viewCount),
    createdAt: ch.snippet.publishedAt,
  };
  log(`  YouTube : chaîne « ${ch.snippet.title} » — ${st.subscriberCount ?? "?"} abonnés, ${st.videoCount ?? "?"} vidéos`);

  // 2. Vidéos (playlist des mises en ligne)
  const ids = [];
  let page;
  const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
  while (uploads && ids.length < maxVideos) {
    const r = await data("playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: 50, pageToken: page }, token);
    ids.push(...(r.items || []).map((i) => i.contentDetails.videoId));
    page = r.nextPageToken;
    if (!page) break;
  }
  const prev = new Map((acc.items || []).map((i) => [i.id, i]));
  const videos = [];
  for (let k = 0; k < ids.length; k += 50) {
    const r = await data("videos", { part: "snippet,statistics,contentDetails", id: ids.slice(k, k + 50).join(","), maxResults: 50 }, token);
    for (const v of r.items || []) {
      const s = v.statistics || {};
      videos.push({
        id: v.id,
        title: v.snippet.title,
        publishedAt: v.snippet.publishedAt,
        thumb: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url || null,
        duration: isoSeconds(v.contentDetails?.duration),
        live: v.snippet.liveBroadcastContent !== "none" || !!v.liveStreamingDetails,
        views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount),
      });
    }
  }
  // Short ou vidéo classique : un Short dure au plus 3 minutes.
  for (const v of videos) {
    const known = prev.get(v.id)?.kind;
    if (known && known !== "inconnu") { v.kind = known; continue; }
    if (v.live) { v.kind = "live"; continue; }
    if (v.duration != null && v.duration > 180) { v.kind = "video"; continue; }
    const s = await isShort(v.id);
    v.kind = s === true ? "short" : s === false ? "video" : v.duration != null && v.duration <= 60 ? "short" : "inconnu";
  }
  for (const v of videos) {
    v.url = v.kind === "short" ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
    delete v.live;
  }

  // 3. Courbes par jour (12 mois). Les données d'Analytics arrivent avec 2 à 3 jours de décalage.
  const end = daysAgo(0), start = daysAgo(400);
  const daily = await reportFirst(
    ["views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares", "views,estimatedMinutesWatched,subscribersGained,subscribersLost"],
    { startDate: start, endDate: end, dimensions: "day", sort: "day" }, token, log, "courbes par jour");
  if (!daily) throw new Error("YouTube Analytics refuse l'accès : reconnecte la chaîne en acceptant l'accès aux statistiques");
  const byDay = {};
  for (const r of daily) {
    byDay[r.day] = { views: num(r.views), watchMinutes: num(r.estimatedMinutesWatched), avgViewDuration: num(r.averageViewDuration), subsGained: num(r.subscribersGained), subsLost: num(r.subscribersLost), likes: num(r.likes), comments: num(r.comments), shares: num(r.shares) };
  }
  const impr = await reportFirst(["videoThumbnailImpressions,videoThumbnailImpressionsClickRate"], { startDate: daysAgo(400), endDate: end, dimensions: "day", sort: "day" }, token, log, "impressions des miniatures");
  for (const r of impr || []) Object.assign((byDay[r.day] = byDay[r.day] || {}), { impressions: num(r.videoThumbnailImpressions), ctr: num(r.videoThumbnailImpressionsClickRate) });
  // Abonnés jour par jour : reconstitués à partir du nombre actuel et des abonnés gagnés / perdus.
  const days = Object.keys(byDay).filter((d) => byDay[d].subsGained != null).sort();
  if (acc.profile.followers != null && days.length) {
    let f = acc.profile.followers;
    for (let i = days.length - 1; i >= 0; i--) {
      byDay[days[i]].followers = f;
      f -= (byDay[days[i]].subsGained || 0) - (byDay[days[i]].subsLost || 0);
    }
  }
  mergeDaily(acc, byDay);

  // 4. Chiffres par vidéo : depuis la création de la chaîne, et sur les 28 derniers jours.
  const since = (acc.profile.createdAt || "2006-01-01").slice(0, 10);
  const perVideo = await reportFirst(
    ["views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,comments,shares", "views,estimatedMinutesWatched,averageViewDuration,subscribersGained"],
    { startDate: since, endDate: end, dimensions: "video", sort: "-views", maxResults: 200 }, token, log, "chiffres par vidéo");
  const recent = await reportFirst(["views,estimatedMinutesWatched"], { startDate: daysAgo(28), endDate: end, dimensions: "video", sort: "-views", maxResults: 200 }, token, log, "vues des 28 derniers jours");
  const pv = new Map((perVideo || []).map((r) => [r.video, r]));
  const rv = new Map((recent || []).map((r) => [r.video, r]));
  for (const v of videos) {
    const a = pv.get(v.id), b = rv.get(v.id);
    if (a) Object.assign(v, { watchMinutes: num(a.estimatedMinutesWatched), avgViewDuration: num(a.averageViewDuration), avgViewPct: num(a.averageViewPercentage), subsGained: num(a.subscribersGained), shares: num(a.shares) });
    v.views28 = b ? num(b.views) : perVideo ? 0 : null;
  }
  mergeItems(acc, videos);

  // 5. Répartitions sur 90 jours
  const b90 = { startDate: daysAgo(90), endDate: end };
  const pairs = (rows, key, metric) => (rows || []).map((r) => [String(r[key]), num(r[metric])]).filter(([, v]) => v != null);
  const br = {};
  br.traffic = pairs(await reportFirst(["views"], { ...b90, dimensions: "insightTrafficSourceType", sort: "-views" }, token, log, "sources de trafic"), "insightTrafficSourceType", "views");
  br.formats = pairs(await reportFirst(["views"], { ...b90, dimensions: "creatorContentType", sort: "-views" }, token, log, "formats"), "creatorContentType", "views");
  br.subscribed = pairs(await reportFirst(["views"], { ...b90, dimensions: "subscribedStatus" }, token, log, "abonnés / non abonnés"), "subscribedStatus", "views");
  br.countries = pairs(await reportFirst(["views"], { ...b90, dimensions: "country", sort: "-views", maxResults: 10 }, token, log, "pays"), "country", "views");
  br.devices = pairs(await reportFirst(["views"], { ...b90, dimensions: "deviceType", sort: "-views" }, token, log, "appareils"), "deviceType", "views");
  const demo = await reportFirst(["viewerPercentage"], { ...b90, dimensions: "ageGroup,gender", sort: "gender,ageGroup" }, token, log, "âge et genre");
  const ages = {}, genders = {};
  for (const r of demo || []) {
    ages[r.ageGroup] = (ages[r.ageGroup] || 0) + num(r.viewerPercentage);
    genders[r.gender] = (genders[r.gender] || 0) + num(r.viewerPercentage);
  }
  br.ages = Object.entries(ages).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, Math.round(v * 10) / 10]);
  br.genders = Object.entries(genders).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v * 10) / 10]);
  for (const k of Object.keys(br)) if (!br[k].length) delete br[k];
  acc.breakdowns = br;
  log(`  YouTube : ${videos.length} vidéo(s), ${daily.length} jour(s) de statistiques`);
}
