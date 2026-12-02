# 🎠 Carousels — Le média de l'investisseur (LMI) & 21m2

Tu donnes l'actu (un lien) ou le sujet, Claude fait le reste :

```
 Dashboard : « + Nouveau carousel »  ──►  Recherche + rédaction par Claude  ──►  Rendu (template)
   lien de l'actu ou sujet,                                                          │
   nombre de pages, compte, type                                                     ▼
                                       📱 Notification « Carousel prêt »  ◄──  Images JPG + PDF + légende
                                                     │
                                                     └──►  Dashboard « Prêts » : publier sur Instagram / Facebook
```

Il n'y a plus de collecte automatique d'actus : rien n'est proposé, c'est toi qui choisis les sujets.

| Exemple — LMI | Exemple — 21m2 |
|---|---|
| <img src="docs/exemples/investisseur/image-unique.jpg" width="200"> <img src="docs/exemples/investisseur/page-chiffre.jpg" width="200"> <img src="docs/exemples/investisseur/page-barres.jpg" width="200"> | <img src="docs/exemples/21m2/couverture.jpg" width="200"> <img src="docs/exemples/21m2/page-barres.jpg" width="200"> <img src="docs/exemples/21m2/page-chiffre.jpg" width="200"> |

### Mise en page (template `templates/story.mjs`)
- **Toutes les photos remplissent la page entière** (recadrées sur le sujet), avec un dégradé sombre en bas pour poser le texte.
- **Couverture** : **type du carousel en haut à gauche** (petite étiquette : BOURSE, CRYPTO, IMMOBILIER…), **accroche centrée** en bas en grandes lettres épaisses (police Poppins Bold, pour bien ressortir sur la photo), et le sigle **LMI** (ou le logo 21m2) en bas au centre. Plus de flèche.
- **Pages intérieures** : **aucune page de texte seul**, chaque page a une photo ou un graphique.
  - *photo* : photo plein cadre, avec l'étiquette, le titre et un texte court en bas ;
  - *chiffre* : un gros chiffre, en jauge si c'est un pourcentage (avec un repère de comparaison) ;
  - *barres* : comparaison de 2 à 6 éléments ;
  - *classement* : **une page par élément** (ville, pays, entreprise) avec sa photo plein cadre, son rang et ses chiffres clés.
- **Dernière page (abonnement)** : la photo de couverture en grand, « 🔔 Abonne-toi à LMI — pour ne rien louper de l'actualité », et un téléphone qui montre le profil Instagram du compte (bouton « S'abonner », bio, derniers posts avec ce post en premier). Textes et bio : `ctaSlide` dans `config/brands.json`. La question pour les commentaires est à la fin de la description du post.
- Si Claude est indisponible (crédit épuisé, clé invalide), rien n'est généré et une notification ⚠️ explique pourquoi.

## Comment ça marche au quotidien

1. Dans le dashboard, touche **+ Nouveau carousel** et remplis :
   - **Lien de l'actu** (facultatif) ;
   - **Sujet / consignes** : sans lien, décris le sujet (« la fortune de Bernard Arnault en 2026 ») ; avec un lien, l'angle à prendre (facultatif) ;
   - **Nombre de pages** : le nombre d'images du carousel, couverture et dernière page comprises (1 = une seule image, Auto = Claude choisit) ;
   - **Compte** (LMI ou 21m2) et **Type** affiché en haut à gauche (facultatif : sinon Claude le choisit).
2. Claude cherche les infos sur le web (l'article donné, puis d'autres sources), rédige le carousel et choisit les photos. La carte est dans l'onglet **En cours**.
3. 4 à 6 minutes plus tard, le carousel est dans **Prêts** (et une notification arrive) : les **images JPG (1080×1350)**, un **PDF** (pour LinkedIn) et la **description du post**.
4. Dans **Prêts** : « 🚀 Publier » (Instagram / Facebook, tout de suite ou programmé), « 📲 Enregistrer les images », « 📋 Copier » la description, ou « ↻ Refaire » (autre nombre de pages, autre type, consignes).

