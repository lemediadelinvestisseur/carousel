// Statistiques Instagram (compte professionnel) et Page Facebook, via l'API Graph de Meta.
// Même jeton que la publication (META_PAGE_TOKEN_<MARQUE>), mais il doit en plus avoir les autorisations
// `instagram_manage_insights` (Instagram) et `read_insights` (Page Facebook).
//
// Meta retire régulièrement des métriques (ex. « impressions » remplacées par « views » en 2025) : chaque
// métrique est demandée avec des remplaçantes possibles, et une métrique refusée n'empêche pas les autres.
import { call } from "./meta.mjs";
import { mergeDaily, mergeItems, daysAgo, metaDay, num, firstLine } from "./stats-common.mjs";

const PERM_HINT = "regénère le jeton de la Page avec les autorisations read_insights et instagram_manage_insights (voir README)";
const isPermError = (e) => /\(code (10|200|190)\b|permission|not authorized|insufficient/i.test(e.message);
const valueOf = (v) => (v == null ? null : typeof v === "object" ? Object.values(v).reduce((a, b) => a + (Number(b) || 0), 0) : num(v));
const unix = (day, plusDays = 0) => Math.floor(Date.parse(`${day}T08:00:00Z`) / 1000) + plusDays * 86400;

/** Première métrique acceptée parmi les candidates (mémorisée pour le reste du relevé). */
async function firstMetric(objId, candidates, params, token, memo, key) {
  const tried = memo[key] ? [memo[key]] : candidates;
  let last;
  for (const metric of tried) {
    try {
      const r = await call("GET", `${objId}/insights`, { metric, ...params }, token);
      memo[key] = metric;
      return r.data?.[0] || null;
    } catch (e) { last = e; if (isPermError(e) && !/invalid|metric/i.test(e.message)) throw e; }
  }
  if (!memo[`${key}:logged`]) { memo[`${key}:logged`] = true; console.log(`  ${key} indisponible (${last?.message?.slice(0, 140)})`); }
  return null;
}

/** Plusieurs métriques d'un coup ; si Meta en refuse une, on garde celles qui passent une par une. */
async function manyMetrics(objId, metrics, params, token, memo, memoKey) {
  const list = memo[memoKey] || metrics;
  if (!list.length) return [];
  try {
    return (await call("GET", `${objId}/insights`, { metric: list.join(","), ...params }, token)).data || [];
  } catch (e) {
    if (memo[memoKey] || (isPermError(e) && !/invalid|metric/i.test(e.message))) throw e;
    const ok = [], out = [];
    for (const m of metrics) {
      try { out.push(...((await call("GET", `${objId}/insights`, { metric: m, ...params }, token)).data || [])); ok.push(m); } catch {}
    }
    if (!ok.length) throw e;
    memo[memoKey] = ok;
    console.log(`  Métriques refusées par Meta (${memoKey}) : ${metrics.filter((m) => !ok.includes(m)).join(", ")}`);
    return out;
  }
}

/** Carousels publiés depuis le dashboard, pour relier un post à son type et à son sujet. */
export function carouselIndex(news, network) {
  const map = new Map();
  for (const i of news.items || []) {
    const p = i.published?.[network];
    if (!p) continue;
    const info = { carousel_type: i.carousel?.category || i.category || null, carousel_sujet: i.title || null };
    if (p.id) map.set(String(p.id), info);
    if (p.url) map.set(String(p.url).replace(/\/$/, ""), info);
  }
  return map;
}

// --- Instagram -----------------------------------------------------------------------------
const IG_MEDIA_METRICS = {
  REELS: ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions", "ig_reels_avg_watch_time"],
  FEED: ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions", "profile_visits", "follows"],
};
const IG_DAY_TOTALS = ["views", "accounts_engaged", "total_interactions", "likes", "comments", "shares", "saves", "profile_views", "profile_links_taps"];
const IG_KEYS = { views: "views", accounts_engaged: "engagedAccounts", total_interactions: "interactions", likes: "likes", comments: "comments", shares: "shares", saves: "saves", profile_views: "profileViews", profile_links_taps: "linkTaps" };

export async function fetchInstagram({ token, igId, acc, news, log = console.log }) {
  const memo = {};
  const maxMedia = Number(process.env.IG_MAX_MEDIA || 60);
  const p = await call("GET", igId, { fields: "username,name,profile_picture_url,followers_count,follows_count,media_count" }, token);
  acc.profile = { id: igId, name: p.name || p.username, handle: `@${p.username}`, url: `https://www.instagram.com/${p.username}/`, avatar: p.profile_picture_url || null, followers: num(p.followers_count), following: num(p.follows_count), posts: num(p.media_count) };
  const byDay = { [daysAgo(0)]: { followers: num(p.followers_count) } };
  log(`  Instagram : @${p.username} — ${p.followers_count ?? "?"} abonnés, ${p.media_count ?? "?"} posts`);

  // Courbes : portée et nouveaux abonnés par jour (30 jours par appel ; Meta garde 90 jours).
  const hasReach = Object.keys(acc.daily || {}).filter((d) => acc.daily[d].reach != null && d >= daysAgo(80)).length > 60;
  for (const [from, to] of hasReach ? [[30, 0]] : [[30, 0], [60, 30], [89, 60]]) {
    try {
      const r = await firstMetric(igId, ["reach"], { period: "day", since: unix(daysAgo(from)), until: unix(daysAgo(to)) }, token, memo, "Instagram portée/jour");
      for (const v of r?.values || []) (byDay[metaDay(v.end_time)] ||= {}).reach = valueOf(v.value);
    } catch (e) { if (isPermError(e)) throw new Error(`Instagram refuse les statistiques : ${PERM_HINT} (${e.message})`); throw e; }
  }
  const fc = await firstMetric(igId, ["follower_count"], { period: "day", since: unix(daysAgo(29)), until: unix(daysAgo(0)) }, token, memo, "Instagram nouveaux abonnés/jour");
  for (const v of fc?.values || []) (byDay[metaDay(v.end_time)] ||= {}).newFollowers = valueOf(v.value);

  // Vues, interactions… : Meta ne donne qu'un total par période → un appel par jour (3 derniers jours + jours manquants).
  const need = [];
  for (let k = 1; k <= 28; k++) {
    const d = daysAgo(k);
    if (k <= 3 || acc.daily?.[d]?.views == null) need.push(d);
  }
  for (const d of need) {
    const rows = await manyMetrics(igId, IG_DAY_TOTALS, { metric_type: "total_value", period: "day", since: unix(d), until: unix(d, 1) }, token, memo, "Instagram totaux/jour").catch((e) => { log(`  Instagram : totaux du ${d} indisponibles (${e.message.slice(0, 120)})`); return null; });
    if (!rows) break;
    for (const r of rows) if (IG_KEYS[r.name]) (byDay[d] ||= {})[IG_KEYS[r.name]] = valueOf(r.total_value?.value);
  }
  mergeDaily(acc, byDay);

  // Posts et leurs statistiques
  const media = [];
  let after;
  while (media.length < maxMedia) {
    const r = await call("GET", `${igId}/media`, { fields: "id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count", limit: 50, ...(after ? { after } : {}) }, token);
    media.push(...(r.data || []));
    after = r.paging?.cursors?.after;
    if (!r.paging?.next || !after) break;
  }
  const links = carouselIndex(news, "instagram");
  const items = [];
  for (const m of media.slice(0, maxMedia)) {
    const kind = m.media_product_type === "REELS" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : m.media_type === "VIDEO" ? "video" : "photo";
    const it = { id: m.id, title: firstLine(m.caption) || "(sans texte)", caption: String(m.caption || "").slice(0, 600), url: m.permalink, thumb: m.thumbnail_url || m.media_url || null, publishedAt: new Date(m.timestamp).toISOString(), kind, likes: num(m.like_count), comments: num(m.comments_count) };
    const group = m.media_product_type === "REELS" ? "REELS" : "FEED";
    try {
      const rows = await manyMetrics(m.id, IG_MEDIA_METRICS[group], {}, token, memo, `Instagram posts ${group}`);
      const g = Object.fromEntries(rows.map((r) => [r.name, valueOf(r.values?.[0]?.value ?? r.total_value?.value)]));
      Object.assign(it, { views: g.views, reach: g.reach, shares: g.shares, saves: g.saved, interactions: g.total_interactions, profileVisits: g.profile_visits, follows: g.follows, avgWatchSeconds: g.ig_reels_avg_watch_time != null ? Math.round(g.ig_reels_avg_watch_time / 100) / 10 : undefined });
      if (g.likes != null) it.likes = g.likes;
      if (g.comments != null) it.comments = g.comments;
    } catch (e) {
      if (isPermError(e)) throw new Error(`Instagram refuse les statistiques des posts : ${PERM_HINT} (${e.message})`);
      log(`  Instagram : stats du post ${m.id} indisponibles (${e.message.slice(0, 100)})`);
    }
    Object.assign(it, links.get(m.id) || links.get(String(m.permalink).replace(/\/$/, "")) || {});
    items.push(it);
  }
  mergeItems(acc, items);
  const byKind = {};
  for (const it of acc.items) byKind[it.kind] = (byKind[it.kind] || 0) + 1;
  acc.breakdowns = { formats: Object.entries(byKind).sort((a, b) => b[1] - a[1]) };
  log(`  Instagram : ${items.length} post(s) relevé(s)`);
}

// --- Page Facebook -------------------------------------------------------------------------
const FB_PAGE = [
  ["views", ["page_media_view", "page_impressions"]],
  ["reach", ["page_total_media_view_unique", "page_impressions_unique"]],
  ["engagements", ["page_post_engagements"]],
  ["newFollowers", ["page_daily_follows_unique", "page_fan_adds_unique"]],
  ["unfollows", ["page_daily_unfollows_unique", "page_fan_removes_unique"]],
  ["followers", ["page_follows", "page_fans"]],
  ["videoViews", ["page_video_views"]],
];
const FB_POST = [
  ["views", ["post_media_view", "post_impressions"]],
  ["reach", ["post_total_media_view_unique", "post_impressions_unique"]],
  ["clicks", ["post_clicks"]],
];

export async function fetchFacebook({ token, pageId, acc, news, log = console.log }) {
  const memo = {};
  const maxPosts = Number(process.env.FB_MAX_POSTS || 60);
  const p = await call("GET", pageId, { fields: "name,username,link,followers_count,fan_count,picture{url}" }, token);
  const followers = num(p.followers_count ?? p.fan_count);
  acc.profile = { id: pageId, name: p.name, handle: p.username ? `@${p.username}` : null, url: p.link || `https://www.facebook.com/${pageId}`, avatar: p.picture?.data?.url || null, followers };
  log(`  Facebook : Page « ${p.name} » — ${followers ?? "?"} abonnés`);

  // Courbes de la Page (90 jours au premier relevé, 30 ensuite)
  const byDay = { [daysAgo(0)]: { followers } };
  const first = Object.keys(acc.daily || {}).filter((d) => acc.daily[d].views != null).length < 60;
  const range = { period: "day", since: daysAgo(first ? 90 : 30), until: daysAgo(0) };
  let got = 0;
  for (const [key, candidates] of FB_PAGE) {
    try {
      const r = await firstMetric(pageId, candidates, range, token, memo, `Facebook ${key}/jour`);
      for (const v of r?.values || []) { (byDay[metaDay(v.end_time)] ||= {})[key] = valueOf(v.value); got++; }
    } catch (e) {
      if (isPermError(e)) throw new Error(`Facebook refuse les statistiques de la Page : ${PERM_HINT} (${e.message})`);
      throw e;
    }
  }
  if (!got) log("  Facebook : aucune courbe de la Page disponible");
  mergeDaily(acc, byDay);

  // Posts
  const posts = [];
  let after;
  while (posts.length < maxPosts) {
    const r = await call("GET", `${pageId}/published_posts`, { fields: "id,message,created_time,permalink_url,full_picture,status_type,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)", limit: 50, ...(after ? { after } : {}) }, token);
    posts.push(...(r.data || []));
    after = r.paging?.cursors?.after;
    if (!r.paging?.next || !after) break;
  }
  const links = carouselIndex(news, "facebook");
  const items = [];
  for (const po of posts.slice(0, maxPosts)) {
    const it = {
      id: po.id, title: firstLine(po.message) || "(sans texte)", caption: String(po.message || "").slice(0, 600), url: po.permalink_url || `https://www.facebook.com/${po.id}`,
      thumb: po.full_picture || null, publishedAt: new Date(po.created_time).toISOString(),
      kind: /video/.test(po.status_type || "") ? "video" : po.full_picture ? "photo" : "texte",
      reactions: num(po.reactions?.summary?.total_count), comments: num(po.comments?.summary?.total_count), shares: num(po.shares?.count) ?? 0,
    };
    for (const [key, candidates] of FB_POST) {
      try {
        const r = await firstMetric(po.id, candidates, {}, token, memo, `Facebook posts ${key}`);
        const v = r?.values?.[0]?.value;
        if (v != null) it[key] = valueOf(v);
      } catch { /* statistique indisponible pour ce post */ }
    }
    it.interactions = (it.reactions || 0) + (it.comments || 0) + (it.shares || 0);
    Object.assign(it, links.get(po.id) || links.get(String(it.url).replace(/\/$/, "")) || {});
    items.push(it);
  }
  mergeItems(acc, items);
  log(`  Facebook : ${items.length} post(s) relevé(s)`);
}
