// Template « story » (1080 x 1350), inspiré des carousels de médias éco à forte audience.
// Règle d'or : AUCUNE page vide. Chaque page a soit une photo, soit un graphique (jauge, barres, gros chiffre).
//
// Pages :
//  - cover : photo plein cadre, étiquette du thème en haut à gauche, accroche centrée en grandes lettres
//            épaisses (Poppins Bold), logo en bas au centre. Sert aussi de post « image unique ».
//  - photo : photo plein cadre, étiquette, titre et texte court en bas sur un dégradé sombre.
//  - stat  : gros chiffre ; jauge en demi-cercle si c'est un pourcentage (avec repère éventuel).
//  - bars  : comparaison en barres horizontales (la plus forte en couleur).
//  - rank  : un élément d'un classement (ville, pays, entreprise) en photo plein cadre, rang + chiffres clés.
//  - cta   : page d'abonnement : la photo de couverture en grand, « Abonne-toi à LMI » et un téléphone qui montre
//            le profil Instagram du compte (bouton « S'abonner », derniers posts).
// Les pages sans photo à elles reçoivent la photo de couverture, floutée et assombrie, en fond.

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = (s) => String(s ?? "").replace(/\*\*/g, "");
// **mot** → gras ; espace insécable entre un nombre et son unité.
// Espaces insécables : « 7,5 M€ », « CAC 40 », « JO 2028 », « 30 000 € » ne sont jamais coupés en fin de ligne.
const nbsp = (html) => html.replace(/(\d) (?=[\p{L}%€$\d])/gu, "$1&nbsp;").replace(/(\b[\p{Lu}&]{2,}) (?=\d)/gu, "$1&nbsp;");
const bold = (s) => nbsp(esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"));
const srcOf = (img) => (img && typeof img === "object" ? img.src : img);

/** Photo plein cadre centrée sur le sujet (focus en fractions de l'image). */
function photoTag(img, cls = "") {
  const src = srcOf(img);
  if (!src) return "";
  const f = img?.focus;
  const pos = f ? `object-position:${Math.round((f.x + f.w / 2) * 100)}% ${Math.round(Math.min(1, f.y + f.h * 0.35) * 100)}%` : "object-position:50% 30%";
  return `<img class="ph ${cls}" style="${pos}" src="${src}" alt="">`;
}

/**
 * Photo plein cadre : elle remplit TOUTE la page (comme les médias de référence), recadrée sur le sujet
 * (focus donné au choix de la photo) : sujet centré horizontalement, placé dans le haut de l'image pour laisser
 * le bas au texte, sans jamais couper le haut du sujet (la tête).
 */
function fullPhoto(img, anchor = 0.36) {
  const src = srcOf(img);
  if (!src) return "";
  if (!img.width || !img.height) return photoTag(img, "full");
  const W = 1080, H = 1350;
  const f = img.focus || { x: 0.3, y: 0.15, w: 0.4, h: 0.6 };
  const s = Math.max(W / img.width, H / img.height);
  const iw = img.width * s, ih = img.height * s;
  const cx = (f.x + f.w / 2) * iw, cy = (f.y + f.h / 2) * ih;
  const left = Math.min(0, Math.max(W - iw, W / 2 - cx));
  const top = Math.min(0, Math.max(H - ih, H * anchor - cy, -f.y * ih + 40));
  return `<img class="ph graded" style="width:${Math.ceil(iw)}px;height:${Math.ceil(ih)}px;left:${Math.floor(left)}px;top:${Math.floor(top)}px;max-width:none" src="${src}" alt="">`;
}

function logo(brand) {
  if (brand.logoDataUri) return `<img class="logo-img" src="${brand.logoDataUri}" alt="">`;
  const lines = brand.wordmark || [brand.name];
  return `<div class="wordmark">${lines.map(esc).join("<br>")}</div>`;
}

// Pied de page : le logo (ou le sigle, ex. « LMI ») centré, sans flèche.
const foot = (ctx) => `<div class="foot">${logo(ctx.brand)}</div>`;

/** Fond des pages sans photo : la couverture floutée, très assombrie. */
const ambient = (ctx) => (srcOf(ctx.coverImg) ? `<img class="ambient" src="${srcOf(ctx.coverImg)}" alt="">` : "") + `<div class="ambient-shade"></div>`;

const label = (k) => (k ? `<div class="label">${esc(k)}</div>` : "");
const title = (t) => (t ? `<h2><span>${bold(t)}</span></h2>` : "");
const paras = (body, cls = "") => String(body || "").split(/\n+/).filter(Boolean).map((p) => `<p class="${cls}">${bold(p)}</p>`).join("");

function coverSize(t) {
  const n = plain(t).length;
  if (n <= 45) return 84;
  if (n <= 70) return 76;
  if (n <= 100) return 68;
  if (n <= 130) return 62;
  return 56;
}

// --- Pages -----------------------------------------------------------------
// Couverture : étiquette du thème en haut à gauche, accroche centrée sans gras (le ** éventuel est retiré).
function cover(s, ctx) {
  return `${fullPhoto(ctx.img) || `<div class="ph full empty"></div>`}<div class="shade-cover"></div>
    ${ctx.category ? `<div class="tag">${esc(ctx.category)}</div>` : ""}
    <div class="cover-text"><h1 style="font-size:${coverSize(s.title)}px">${nbsp(esc(plain(s.title)))}</h1></div>${foot(ctx)}`;
}

function photoPage(s, ctx) {
  if (!srcOf(ctx.img)) return textPage(s, ctx);
  return `${fullPhoto(ctx.img)}<div class="shade-page"></div>
    <div class="zone over">${label(s.kicker)}${title(s.title)}${paras(s.body)}</div>${foot(ctx)}`;
}

function textPage(s, ctx) {
  return `${ambient(ctx)}<div class="zone mid">${label(s.kicker)}${title(s.title)}${paras(s.body)}</div>${foot(ctx)}`;
}

function gauge(st) {
  const p = Math.max(0, Math.min(100, Number(st.percent)));
  const R = 330, CX = 420, CY = 400, W = 64;
  const pt = (v) => {
    const a = Math.PI * (1 - v / 100);
    return [CX + R * Math.cos(a), CY - R * Math.sin(a)];
  };
  const [x0, y0] = pt(0), [x1, y1] = pt(100), [xp, yp] = pt(p);
  let marker = "";
  if (st.marker_percent != null && st.marker_percent !== "" && !Number.isNaN(Number(st.marker_percent))) {
    const m = Math.max(0, Math.min(100, Number(st.marker_percent)));
    const a = Math.PI * (1 - m / 100);
    const r1 = R - W / 2 - 10, r2 = R + W / 2 + 14;
    const [ax, ay] = [CX + r1 * Math.cos(a), CY - r1 * Math.sin(a)];
    const [bx, by] = [CX + r2 * Math.cos(a), CY - r2 * Math.sin(a)];
    const anchor = m > 55 ? "start" : m < 45 ? "end" : "middle";
    marker = `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#fff" stroke-width="5" stroke-dasharray="10 8"/>
      <text x="${bx + (anchor === "start" ? 12 : anchor === "end" ? -12 : 0)}" y="${by - 10}" text-anchor="${anchor}" class="g-mark">${esc(st.marker_label || "")}</text>`;
  }
  return `<svg class="gauge" viewBox="0 0 840 470">
    <path d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="${W}" stroke-linecap="round"/>
    ${p > 0 ? `<path d="M${x0} ${y0} A${R} ${R} 0 0 1 ${xp} ${yp}" fill="none" stroke="var(--pop)" stroke-width="${W}" stroke-linecap="round"/>` : ""}
    ${marker}
    <text x="${x0}" y="${CY + 70}" text-anchor="middle" class="g-end">0 %</text>
    <text x="${x1}" y="${CY + 70}" text-anchor="middle" class="g-end">100 %</text>
  </svg>`;
}

function statPage(s, ctx) {
  const st = s.stat || {};
  const isGauge = st.percent != null && st.percent !== "" && !Number.isNaN(Number(st.percent));
  const big = `<div class="big-value${isGauge ? " in-gauge" : ""}">${esc(st.value || "")}</div>${st.label ? `<div class="big-label">${bold(st.label)}</div>` : ""}`;
  const viz = isGauge ? `<div class="gauge-wrap">${gauge(st)}<div class="gauge-center">${big}</div></div>` : `<div class="big-wrap">${big}</div>`;
  const bg = srcOf(ctx.img) ? `${photoTag(ctx.img, "full dim")}<div class="ambient-shade strong"></div>` : ambient(ctx);
  return `${bg}<div class="zone stat">${label(s.kicker)}${title(s.title)}${paras(s.body)}${viz}</div>${foot(ctx)}`;
}

function barsPage(s, ctx) {
  const rows = (s.bars || []).filter((r) => r && r.label).slice(0, 6);
  const nums = rows.map((r) => Math.abs(Number(r.amount) || 0));
  const max = Math.max(...nums, 1);
  const top = nums.indexOf(Math.max(...nums));
  const list = rows
    .map((r, i) => {
      const w = Math.max(14, Math.round((nums[i] / max) * 100));
      return `<div class="bar-row">
        <div class="bar-head"><span>${bold(r.label)}</span>${r.note ? `<span class="bar-note">${esc(r.note)}</span>` : ""}</div>
        <div class="bar${i === top ? " hot" : ""}" style="width:${w}%"><span>${esc(r.value_text || "")}</span></div>
      </div>`;
    })
    .join("");
  return `${ambient(ctx)}<div class="zone bars">${label(s.kicker)}${title(s.title)}${paras(s.body, "short")}<div class="bar-list n${rows.length}">${list}</div></div>${foot(ctx)}`;
}

function rankPage(s, ctx) {
  const r = s.rank || {};
  const figs = (r.figures || []).filter((f) => f && f.value).slice(0, 3);
  return `${fullPhoto(ctx.img) || ambient(ctx)}<div class="shade-rank"></div>
    <div class="rank-text">
      <div class="rank-pos">${esc(r.position || "")}</div>
      <h3>${bold(r.name || s.title || "")}</h3>
      ${figs.length ? `<div class="figs">${figs.map((f) => `<div class="fig"><b>${esc(f.value)}</b><span>${esc(f.label || "")}</span></div>`).join("")}</div>` : ""}
      ${s.body ? `<p class="rank-p">${bold(s.body)}</p>` : ""}
    </div>${foot(ctx)}`;
}

// Icônes de l'interface Instagram (traits simples).
const ICON = {
  bell: `<svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17zM10 21h4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  dots: `<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>`,
  back: `<svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  addUser: `<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M2 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5M19 8v6M16 11h6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  grid: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke="currentColor" stroke-width="1.9"/></svg>`,
  reels: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3 8.5h18M8.5 3l3 5.5M14 3l3 5.5" stroke="currentColor" stroke-width="1.9"/><path d="M10 12v5.5l4.6-2.75z" fill="currentColor"/></svg>`,
  tagged: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M6.5 19c1-2.6 3-4 5.5-4s4.5 1.4 5.5 4" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>`,
  signal: `<svg viewBox="0 0 34 22"><rect x="0" y="14" width="6" height="8" rx="1.5"/><rect x="9" y="10" width="6" height="12" rx="1.5"/><rect x="18" y="5" width="6" height="17" rx="1.5"/><rect x="27" y="0" width="6" height="22" rx="1.5"/></svg>`,
  wifi: `<svg viewBox="0 0 30 22"><path d="M15 21l4.5-5a6.4 6.4 0 0 0-9 0zM6.3 11.4a12.3 12.3 0 0 1 17.4 0l2.9-3.2a16.6 16.6 0 0 0-23.2 0zM.5 5.2a20.6 20.6 0 0 1 29 0" fill="currentColor"/></svg>`,
  link: `<svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  battery: `<svg viewBox="0 0 46 22"><rect x="1" y="1" width="39" height="20" rx="6" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="2"/><rect x="4" y="4" width="33" height="14" rx="3.5"/><path d="M43 8v6a3 3 0 0 0 0-6z" opacity=".45"/></svg>`,
};

/**
 * Dernière page : la photo de couverture en grand (assombrie), « 🔔 Abonne-toi à LMI », et un téléphone qui
 * montre le profil Instagram du compte avec le bouton « S'abonner » et ses derniers posts (ce post en premier).
 */
function cta(s, ctx) {
  const b = ctx.brand, c = b.ctaSlide || {}, t = b.theme || {};
  // Le sujet de la photo est remonté (entre le titre et le téléphone) pour rester visible.
  const bg = fullPhoto(ctx.coverImg, 0.25) || ambient(ctx);
  // Avatar : la photo de profil décrite dans ctaSlide.avatar (fond + texte), sinon le logo du compte.
  const av = c.avatar || {};
  const avatar = av.text || !b.logoDataUri ? `<span>${esc(av.text || (b.wordmark || [b.short || b.name]).join(" "))}</span>` : `<img src="${b.logoDataUri}" alt="">`;
  // Grille du profil : ce post (photo + accroche en petit), puis les dernières couvertures du compte.
  const current = srcOf(ctx.coverImg) ? `<div class="tile now"><img src="${srcOf(ctx.coverImg)}" alt=""><div class="tile-shade"></div>${ctx.category ? `<b class="tile-tag">${esc(ctx.category)}</b>` : ""}<div class="tile-t">${esc(plain(ctx.coverTitle || ""))}</div></div>` : "";
  const tiles = [current, ...(ctx.thumbs || []).map((src) => `<div class="tile"><img src="${src}" alt=""></div>`)].filter(Boolean).slice(0, 3);
  while (tiles.length < 3) tiles.push(`<div class="tile empty"></div>`);
  const lines = (c.bio || []).slice(0, 5);
  const bio = lines.map((l) => `<div>${esc(l)}</div>`).join("") + (c.website ? `<div class="ig-link">${ICON.link}${esc(c.website)}</div>` : "");
  // Hauteur de la bio selon son nombre de lignes ; la main 👉 suit le bouton « S'abonner ».
  const bioH = 12 + 35 * (lines.length + (c.website ? 1 : 0));
  return `${bg}<div class="shade-cta"></div>
    <div class="cta-head">
      <div class="cta-title">${esc(c.title || `Abonne-toi à ${b.short || b.name}`)}</div>
      <div class="cta-sub">${esc(c.subtitle || "pour ne rien louper de l'actualité")}</div>
    </div>
    <div class="phone"><div class="screen" style="--av:${av.bg || t.bg || "#0A1430"}">
      <div class="ig-status"><b>9:41</b><i class="island"></i><span class="ig-sys">${ICON.signal}${ICON.wifi}${ICON.battery}</span></div>
      <div class="ig-top"><span class="ig-ic back">${ICON.back}</span><b>${esc(String(b.handle || "").replace(/^@/, ""))}</b><span class="ig-ic">${ICON.bell}</span><span class="ig-ic">${ICON.dots}</span></div>
      <div class="ig-profile"><div class="ig-avatar">${avatar}</div><div class="ig-name"><b>${esc(c.profileName || b.name)}</b>${c.category ? `<span>${esc(c.category)}</span>` : ""}</div></div>
      <div class="ig-bio" style="height:${bioH}px">${bio}</div>
      <div class="ig-btns"><span class="follow">S'abonner</span><span class="msg">Message</span><span class="add">${ICON.addUser}</span></div>
      <div class="ig-tabs"><span class="on">${ICON.grid}</span><span>${ICON.reels}</span><span>${ICON.tagged}</span></div>
      <div class="ig-grid">${tiles.join("")}</div>
    </div><div class="hand" style="top:${282 + bioH}px">👉</div></div>`;
}

const PAGES = { cover, photo: photoPage, content: photoPage, list: photoPage, stat: statPage, bars: barsPage, rank: rankPage, cta };

// Police des titres : épaisse pour bien ressortir sur la photo (Poppins Bold, comme les médias de référence).
// Réglable par compte : theme.headFont, theme.headWeight (et theme.headStretch pour une police à largeur variable).
// Axes variables demandés à Google Fonts pour les polices qui en ont.
const HEAD = "Poppins";
const HEAD_AXES = {
  "Bodoni Moda": "opsz,wght@6..96,400..900",
  "Noto Serif Display": "wdth,wght@62.5..100,100..900",
  "Playfair Display": "wght@400..900",
};
function fontsQuery(t) {
  const head = t.headFont || HEAD;
  const fams = [...new Set([t.titleFont, t.bodyFont].filter((f) => f && f !== "Poppins" && f !== head))];
  return fams.map((f) => `&family=${f.replace(/ /g, "+")}:wght@400;500;600;700;800`).join("")
    + (head === "Poppins" ? "" : `&family=${head.replace(/ /g, "+")}:${HEAD_AXES[head] || "wght@400;500;600;700;800;900"}`);
}

export function renderHtml({ carousel, brand, images = [] }) {
  const t = brand.theme || {};
  const total = carousel.slides.length;
  const slides = carousel.slides
    .map((s, index) => {
      const ctx = { brand, index, total, last: index === total - 1, img: images[index], coverImg: images[0] || images.find(Boolean), category: carousel.category, thumbs: carousel.ctaThumbs, coverTitle: carousel.slides[0]?.title };
      const fn = PAGES[s.kind] || photoPage;
      return `<section class="slide k-${esc(s.kind)}" id="s${index + 1}">${fn(s, ctx)}</section>`;
    })
    .join("\n");

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;900${fontsQuery(t)}&display=block" rel="stylesheet">
<style>
:root{--bg:${t.storyBg || "#07080c"};--pop:${t.pop || t.accent || "#5B8CFF"};--popText:${t.popText || "#0a0a0a"};--tag:${t.tag || "#E8323C"};--line:${t.underline || t.accent2 || "#5b3cff"};--glow:${t.glow || "rgba(91,140,255,.35)"};
  --ft:${t.titleFont ? `'${t.titleFont}',` : ""}Poppins,system-ui,sans-serif;--fb:${t.bodyFont ? `'${t.bodyFont}',` : ""}Poppins,system-ui,sans-serif;
  --fs:'${t.headFont || HEAD}',Poppins,system-ui,sans-serif;--fsw:${t.headStretch || "100%"};--fhw:${t.headWeight || 700}}
*{box-sizing:border-box;margin:0;padding:0}
@page{size:1080px 1350px;margin:0}
body{background:#333;font-family:var(--fb);color:#fff}
.slide{width:1080px;height:1350px;position:relative;overflow:hidden;page-break-after:always;
  background:radial-gradient(60% 38% at 92% 100%,var(--glow) 0%,transparent 70%),var(--bg)}
b{font-weight:800}
.ph{position:absolute;object-fit:cover}
.ph.full{inset:0;width:100%;height:100%}
.ph.graded{filter:contrast(1.06) saturate(1.1)}
.ph.full.empty{background:radial-gradient(circle at 70% 25%,#2a3350,var(--bg) 70%)}
.ph.dim{filter:saturate(.9)}

/* Couverture : étiquette en haut à gauche, accroche centrée en bas */
.shade-cover{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.3) 0%,rgba(0,0,0,0) 14%,rgba(0,0,0,0) 42%,rgba(0,0,0,.45) 57%,rgba(0,0,0,.8) 73%,rgba(0,0,0,.92) 100%)}
.shade-page{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.3) 0%,rgba(0,0,0,0) 12%,rgba(0,0,0,0) 24%,rgba(0,0,0,.58) 40%,rgba(0,0,0,.84) 56%,rgba(0,0,0,.93) 100%)}
.tag{position:absolute;left:66px;top:76px;z-index:3;background:var(--tag);color:#fff;font-family:var(--fb);font-weight:700;font-size:25px;letter-spacing:.09em;line-height:1;padding:9px 13px 10px;border-radius:5px;text-transform:uppercase}
.cover-text{position:absolute;left:64px;right:64px;bottom:205px;z-index:2;text-align:center}
h1{font-family:var(--fs);font-stretch:var(--fsw);font-weight:var(--fhw);line-height:1.12;letter-spacing:-.01em;text-wrap:balance;font-variant-numeric:lining-nums;text-shadow:0 2px 24px rgba(0,0,0,.35)}

/* Pied de page : sigle ou logo centré */
.foot{position:absolute;left:0;right:0;bottom:66px;display:flex;justify-content:center;z-index:3}
.wordmark{font-family:var(--fb);font-weight:700;letter-spacing:.3em;padding-left:.3em;line-height:1.25;text-align:center;text-transform:uppercase;font-size:26px}
.logo-img{height:58px}

/* Zones de texte des pages intérieures */
.zone{position:absolute;left:84px;right:84px;z-index:2;display:flex;flex-direction:column;align-items:flex-start}
.zone.over{top:430px;bottom:170px;justify-content:flex-end}
.zone.over h2,.zone.over p{text-shadow:0 1px 14px rgba(0,0,0,.45)}
.zone.mid{top:110px;bottom:170px;justify-content:center}
.zone.stat,.zone.bars{top:96px;bottom:170px}
.label{display:inline-block;background:var(--tag);color:#fff;font-family:var(--fb);font-weight:700;font-size:28px;letter-spacing:.1em;line-height:1;padding:10px 15px 11px;border-radius:6px;margin-bottom:34px;text-transform:uppercase}
h2{font-family:var(--fs);font-stretch:var(--fsw);font-weight:var(--fhw);font-size:60px;line-height:1.14;margin-bottom:28px;letter-spacing:-.01em;font-variant-numeric:lining-nums}
h2 b{font-weight:600}
p{font-size:42px;line-height:1.4;font-weight:400;margin-bottom:30px;color:#F2F3F7}
p b{font-weight:700;color:#fff}
p.short{font-size:38px}


/* Fond flou */
.ambient{position:absolute;inset:-40px;width:calc(100% + 80px);height:calc(100% + 80px);object-fit:cover;filter:blur(28px) saturate(1.15);opacity:.7}
.ambient-shade{position:absolute;inset:0;background:radial-gradient(60% 38% at 92% 100%,var(--glow) 0%,transparent 70%),linear-gradient(180deg,color-mix(in srgb,var(--bg) 86%,transparent) 0%,color-mix(in srgb,var(--bg) 78%,transparent) 50%,color-mix(in srgb,var(--bg) 90%,transparent) 100%)}
.ambient-shade.strong{background:linear-gradient(180deg,color-mix(in srgb,var(--bg) 92%,transparent),color-mix(in srgb,var(--bg) 86%,transparent))}

/* Gros chiffre / jauge */
.gauge-wrap{position:relative;width:840px;height:470px;margin:20px auto 0;align-self:center}
.gauge{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.g-end{fill:rgba(255,255,255,.6);font:600 30px var(--fb)}
.g-mark{fill:rgba(255,255,255,.75);font:700 30px var(--fb)}
.gauge-center{position:absolute;left:0;right:0;top:215px;text-align:center}
.big-wrap{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;align-self:stretch;text-align:center}
.big-value{font-family:var(--fs);font-stretch:var(--fsw);font-weight:800;font-size:180px;line-height:1;color:var(--pop);letter-spacing:-.03em;font-variant-numeric:lining-nums}
.big-value.in-gauge{font-size:150px}
.big-label{font-size:40px;font-weight:700;margin-top:14px;line-height:1.25}

/* Barres */
.bar-list{align-self:stretch;display:flex;flex-direction:column;gap:34px;margin-top:20px;flex:1;justify-content:center}
.bar-head{display:flex;justify-content:space-between;gap:24px;font-size:36px;font-weight:600;padding-bottom:14px;margin-bottom:16px;border-bottom:3px dashed rgba(255,255,255,.25)}
.bar-note{color:rgba(255,255,255,.7);white-space:nowrap}
.bar{height:76px;border-radius:12px;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:flex-end;padding:0 22px;min-width:max-content}
.bar span{font-family:var(--ft);font-weight:800;font-size:40px;white-space:nowrap}
.bar.hot{background:var(--pop);color:var(--popText)}
.bar-list.n5,.bar-list.n6{gap:22px}
.bar-list.n5 .bar,.bar-list.n6 .bar{height:60px}
.bar-list.n5 .bar-head,.bar-list.n6 .bar-head{font-size:32px;padding-bottom:8px;margin-bottom:10px}

/* Classement : une page par élément */
.shade-rank{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.25) 0%,rgba(0,0,0,0) 22%,rgba(0,0,0,.12) 42%,rgba(0,0,0,.7) 66%,rgba(0,0,0,.9) 100%)}
.rank-text{position:absolute;left:84px;right:84px;bottom:190px;z-index:2}
.rank-pos{display:inline-block;background:var(--pop);color:var(--popText);font-family:var(--ft);font-weight:800;font-size:64px;line-height:1;padding:14px 26px 16px;border-radius:14px;margin-bottom:24px}
h3{font-family:var(--fs);font-stretch:var(--fsw);font-weight:800;font-size:92px;line-height:1.04;letter-spacing:-.02em;margin-bottom:28px;font-variant-numeric:lining-nums}
.figs{display:flex;gap:18px;margin-bottom:26px;flex-wrap:wrap}
.fig{background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.22);backdrop-filter:blur(8px);border-radius:18px;padding:16px 24px;display:flex;flex-direction:column;min-width:200px;max-width:440px}
.fig b{font-family:var(--ft);font-size:50px;line-height:1.05;color:var(--pop)}
.fig span{font-size:27px;line-height:1.25;color:#E8EAF0;margin-top:6px}
.rank-p{font-size:36px;margin:0}

/* Dernière page : abonnement */
.shade-cta{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.66) 0%,rgba(0,0,0,.4) 26%,rgba(0,0,0,.12) 40%,rgba(0,0,0,.25) 55%,rgba(0,0,0,.6) 100%)}
.cta-head{position:absolute;left:60px;right:60px;top:130px;text-align:center;z-index:2;text-shadow:0 2px 24px rgba(0,0,0,.45)}
.cta-title{font-family:var(--fs);font-weight:800;font-size:82px;line-height:1.08;letter-spacing:-.02em;white-space:nowrap}
.cta-title::before{content:"🔔";margin-right:22px;font-size:.9em}
.cta-sub{margin-top:26px;font-family:var(--fs);font-weight:400;font-size:54px;line-height:1.2;letter-spacing:-.01em;text-wrap:balance}
.phone{position:absolute;left:50%;top:530px;width:640px;height:1000px;margin-left:-320px;background:#0b0b0d;border-radius:92px;padding:15px;z-index:2;box-shadow:0 40px 100px rgba(0,0,0,.6),inset 0 0 0 3px #2a2a2e}
.screen{height:100%;background:#fff;border-radius:78px;overflow:hidden;color:#0c0c0d;font-family:Inter,var(--fb)}
.ig-status{height:78px;display:flex;align-items:center;justify-content:space-between;padding:12px 46px 0 62px;font-size:29px}
.ig-status .island{width:178px;height:52px;border-radius:30px;background:#0b0b0d;margin-left:30px}
.ig-sys{display:flex;align-items:center;gap:9px}.ig-sys svg{height:21px;width:auto;fill:#0c0c0d;color:#0c0c0d}
.ig-top{height:82px;display:flex;align-items:center;gap:14px;padding:0 30px;font-size:33px}
.ig-top b{flex:1;font-weight:700;letter-spacing:-.01em}
.ig-ic{width:42px;height:42px;display:inline-flex}.ig-ic svg{width:100%;height:100%;fill:currentColor}.ig-ic.back{width:36px}
.ig-profile{height:150px;display:flex;align-items:center;gap:28px;padding:0 34px}
.ig-avatar{width:124px;height:124px;border-radius:50%;background:var(--av);display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;box-shadow:0 0 0 4px #fff,0 0 0 7px #e4e4e7}
.ig-avatar img{width:74%;height:auto}.ig-avatar span{color:#fff;font:900 43px Inter,var(--fs);letter-spacing:-.03em}
.ig-name{display:flex;flex-direction:column;gap:6px;min-width:0}.ig-name b{font-size:31px;font-weight:700;letter-spacing:-.01em}.ig-name span{font-size:27px;color:#737378}
.ig-bio{padding:4px 34px 0;font-size:25px;line-height:35px;overflow:hidden}
.ig-link{display:flex;align-items:center;gap:8px;color:#00376B;font-weight:600}.ig-link svg{width:26px;height:26px;flex:none}
.ig-btns{height:84px;display:flex;align-items:center;gap:12px;padding:0 30px}
.ig-btns span{height:62px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:27px;font-weight:600;background:#efeff1}
.ig-btns .follow{flex:1;background:#0095F6;color:#fff}.ig-btns .msg{flex:1}.ig-btns .add{width:62px}.ig-btns .add svg{width:30px;height:30px}
.ig-tabs{height:72px;display:flex;border-bottom:1px solid #e4e4e7;margin-top:6px}
.ig-tabs span{flex:1;display:flex;align-items:center;justify-content:center;color:#8e8e93}.ig-tabs span.on{color:#0c0c0d;box-shadow:inset 0 -3px 0 #0c0c0d}.ig-tabs svg{width:38px;height:38px}
.ig-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:3px}
.tile{position:relative;aspect-ratio:3/4;overflow:hidden;background:#e9e9ee}.tile img{width:100%;height:100%;object-fit:cover;display:block}
.tile-shade{position:absolute;inset:0;background:linear-gradient(180deg,transparent 40%,rgba(0,0,0,.85))}
.tile-tag{position:absolute;left:8px;top:8px;background:var(--tag);color:#fff;font:700 9px var(--fb);letter-spacing:.06em;padding:2px 4px;border-radius:2px;text-transform:uppercase}
.tile-t{position:absolute;left:8px;right:8px;bottom:14px;color:#fff;font:700 13px/1.15 var(--fs);text-align:center}
.hand{position:absolute;left:-118px;font-size:120px;line-height:1;z-index:3;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))}
</style></head><body>${slides}
<script>
// Le texte doit tenir dans sa zone : on réduit progressivement les polices si besoin.
function shrink(els,f){els.forEach(el=>{el.style.fontSize=(parseFloat(getComputedStyle(el).fontSize)*f)+'px'})}
function fit(){
  document.querySelectorAll('.zone').forEach(z=>{
    const over=()=>z.scrollHeight-z.clientHeight>2;
    for(let k=0;k<16&&over();k++){shrink(z.querySelectorAll('h2,p,.big-label,.bar-head'),.95);
      const g=z.querySelector('.gauge-wrap');if(g&&k>3){g.style.transform='scale('+(1-0.04*(k-3))+')';g.style.transformOrigin='top center';g.style.marginBottom=(-470*0.04*(k-3))+'px'}
      const bv=z.querySelector('.big-value:not(.in-gauge)');if(bv)shrink([bv],.95);}
  });
  document.querySelectorAll('.cover-text').forEach(c=>{const h=c.querySelector('h1');for(let k=0;k<14&&c.getBoundingClientRect().top-c.closest('.slide').getBoundingClientRect().top<640;k++)shrink([h],.94)});
  document.querySelectorAll('.rank-text').forEach(c=>{for(let k=0;k<12&&c.getBoundingClientRect().top-c.closest('.slide').getBoundingClientRect().top<420;k++)shrink(c.querySelectorAll('h3,.rank-p,.fig b,.fig span'),.94)});
  // Dernière page : « Abonne-toi à … » sur une seule ligne, le sous-titre au-dessus du téléphone.
  document.querySelectorAll('.k-cta').forEach(sl=>{const h=sl.querySelector('.cta-title'),sub=sl.querySelector('.cta-sub');if(!h)return;
    for(let k=0;k<12&&h.scrollWidth>h.clientWidth+2;k++)shrink([h],.95);
    const lim=sl.querySelector('.phone').getBoundingClientRect().top-24;for(let k=0;k<10&&sub.getBoundingClientRect().bottom>lim;k++)shrink([sub],.94)});
}
window.__fitDone=document.fonts.ready.then(fit);
</script>
</body></html>`;
}