## 🎓 Apprentissage par captures d'écran

Dashboard → onglet **🎓 Apprentissage** → **📷 Ajouter des captures** : envoie des captures de posts que tu aimes (ou à éviter), par exemple des couvertures de médias concurrents, avec un mot sur ce qui te plaît.
- Claude analyse chaque capture : accroches (recopiées mot pour mot), structure, ton, choix des photos, mise en page.
- Puis il réunit toutes les leçons dans un **guide de style** (`data/style-guide.json`), visible dans l'onglet (« Ce que j'ai appris »).
- Ce guide est donné au rédacteur à **chaque nouveau carousel**, et ses consignes sur les photos servent au choix des images.
- Les remarques de mise en page (police, couleurs, placement) sont affichées mais **ne changent pas le template toutes seules** : elles servent à le faire évoluer avec Claude Code.
- Une capture se retire avec 🗑 ; le guide est alors refait sans elle.

Les captures sont enregistrées dans `data/inspirations/` (le dépôt est public : elles y sont visibles). Pour les envoyer **en pleine qualité**, donne au jeton GitHub du dashboard la permission **Contents : Read and write** ; sinon elles sont envoyées réduites (environ 600 à 900 px), ce qui suffit pour une couverture mais moins pour une grille de profil.

## Mise en route (≈ 10 minutes, une seule fois)

### 1. Fusionner ce code sur `main`
Les workflows planifiés et le dashboard tournent depuis la branche `main`.

### 2. Activer le dashboard (GitHub Pages)
*Settings → Pages → Build and deployment → Source : **GitHub Actions***. Lancez ensuite le workflow **Dashboard (GitHub Pages)** (onglet *Actions*). Le dashboard sera à :
`https://lemediadelinvestisseur.github.io/carousel/`

Sur iPhone : ouvrez-le dans Safari → Partager → **Sur l'écran d'accueil** pour l'avoir comme une appli.

### 3. Notifications sur le téléphone (ntfy)
1. Installez l'appli **ntfy** (App Store / Google Play).
2. Choisissez un nom de sujet **long et impossible à deviner** (ex. `carousel-lmi-7f3k9q2x`) — n'importe qui connaissant ce nom pourrait lire les notifications — puis abonnez-vous à ce sujet dans l'appli.
3. Dans GitHub : *Settings → Secrets and variables → Actions → New repository secret* : `NTFY_TOPIC` = votre nom de sujet.

