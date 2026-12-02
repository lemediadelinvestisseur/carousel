// Statistiques X (Twitter) : API X v2 avec un « Bearer token » d'app (secret X_BEARER_TOKEN).
// Lecture des chiffres publics : abonnés du compte et, pour chaque post, impressions, j'aime, reposts,
// réponses, citations et signets.
//
// ⚠️ L'API X est payante (paiement à l'usage, crédits prépayés dans la console développeur) : environ
// 0,005 $ par post lu et 0,01 $ par profil lu. Un relevé par jour de 30 posts ≈ 5 $ par mois.
// X_MAX_POSTS (variable GitHub) règle le nombre de posts relus à chaque relevé.
import { getJson, mergeDaily, mergeItems, daysAgo, num, firstLine } from "./stats-common.mjs";

const API = () => process.env.X_API_URL || "https://api.x.com/2"; // X_API_URL : tests uniquement

export const cleanUsername = (u) => String(u || "").trim().replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");

async function x(path, params, bearer) {
  try {
    return await getJson(`${API()}/${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${bearer}` }, label: "X" });
  } catch (e) {
    if (e.status === 401) throw new Error("X refuse le jeton (401) : vérifie le secret X_BEARER_TOKEN");
    if (e.status === 402 || /credit|CreditsDepleted|client-not-enrolled|enroll/i.test(e.message)) throw new Error(`Crédit API X épuisé ou accès non activé : recharge des crédits sur console.x.com (${e.message})`);
    if (e.status === 429) throw new Error("X : trop de requêtes, nouvel essai au prochain relevé");
    throw e;
  }
}

export async function fetchX({ bearer, username, acc, log = console.log }) {
  const max = Math.min(100, Math.max(5, Number(process.env.X_MAX_POSTS || 30)));
  const u = (await x(`users/by/username/${encodeURIComponent(username)}`, { "user.fields": "public_metrics,profile_image_url,name,username,description" }, bearer)).data;
  if (!u) throw new Error(`Compte X @${username} introuvable`);
  const pm = u.public_metrics || {};
  acc.profile = { id: u.id, name: u.name, handle: `@${u.username}`, url: `https://x.com/${u.username}`, avatar: u.profile_image_url?.replace("_normal", "_200x200") || null, followers: num(pm.followers_count), following: num(pm.following_count), posts: num(pm.tweet_count), likesGiven: num(pm.like_count), listed: num(pm.listed_count) };
  mergeDaily(acc, { [daysAgo(0)]: { followers: num(pm.followers_count) } });
  log(`  X : @${u.username} — ${pm.followers_count ?? "?"} abonnés`);

  const r = await x(`users/${u.id}/tweets`, {
    max_results: String(max), exclude: "retweets,replies",
    "tweet.fields": "created_at,public_metrics,attachments,entities", expansions: "attachments.media_keys", "media.fields": "type,preview_image_url,url",
  }, bearer);
  const media = new Map((r.includes?.media || []).map((m) => [m.media_key, m]));
  const items = (r.data || []).map((t) => {
    const m = media.get(t.attachments?.media_keys?.[0]);
    const p = t.public_metrics || {};
    const interactions = (p.like_count || 0) + (p.retweet_count || 0) + (p.reply_count || 0) + (p.quote_count || 0) + (p.bookmark_count || 0);
    return {
      id: t.id, title: firstLine(t.text) || "(post)", caption: String(t.text || "").slice(0, 600), url: `https://x.com/${u.username}/status/${t.id}`,
      thumb: m ? m.preview_image_url || m.url || null : null, publishedAt: new Date(t.created_at).toISOString(),
      kind: !m ? (t.entities?.urls?.length ? "lien" : "texte") : m.type === "photo" ? ((t.attachments.media_keys.length > 1) ? "photos" : "photo") : m.type === "animated_gif" ? "gif" : "video",
      impressions: num(p.impression_count), likes: num(p.like_count), reposts: num(p.retweet_count), replies: num(p.reply_count), quotes: num(p.quote_count), bookmarks: num(p.bookmark_count),
      interactions, rate: p.impression_count ? Math.round((10000 * interactions) / p.impression_count) / 100 : null,
    };
  });
  mergeItems(acc, items);
  log(`  X : ${items.length} post(s) relevé(s)`);
}