### 4. Clé Claude (recherche + rédaction des carousels)
Créez une clé sur [console.anthropic.com](https://console.anthropic.com) puis ajoutez le secret `ANTHROPIC_API_KEY`.
Sans clé (ou sans crédit), rien n'est généré : une notification ⚠️ prévient tout de suite. Pense à surveiller ton crédit sur console.anthropic.com.

Modèle utilisé par défaut : `claude-opus-5-5` (modifiable via la variable `CLAUDE_MODEL`). Les éventuels refus du modèle sont automatiquement redirigés vers un modèle de secours (`fallbacks: "default"`), puis, en dernier recours, vers la version simplifiée.

### 5. Jeton GitHub pour créer des carousels depuis le téléphone
Le dashboard a besoin d'un jeton pour lancer la génération :
*github.com → Settings (de votre compte) → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token*
- *Repository access* : **Only select repositories → carousel**
- *Permissions* : **Actions : Read and write**, **Contents : Read-only** (ou **Read and write** pour envoyer les captures de l'onglet Apprentissage en pleine qualité)

Collez-le dans le dashboard (⚙︎ Réglages). Il est stocké uniquement dans le navigateur de votre téléphone.

### 6. Premier test
Dashboard → **+ Nouveau carousel** → colle le lien d'une actu, choisis le nombre de pages → **✨ Générer**. Le carousel arrive dans « Prêts » en 4 à 6 minutes.

Sans le dashboard : *Actions → Génération de carousel → Run workflow* (champs `url` ou `topic`, `pages`, `category`, `brand`).

## Publication automatique sur Instagram et Facebook

Dans le dashboard, onglet **Prêts** → **🚀 Publier** : choisis Instagram et/ou la Page Facebook, puis :
- **🕒 Programmer** : date et heure (raccourcis 8 h, 12 h 30, 18 h, 21 h). Une « horloge » qui tourne en permanence publie à l'heure prévue (à 1 minute près) ; la carte affiche « 🕒 Programmé … » avec un bouton **Annuler**. En cas d'échec, une notification te prévient.
- **🚀 Publier maintenant**.
- **🧪 Test** : tout est préparé chez Meta, rien n'est publié.

### Configuration (une fois par marque)
Prérequis : le compte Instagram est un **compte professionnel** relié à la **Page Facebook** de la marque, et tu es administrateur de la Page.

1. Sur [developers.facebook.com](https://developers.facebook.com) → **Mes apps** → **Créer une app** (type **Entreprise**). Nom : `Carousels LMI`.
2. **Outils → Explorateur de l'API Graph** : choisis ton app, puis **Obtenir un jeton d'accès utilisateur** avec les autorisations `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`, ainsi que `read_insights` et `instagram_manage_insights` (pour les statistiques de l'onglet 📊 Réseaux). Dans la fenêtre Facebook, sélectionne la Page et le compte Instagram.
3. Clique sur l'icône **ⓘ** du jeton → **Ouvrir dans l'outil de jeton d'accès** → **Prolonger le jeton d'accès**, et copie le jeton longue durée.
4. De retour dans l'explorateur, colle ce jeton et lance la requête `me/accounts?fields=name,access_token,instagram_business_account`. Copie l'`access_token` de la Page : c'est un jeton **sans expiration**.
5. GitHub → **Settings → Secrets and variables → Actions** → secret `META_PAGE_TOKEN_INVESTISSEUR` (et `META_PAGE_TOKEN_21M2` pour 21m2).
6. **Actions → Publication réseaux sociaux → Run workflow**, mode **connexion** : chaque marque doit afficher ✓ avec sa Page et son compte Instagram.

Si les posts Facebook n'apparaissent pas publiquement, passe l'app en mode **Live** (Paramètres de l'app → Général) avec comme politique de confidentialité : `https://lemediadelinvestisseur.github.io/carousel/confidentialite.html`.

### Photos Unsplash (recommandé)
Unsplash fournit des photos professionnelles gratuites, idéales pour les villes et les monuments. Crée un compte sur [unsplash.com/developers](https://unsplash.com/developers) → **New Application** → copie l'**Access Key** dans le secret GitHub `UNSPLASH_ACCESS_KEY`. Sans clé, les autres sources d'images sont utilisées.

## 📊 Réseaux : statistiques YouTube, Instagram, Facebook et X

Dans le dashboard, le bouton **📊 Réseaux** en haut ouvre les statistiques de tes comptes, connectés directement aux API officielles (rien à exporter) :

- **🌐 Vue d'ensemble** : tous tes réseaux et tes 2 marques d'un coup d'œil (abonnés, progression sur 28 jours, vues), avec **↻ Tout actualiser** et **🧠 Analyse de la semaine**.
- **▶️ YouTube**, **📸 Instagram**, **📘 Facebook**, **𝕏 X** (choix de la marque : LMI / 21m2) :
  - **chiffres clés** sur 7 j, 28 j, 90 j ou 12 mois, comparés à la période précédente (YouTube : vues, heures de visionnage, abonnés gagnés, durée moyenne regardée, j'aime, commentaires, partages ; Instagram : vues, comptes touchés, interactions, nouveaux abonnés, visites du profil, enregistrements ; Facebook : vues, personnes touchées, interactions, nouveaux abonnés ; X : impressions, interactions, taux d'engagement) ;
  - **courbes** (vues, portée, abonnés…) avec tes meilleurs contenus repérés dessus ;
  - **classement** de tes vidéos / posts (vues, % regardé, abonnés gagnés, enregistrements, partages…), sur la période ou depuis toujours. Les carousels publiés depuis le dashboard sont reconnus (🎠 + leur type) ;
  - **détail** : d'où viennent les vues YouTube (recherche, suggestions, Shorts…), Shorts ou vidéos, abonnés ou non, pays, âge, genre, appareils ; et pour chaque réseau, ce qui marche par format, par jour et par heure de publication ;
  - **🧠 analyse par Claude** : ce qui marche, ce qu'il faut éviter, les formats, quand publier, et les actions à faire cette semaine.

Les chiffres sont relevés **chaque matin vers 6 h** (workflow **Statistiques réseaux**) ou à la demande (**↻ Actualiser**, résultat en 1 à 3 minutes). **Chaque lundi**, Claude refait l'analyse et une notification te prévient. Si un compte qui marchait tombe en panne (jeton expiré…), une notification ⚠️ te le dit. Résultats : `data/stats/<réseau>.json`.

### ▶️ YouTube (≈ 10 minutes, une seule fois)
1. Sur [console.cloud.google.com](https://console.cloud.google.com) : crée un projet `Carousels`, puis **API et services → Bibliothèque** : active **YouTube Data API v3** et **YouTube Analytics API**.
2. **Écran de consentement OAuth** (Google Auth Platform) : type **Externe**, nom `Carousels LMI`, ton e-mail. Puis **Audience → Publier l'application** : en mode « Test », Google coupe l'accès au bout de 7 jours. (Avec un compte Google Workspace, le type **Interne** évite tout ça.)
3. **Identifiants → Créer des identifiants → ID client OAuth**, type **Application Web**. Dans **URI de redirection autorisés**, ajoute exactement l'adresse du dashboard : `https://lemediadelinvestisseur.github.io/carousel/`
4. GitHub → **Settings → Secrets and variables → Actions** : secrets `YOUTUBE_CLIENT_ID` et `YOUTUBE_CLIENT_SECRET`.
5. Dashboard → 📊 Réseaux → ▶️ YouTube → **↻ Vérifier**, puis **🔌 Connecter la chaîne** (une fois par marque). Choisis le compte Google de la chaîne (ou son compte de marque). Google affiche « Google n'a pas validé cette application » : **Paramètres avancés → Accéder à Carousels LMI** (c'est ta propre app), puis coche les 2 accès (lecture seule).

L'accès est en **lecture seule**. Le jeton longue durée de la chaîne est enregistré **chiffré** dans `data/stats/youtube.json` : il n'est lisible qu'avec le secret `YOUTUBE_CLIENT_SECRET`. Sur iPhone, si la connexion ne revient pas dans l'appli de l'écran d'accueil, ouvre le dashboard dans Safari le temps de connecter la chaîne.
Les chiffres d'Analytics arrivent avec 2 à 3 jours de retard (comme dans YouTube Studio). Les revenus ne sont pas relevés (le dépôt est public).

### 📸 Instagram et 📘 Facebook
Même jeton que pour la publication (`META_PAGE_TOKEN_INVESTISSEUR` / `META_PAGE_TOKEN_21M2`), mais il lui faut **en plus** les autorisations `read_insights` (statistiques de la Page) et `instagram_manage_insights` (statistiques Instagram). Regénère-le en suivant les étapes 2 à 5 de la configuration Meta ci-dessus en cochant aussi ces 2 autorisations, remplace le secret, puis **↻ Vérifier** dans le dashboard.
Meta ne garde que 90 jours d'historique : les courbes s'allongent ensuite d'elles-mêmes à chaque relevé. Meta retire régulièrement des métriques (ex. « impressions » remplacées par « vues ») : le relevé s'adapte et saute celles qui ne sont plus disponibles.

### 𝕏 X (Twitter)
⚠️ L'API de X est **payante** : paiement à l'usage, avec des crédits prépayés (≈ 0,005 $ par post lu, 0,01 $ par profil). Un relevé par jour de 30 posts coûte **environ 5 $ par mois** par compte.
1. Sur [console.x.com](https://console.x.com) : crée une app et achète quelques crédits.
2. **Keys and tokens → Bearer Token** → secret GitHub `X_BEARER_TOKEN` (un seul pour toutes les marques).
3. Dashboard → 📊 Réseaux → 𝕏 X → **🔌 Connecter mon compte X** et indique ton @.

Le relevé lit les chiffres publics : abonnés, et pour tes derniers posts, impressions, j'aime, reposts, réponses, citations et signets. La courbe des abonnés démarre au premier relevé. Variable GitHub `X_MAX_POSTS` (défaut 30) : nombre de posts relus à chaque relevé.

> ⚠️ Le dépôt est public : les statistiques relevées (chiffres des vidéos et des posts, répartitions par pays, âge…) y sont enregistrées et donc visibles. Aucun revenu n'est relevé.

## LinkedIn : statistiques de ton profil perso (projet séparé)

Dans le dashboard, le bouton **💼 LinkedIn** en haut n'affiche plus que les **statistiques** de ton profil. Les onglets de memes (Propositions, En cours, Programmés…) et les propositions automatiques du matin ont été retirés. La rédaction de posts sera reconstruite à partir de ces statistiques : le code de rédaction et de publication reste dans `scripts/linkedin.mjs` et `scripts/lib/memes.mjs`.

### Configuration LinkedIn (une fois)
1. Sur [developers.linkedin.com](https://developers.linkedin.com) → **My apps** → **Create app** : nom `Memes LinkedIn`, Page LinkedIn associée = l'une de tes Pages, logo au choix.
2. Onglet **Products** : demande **Share on LinkedIn** et **Sign In with LinkedIn using OpenID Connect**. Les deux sont accordés tout de suite.
3. **Docs and tools → OAuth Token Tools → Create token**, avec les autorisations `openid`, `profile` et `w_member_social`.
4. GitHub → **Settings → Secrets and variables → Actions** → secret `LINKEDIN_TOKEN`.
5. Dashboard → 💼 LinkedIn → **🔌 Vérifier la connexion** : ton nom doit s'afficher.

Le jeton expire au bout de **60 jours**. En cas d'erreur 401, génère-en un nouveau et remplace le secret.

### Statistiques LinkedIn : apprendre de ce qui marche
Dashboard → **💼 LinkedIn**.

Le jeton de publication (`w_member_social`) **ne peut pas lire les statistiques** d'un profil perso. On utilise donc l'export officiel de LinkedIn :
1. Sur linkedin.com : **ton profil → Analytics → Exporter**, période **365 jours**. Tu obtiens un seul fichier `AggregateAnalytics_….xlsx` (découverte, interactions par jour, posts, abonnés, démographie).
2. Dashboard → 💼 LinkedIn → **📥 Importer l'export** et choisir ce fichier. À refaire environ une fois par mois : les imports s'additionnent.

Le dashboard affiche ensuite, pour la **période choisie** (raccourcis 30 j, 90 j, 6 mois, 12 mois, ou deux dates au choix) :
- les **chiffres clés** et leur **croissance** par rapport à la période précédente de même durée (impressions, interactions, taux d'engagement, nouveaux abonnés) ;
- les **courbes** par **jour, semaine ou mois** (semaines du lundi au dimanche, mois civils ; une semaine ou un mois incomplet est en pointillés), avec tes 5 posts les plus vus repérés sur la courbe. En **échelle ajustée** (par défaut), les pics hors norme sont coupés en haut du graphique avec leur vraie valeur, pour que les variations habituelles restent visibles ; **échelle complète** pour tout voir à l'échelle réelle ;
- le tableau **semaine par semaine** (ou mois par mois, jour par jour) avec l'évolution d'une ligne à l'autre ;
- le **classement des posts** publiés sur la période, par impressions, interactions ou taux d'engagement.

Les nouveaux abonnés sont le chiffre de LinkedIn, qui ne déduit pas les désabonnements.

Le workflow **LinkedIn (statistiques)** lit le fichier (posts, impressions, engagements, abonnés, démographie), retrouve l'heure exacte de chaque post grâce à son identifiant, essaie de récupérer le texte des posts publics, puis **Claude analyse** ce qui marche (accroches, longueur, format de meme, jours et heures). Résultats : `data/linkedin-stats.json` et `data/linkedin-insights.json`. Les **règles de rédaction** et tes **meilleurs posts** sont ensuite donnés automatiquement à Claude à chaque nouveau meme. Une nouvelle analyse tourne aussi chaque lundi matin.

**Relevé automatique par l'API (facultatif).** LinkedIn propose l'API « Member Post Analytics » (produit **Community Management API**, autorisations `r_member_postAnalytics` et `r_member_profileAnalytics`), accordée sur dossier. Si LinkedIn te l'accorde, crée un jeton avec ces autorisations et ajoute-le dans le secret `LINKEDIN_STATS_TOKEN` : les memes publiés depuis le dashboard et le nombre d'abonnés seront relevés chaque semaine sans export.

> ⚠️ Le dépôt est public : les statistiques importées (chiffres des posts, démographie agrégée) y sont enregistrées et donc visibles.

## Personnaliser

| Quoi | Où |
|---|---|
| Couleurs, polices, ton éditorial, phrase d'appel à l'action | `config/brands.json` |
| Sigle en bas des images (« LMI ») | `config/brands.json` → `wordmark` (21m2 : son logo, `logo`) |
| Types proposés en haut à gauche (Bourse, Crypto…) | `config/brands.json` → `categories` (et la liste `CATS` de `dashboard/index.html`) |
| Mise en page des slides | `templates/story.mjs` (couleurs par compte : `theme.tag` pour l'étiquette, `theme.pop`, `theme.storyBg` ; police des titres : `theme.headFont` et `theme.headWeight`, Poppins 700 par défaut) |
| Consignes de rédaction données à Claude | `scripts/lib/writer.mjs` (+ le guide appris des captures : `data/style-guide.json`, consignes d'analyse dans `scripts/lib/learn.mjs`) |
| Memes LinkedIn : profil, sujets, style | `config/linkedin.json` (consignes détaillées : `scripts/lib/memes.mjs`) |
| Lecture de l'export LinkedIn, consignes d'analyse | `scripts/lib/linkedin-stats.mjs` |

Dans les textes des pages intérieures, `**mot**` met le mot en gras (jamais sur la couverture).

## En local

```bash
npm install
npx playwright install chromium
npm run demo                 # génère un carousel d'exemple dans carousels/
node scripts/generate.mjs --url https://... --pages 7               # à partir d'un article, 7 images
node scripts/generate.mjs --topic "Le sujet" --pages 1 --category Bourse   # à partir d'un sujet, image unique
node scripts/generate.mjs --id <id> --pages 5                       # refaire un carousel existant
```

## Organisation du dépôt

```
config/          brands.json (identité des 2 comptes)
scripts/         generate.mjs, publish-social.mjs, scheduler.mjs, social-stats.mjs, publish.sh + lib/ (lecture d'articles, rédaction, rendu, notifications, statistiques youtube / meta-stats / x)
templates/       story.mjs (template HTML des slides), demo.json
dashboard/       index.html (dashboard mobile, publié sur GitHub Pages)
data/news.json   les carousels demandés et leur statut (mis à jour par les workflows)
data/inspirations/  les captures envoyées pour l'apprentissage (+ leur analyse) ; data/style-guide.json : le guide appris
data/stats/      statistiques YouTube, Instagram, Facebook et X (onglet 📊 Réseaux)
carousels/       les carousels générés : AAAA-MM-JJ/<compte>-<titre>-<id>/
```

> ⚠️ Le dépôt est **public** : les sujets demandés et les carousels générés sont visibles par tous. Les clés (Claude, ntfy, jeton GitHub) restent privées.
