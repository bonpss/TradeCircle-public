# TradeCircle — Tracle

Application privée qui permet à un petit cercle d'amis de partager leurs
portefeuilles (actions, ETF, crypto) et leurs watchlists, de suivre la
performance de chacun et celle du cercle, et de repérer ensemble les titres
qui passent sous leur prix cible.

- **Production :** <https://trade-circle-alpha.vercel.app> (auto-deploy Vercel sur push `main`)
- **Repo :** `github.com/bonpss/TradeCircle` (privé)
- Specs historiques et notes d'implémentation internes : omises de ce miroir public.

> Dans l'interface, l'app s'affiche sous le nom « Tracle ».

---

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Stack](#stack)
3. [Architecture](#architecture)
4. [Modèle de données](#modèle-de-données)
5. [Données de marché, devises et performance](#données-de-marché-devises-et-performance)
6. [Variables d'environnement](#variables-denvironnement)
7. [Démarrage local](#démarrage-local)
8. [Scripts npm](#scripts-npm)
9. [Référentiel de tickers (seed)](#référentiel-de-tickers-seed)
10. [Workflow de contribution](#workflow-de-contribution)
11. [Déploiement](#déploiement)
12. [Limites connues et roadmap](#limites-connues-et-roadmap)

---

## Fonctionnalités

Toutes les pages (sauf `/auth/*`) exigent une session : le proxy Next.js
(`src/proxy.ts`) redirige vers `/auth/login` sinon, et renvoie un utilisateur
connecté qui visite `/auth/*` vers `/home`. `/` redirige vers `/home` (page
d'accueil après connexion, inscription et onboarding).

### Navigation

« Dashboard » (`/home`), « Portefeuille » (`/portefeuille`), « Watchlist »,
« Membres » (`/members`, avec badge du nombre d'invitations reçues en attente).
Sur desktop (≥ `md`) ces liens sont dans le header ; sur mobile, dans une
**barre d'onglets fixe en bas d'écran** (respecte la safe area iOS). L'onglet
actif est mis en évidence : `/contacts/*` active « Membres », `/portfolios`
active « Dashboard » (on y arrive depuis `/home`). Le header garde le logo,
l'avatar (pseudo masqué sur mobile), le sélecteur de thème (clair / sombre /
système), les réglages et la déconnexion.

Anciennes URLs redirigées en permanence (308, `redirects()` dans
`next.config.ts`) : `/dashboard` → `/portefeuille`,
`/dashboard/contacts/:id` → `/contacts/:id`.

### `/home` — Dashboard du cercle

- **Vue d'ensemble des portefeuilles** : une carte par membre (toi + membres
  acceptés) avec valeur totale (convertie dans ta devise, ou « Masqué » si le
  membre n'affiche pas ses montants), performance globale sur PRU et
  sparkline de valeur sur 1 mois. Lien vers `/portfolios`.
- **Transactions récentes** : les 25 derniers achats du cercle, triés par
  date d'exécution (`trade_date`, puis `created_at`), regroupés par membre et
  par jour (un en-tête avatar + pseudo + date, puis une ligne compacte par
  ordre : ticker · Achat · prix en devise native). Date relative au jour près (« aujourd'hui », « hier »,
  « il y a N jours », puis « 12 sept. »). Les quantités ne sont pas affichées.
  Les ordres d'une position supprimée (`position_id` null) sont exclus.
- **Entreprises en zone d'achat** : classement des titres présents dans les
  watchlists du cercle dont le cours actuel est **sous la moyenne des prix
  cibles** des membres qui le suivent. Tri par décote décroissante, top 8,
  nombre de membres qui suivent le titre.
- **Performance du cercle** : performance agrégée (TWR, **en % uniquement**)
  avec sélecteur de période 1D / 1W / 1M / 3M / YTD / 1Y / ALL.

### `/portefeuille` — Mon portefeuille

- Bloc performance : valeur totale actuelle (devise d'affichage), performance
  TWR sur la période choisie, graphique **portefeuille vs S&P 500** (`^GSPC`)
  sur 1D / 1W / 1M / 3M / YTD / 1Y / ALL.
- Camembert « Poids des positions » (7 premières + « Autres »).
- Tableau des positions triable : ticker/nom/ISIN, PRU et cours actuel en
  **devise native**, performance %, quantité, valeur et poids (en devise d'affichage).
- Clic sur une ligne → fenêtre avec **graphique historique du titre** et
  onglet **Achats** : liste des ordres d'achat, modifiables (date, quantité,
  prix). Le PRU, la quantité et la date d'entrée de la position sont alors
  recalculés depuis les ordres.
- Ajout de position (ticker/nom/ISIN via autocomplete, prix d'entrée en devise
  de cotation, quantité obligatoire et décimale, date). Si le ticker est déjà
  détenu (même ISIN ou ISIN inconnu), l'achat est **fusionné** : PRU pondéré,
  date d'entrée = la plus ancienne.
  Chaque achat est aussi journalisé dans `transactions`.
- Édition (ticker, nom, ISIN) et suppression d'une position.
- **Demande d'avis** sur une position : choix d'un ou plusieurs contacts
  acceptés, puis lien `/avis/<id>` généré à envoyer **soi-même** (partage
  natif, copie du lien, WhatsApp — aucun envoi automatique par le serveur).
  Section « Mes demandes d'avis » : statut par destinataire, réponse (garde /
  renforce / vend partiellement / vend totalement) + mot optionnel (280
  caractères) une fois reçue, suppression d'une demande (réponses incluses).

### `/avis/[requestId]` — Répondre à une demande d'avis

Accessible uniquement par le destinataire désigné de la demande (sinon 404,
y compris pour un simple curieux qui devine un id valide). Affiche qui
demande son avis et sur quel ticker, avec le poids dans le portefeuille et la
performance sur PRU du propriétaire (mêmes règles de visibilité que
`/contacts/[id]`, PRU masqué si le propriétaire désactive `show_amounts`).
Réponse **unique et définitive** : garde / renforce / vend partiellement /
vend totalement, avec un mot optionnel (280 caractères max) ; une fois
envoyée, elle n'est plus modifiable.

### `/contacts/[id]` — Portefeuille d'un membre

Accessible uniquement si la relation est `accepted` (sinon 404). Onglets
**Portefeuille** (même vue en lecture seule ; quantités, valeurs et poids
masqués si le membre a désactivé `show_amounts`, la performance % reste
visible) et **Watchlist** du membre.

### `/portfolios` — Tous les portefeuilles

Tableau des membres du cercle : valeur totale (ou « Masqué »), performance
globale sur PRU, nombre de positions. Clic → portefeuille du membre.

### `/watchlist`

- Ajout d'un titre avec prix cible optionnel (devise native), édition, suppression.
- Colonnes : cible, cours actuel, **écart** (vert = sous la cible / zone
  d'achat, rouge = au-dessus). Tri par colonne (l'écart est trié en signé :
  plus forte décote d'abord), recherche par ticker / nom / ISIN.
- Clic sur le nom → graphique historique du titre.
- La watchlist est visible par les membres acceptés du cercle.

### `/members` — Membres

- Liste des membres acceptés (voir le portefeuille, retirer le membre —
  suppression des deux côtés via la RPC `remove_contact`).
- **Lien d'invitation personnel** (`/auth/signup?invite=<jeton>`) à copier,
  avec un bouton « Régénérer le lien » qui révoque l'ancien.
- Invitation d'un **membre existant** par email ou pseudo exact (RPC
  `invite_member`, il doit déjà avoir un compte).
- Invitations reçues (accepter → RPC `accept_invite`, relation miroir créée ;
  refuser → la ligne est supprimée, l'invitant peut réinviter) et invitations
  envoyées (en attente).

### `/settings` — Réglages

- Pseudo (unique), devise d'affichage (EUR, USD, GBP, CAD, CHF, JPY, AUD, NZD,
  SGD, HKD), visibilité des montants pour les membres du cercle (`show_amounts`).
- **Import Excel (`.xlsx`)** d'achats : glisser-déposer, 100 lignes max.
  Colonnes reconnues (en-têtes insensibles à la casse et aux accents) :
  `date` (JJ/MM/AAAA ou AAAA-MM-JJ), `isin` et/ou `ticker`/`symbole` et/ou
  `nom`/`action`, `pru`/`prix`/`prix de revient`, `qte`/`quantité`.
  Les titres sont résolus côté serveur (Yahoo / OpenFIGI), puis affichés dans
  une **prévisualisation éditable** avant import. Chaque ligne passe par la même
  logique que l'ajout manuel (fusion par ticker/ISIN, journalisation avec la
  date d'achat réelle dans `transactions.trade_date`).

### Inscription sur invitation uniquement

Il n'y a pas d'inscription publique : `/auth/signup` sans paramètre affiche
« Inscription sur invitation », sans formulaire. Avec `?invite=<jeton>`, la
page valide le lien via la RPC `get_invite_info` (seule RPC accessible en
`anon` : renvoie uniquement le pseudo de l'inviteur pour un jeton actif) puis
affiche le formulaire (pseudo, email, mot de passe ≥ 6 caractères). L'app
n'envoie aucun email d'invitation : chaque membre partage son lien lui-même.

Les jetons (`invite_links`, migration 0027) sont aléatoires, un seul actif par
membre, révocables (« Régénérer le lien »). À la création du compte, le trigger
`handle_new_user()` **refuse l'inscription** si `invite_token` (métadonnées du
signUp) n'est pas un jeton actif — verrou en base, y compris pour un appel
direct à l'API Auth. Sinon il crée le profil, **connecte automatiquement** le
nouveau membre et son inviteur (deux lignes `members` en `accepted`) et trace
l'inviteur dans `invite_redemptions`. Pas de limite du nombre de comptes créés
avec un même lien tant qu'il n'est pas régénéré.

### Onboarding (`/onboarding`)

Si l'inscription ouvre directement une session (confirmation email
désactivée), l'utilisateur arrive sur un onboarding : ajout optionnel d'une
première position, puis **suggestions de « membres en commun »** (membres acceptés
de l'inviteur, via `get_mutual_friend_suggestions()` calculée depuis
`invite_redemptions`) à inviter en un clic
(`invite_contact_by_id`). Si la confirmation email est active, l'utilisateur
voit « Vérifie ta boîte mail » et ne passe pas par l'onboarding.

### Emails de confirmation (Supabase)

Si la confirmation d'email est activée sur le projet, elle utilise le service
email par défaut de Supabase, limité à quelques emails par heure — suffisant en
usage normal, insuffisant pour tester plusieurs inscriptions d'affilée. Pour
la prod, configurer un SMTP (Resend, etc.) dans Supabase → Authentication → Settings.

---

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions, `src/proxy.ts`) + React 19 + TypeScript
- **Tailwind CSS 4** + **shadcn/ui** sur **Base UI** (`@base-ui/react`), `lucide-react`, `sonner` (toasts), `next-themes`
- **Supabase** : Postgres + RLS + Auth (`@supabase/ssr`, `@supabase/supabase-js`)
- Graphiques en **SVG maison** (pas de librairie de charts)
- Tests : `node:test` exécuté via `tsx`
- Hébergement : **Vercel**

> ⚠️ Next.js 16 a des changements cassants (ex. `middleware.ts` → `proxy.ts`).

---

## Architecture

```text
src/
├── proxy.ts                     # Garde d'auth (redirections login/home)
├── app/
│   ├── page.tsx                 # → redirect /home
│   ├── auth/login, auth/signup  # Pages publiques (client components)
│   ├── onboarding/              # Onboarding post-inscription
│   ├── (app)/                   # Pages authentifiées (layout + header)
│   │   ├── home/                # Dashboard du cercle
│   │   ├── portefeuille/        # Mon portefeuille
│   │   ├── contacts/[id]/       # Portefeuille d'un membre
│   │   ├── portfolios/  watchlist/  members/  settings/
│   └── api/
│       ├── prices/[ticker]      # Cotation (GET, authentifié)
│       ├── history/[ticker]     # Historique d'un titre (?range=)
│       ├── portfolio-history    # Historique TWR d'un portefeuille (?owner=&range=)
│       └── circle-history       # Historique TWR agrégé du cercle (?range=)
├── components/                  # Composants UI (ui/ = primitives shadcn/Base UI ;
│                                #   header + nav-links = navigation desktop / onglets mobile)
├── hooks/use-debounce.ts
└── lib/
    ├── actions/                 # Server Actions : auth, contacts, imports,
    │                            #   onboarding, positions, settings, tickers, watchlist
    ├── supabase/                # Clients browser / server / proxy
    ├── data.ts                  # Lectures serveur (positions, watchlist, contacts, feed, stats cercle)
    ├── prices.ts                # Yahoo (quote/search/history), OpenFIGI, Data Cache 15 min
    ├── fx.ts                    # Taux de change Frankfurter (courants + historiques)
    ├── currency.ts              # Devises d'affichage, GBp/GBX, conversion
    ├── history-core.ts          # Plages, TWR, agrégation cercle (fonctions pures, testées)
    ├── portfolio-history.ts     # Reconstruction de la valeur d'un portefeuille dans le temps
    ├── portfolio-calculations.ts# Conversion, écart watchlist, classement zone d'achat
    ├── market-data-core.ts      # Parsing Yahoo, validation ISIN (pur, testé)
    ├── feed.ts                  # Regroupement du fil de transactions (pur, testé)
    └── market-data.test.ts      # Tests unitaires
scripts/seed-tickers.ts          # Seed du référentiel public.tickers
supabase/migrations/             # Schéma SQL (0001 → 0029)
```

Toutes les lectures/écritures passent par le client Supabase **de
l'utilisateur** (clé anon + cookies de session) : c'est la RLS qui fait
respecter les droits. La clé `service_role` n'est utilisée que par le script de seed.

---

## Modèle de données

Tables (`public`) :

| Table | Rôle | RLS (résumé) |
| --- | --- | --- |
| `profiles` | 1:1 avec `auth.users` : `email`, `username` (uniques), `show_amounts`, `currency` | Lecture : tout utilisateur authentifié. Écriture : soi-même |
| `positions` | État courant d'une ligne : `ticker`, `isin`, `name`, `currency`, `entry_price` (PRU), `quantity` (numeric, **obligatoire**, > 0, migration 0022), `entry_date` | Propriétaire : tout. Contacts acceptés : lecture via RPC (`get_contact_position_metrics`, `get_positions_for_history`), pas de policy SELECT ouverte depuis 0021 |
| `transactions` | Journal des ordres : `position_id`, `price`, `quantity`, `kind` (`buy`/`sell`), `trade_date`, `created_at` | Propriétaire : tout. Contacts acceptés : lecture via RPC (`get_circle_transaction_feed`, `get_transactions_for_history`), pas de policy SELECT ouverte depuis 0021 |
| `watchlist` | `ticker`, `isin`, `name`, `currency`, `entry_price` (= prix cible, nullable), `note` (thèse libre, migration 0023) | Propriétaire : tout. Contacts acceptés : lecture via RPC `get_contacts_watchlist` |
| `members` | Relation orientée `user_id → contact_id`, `status` (`invited`/`accepted`/`blocked`) ; une relation acceptée existe **dans les deux sens** | Lecture : si on est l'une des deux parties. Insert : `user_id = soi`. Delete : ses propres lignes, ou une invitation reçue encore `invited` |
| `tickers` | Référentiel local (symbole, nom, bourse, + `isin`/`currency`/`quote_type`) | Lecture seule (authentifiés) ; écrit par le seed (service_role) |
| `price_cache` | Ancienne cotation par ticker (`price`, `currency`, `name`, `updated_at`), plus alimentée : simple repli si Yahoo échoue | Lecture seule (authentifiés) ; aucune écriture depuis l'app (0016) |
| `contact_signals` | Signal (`strengthen`/`sell`) envoyé par un contact accepté sur un titre, avec `read_at` | Émission : contact accepté de `recipient_id` uniquement. Lecture/marquage lu : `recipient_id` uniquement |
| `watchlist_endorsements` | « Je partage cet avis » (toggle) sur la note d'une ligne de watchlist (migration 0023) | Insert/delete : soi-même, sur une note qu'on peut lire. Lecture directe : sa propre ligne uniquement ; le total passe par la RPC `get_watchlist_endorsement_count` |
| `advice_requests` | Demande d'avis d'un propriétaire sur une de ses positions, vers un ou plusieurs contacts acceptés (migration 0025) | Insert/lecture : le demandeur (`requester_id`). Lecture minimale aussi pour un destinataire désigné. Delete : le demandeur (0029) |
| `advice_request_recipients` | Un destinataire d'une demande d'avis + sa réponse (`hold`/`strengthen`/`sell_partial`/`sell_all`, migration 0026) et note optionnelle | Lecture : le demandeur (toutes les lignes) ou le destinataire (sa propre ligne uniquement). Update : le destinataire, une seule fois (`pending` → `responded`) |

`positions`/`transactions`/`watchlist` n'ont plus de policy RLS SELECT pour
les contacts acceptés depuis la migration 0021 (fuite corrigée : ces
policies exposaient toutes les colonnes, dont `quantity`/`entry_price`/
`price`, via un appel direct à l'API REST). La lecture par un contact passe
désormais exclusivement par des RPC `SECURITY DEFINER` qui choisissent
précisément les colonnes renvoyées (et, pour l'historique, mettent les
quantités à l'échelle si `show_amounts` est désactivé, migration 0028).

« Contact accepté » est évalué par `private.is_accepted_contact(viewer, owner)`
(SECURITY DEFINER, dans un schéma non exposé par l'API).

Fonctions / RPC : `handle_new_user` (trigger sur `auth.users`), `set_updated_at`
(triggers), `remove_contact`, `search_tickers`, `get_invite_info`,
`get_my_invite_link`, `regenerate_invite_link`, `accept_invite`, `invite_member`,
`get_mutual_friend_suggestions`, `invite_contact_by_id`,
`get_pending_invite_count`, `record_position_buy`,
`recalculate_position_from_transactions`, `record_position_transaction`,
`mutate_position_transaction`, `check_trade_date` (trigger),
`get_contact_position_metrics`, `get_contacts_watchlist`,
`get_circle_transaction_feed`, `get_positions_for_history`,
`get_transactions_for_history`, `get_watchlist_endorsement_count`.

### Migrations

Toutes appliquées sur le projet Supabase `club-investisseurs` (eu-west-3).

| # | Contenu |
| --- | --- |
| 0001 | Schéma initial : `profiles`, `positions`, `watchlist`, `members`, triggers, RLS |
| 0002 | `search_path` figé, `is_accepted_contact` déplacée dans le schéma `private` |
| 0003 | Révocation de l'EXECUTE `PUBLIC` sur les fonctions de trigger |
| 0004 | RPC `remove_contact` (suppression mutuelle d'un contact) |
| 0005 | Table `tickers` (+ `pg_trgm`) et RPC `search_tickers` |
| 0006 | Signup par lien : `get_referrer_username`, `handle_new_user` crée le contact mutuel |
| 0007 | Watchlist lisible par les contacts acceptés |
| 0008 | Onboarding : `get_mutual_friend_suggestions`, `invite_contact_by_id` |
| 0009 | `isin`/`name`/`currency` sur positions/watchlist/tickers, quantités décimales, recherche par ISIN |
| 0010 | Table `transactions` (journal des achats) |
| 0011 | `get_circle_top_holdings`, `get_pending_invite_count` (badge d'invitations) |
| 0012 | Refus d'invitation = suppression (policy delete pour le destinataire) |
| 0013 | Table `price_cache` partagée (remplace le cache mémoire) |
| 0014 | `transactions.trade_date` (date d'exécution réelle, backfill) |
| 0015 | Backfill d'un ordre d'achat synthétique pour les positions antérieures au journal |
| 0016 | `price_cache` en lecture seule (suppression des policies insert/update, revoke) |
| 0017 | Suppression de la RPC inutilisée `get_circle_top_holdings` |
| 0018 | RPC transactionnelles pour les ordres : `record_position_buy` (achat avec fusion pondérée), `recalculate_position_from_transactions`, `record_position_transaction` (achat/vente), `mutate_position_transaction` (édition/suppression d'un ordre) — tout recalcul de position passe désormais par ces fonctions plutôt que par des écritures directes |
| 0019 | Garde-fou en base sur les dates d'ordre (`entry_date`/`trade_date`) : rejette une date future (+1 jour de tolérance fuseau) ou antérieure à 1970-01-01, en défense en profondeur de la validation déjà faite côté serveur |
| 0020 | Table `contact_signals` : signaux `strengthen`/`sell` envoyés par un contact accepté sur un titre, lus/marqués lus par le destinataire uniquement |
| 0021 | Correctif de sécurité : suppression des policies RLS ouvertes « contacts acceptés peuvent lire positions/transactions/watchlist » (elles exposaient `quantity`/`entry_price` via l'API REST directe, indépendamment de `show_amounts`) ; remplacées par les RPC `get_contact_position_metrics`, `get_contacts_watchlist`, `get_circle_transaction_feed` qui contrôlent précisément les colonnes exposées à un contact |
| 0022 | `positions.quantity` devient `NOT NULL` (+ `CHECK (quantity > 0)`) ; `record_position_buy`/`record_position_transaction` exigent désormais une quantité strictement positive, `recalculate_position_from_transactions` lève une exception explicite si une transaction historique a une quantité inconnue au lieu de nullifier la position |
| 0023 | Note/thèse libre sur une ligne de watchlist (`watchlist.note`, lien Drive collé en texte simple) et endorsements (« Je partage cet avis ») via `watchlist_endorsements` ; le total d'endorsements n'est révélé par `get_watchlist_endorsement_count()` qu'à un lecteur ayant lui-même déjà donné son avis (anti-effet-de-troupeau) |
| 0024 | RPC `get_positions_for_history`/`get_transactions_for_history` : corrige le graphique de performance d'un contact/du cercle, resté vide depuis 0021 (RLS table directe désormais fermée) en fournissant les lignes brutes nécessaires au calcul TWR via le même contrôle `is_accepted_contact` |
| 0025 | Fonctionnalité « Demande d'avis » : tables `advice_requests`/`advice_request_recipients`, le propriétaire d'une position sollicite un ou plusieurs contacts acceptés, réponse unique (feu vert/jaune/rouge à l'origine) + mot optionnel (280 car.), aucune colonne de réponse d'un destinataire visible par un autre |
| 0026 | « Demande d'avis » : remplacement des réponses feu vert/jaune/rouge par 4 actions concrètes `hold`/`strengthen`/`sell_partial`/`sell_all` |
| 0027 | Sécurité invitations/contacts/profils : jetons `invite_links` révocables (`get_invite_info`, `get_my_invite_link`, `regenerate_invite_link`), signup refusé sans jeton actif, `invite_redemptions`, INSERT `members` limité à `invited` + acceptation via `accept_invite` seulement, `invite_member` (email/pseudo exact), `profiles` lisible par soi + personnes liées et colonne `email` non lisible, suppression de `get_referrer_username` |
| 0028 | `get_positions_for_history`/`get_transactions_for_history` ne renvoient plus les quantités exactes à un contact accepté quand `show_amounts` est désactivé : elles sont mises à l'échelle par un facteur propre au propriétaire (performance et poids restent inchangés, invariants par cette mise à l'échelle) |
| 0029 | RPC/policy de suppression d'une demande d'avis par son auteur (`deleteAdviceRequest`) ; les lignes destinataires et leurs réponses partent en cascade |

Une nouvelle migration n'est **pas** appliquée automatiquement au déploiement :
l'appliquer sur le projet Supabase (SQL Editor ou `supabase db push`) avant de
merger du code qui en dépend. Penser à régénérer les types Supabase (fichier omis de ce miroir public).

---

## Données de marché, devises et performance

### Cotations, recherche, historique — Yahoo Finance (non officiel, sans clé)

- **Cotation** : `query1.finance.yahoo.com/v8/finance/chart` ; mise en cache
  côté serveur dans le **Data Cache de Next.js** (`next: { revalidate: 900 }`,
  soit 15 min), partagé entre tous les utilisateurs. Seules les réponses 200
  sont mises en cache. En cas d'erreur Yahoo, repli sur la dernière ligne de
  la table `price_cache` (lecture seule, plus mise à jour par l'app).
- **Recherche** (autocomplete ticker / nom / ISIN) : `query2…/v1/finance/search`.
  Si la requête est un ISIN que Yahoo ne trouve pas, **OpenFIGI**
  (`/v3/mapping`) le résout en ticker/nom, puis Yahoo est réinterrogé. Si les
  fournisseurs live ne renvoient rien ou échouent, repli sur la table locale
  `tickers` (RPC `search_tickers`).
- **Historique** : plages `1D`, `1W`, `1M`, `3M`, `YTD`, `1Y`, `ALL`. Pas de
  cache. En `1D`, on garde les dernières 24 h si des points existent (crypto),
  sinon la dernière séance complète (ex. vendredi pendant le week-end). En
  `ALL`, l'historique du portefeuille démarre à sa première transaction.

Prix d'entrée, cours et prix cibles restent **en devise native** (USD, EUR,
GBp, JPY…). Les cotations londoniennes en pence (`GBp`/`GBX`) sont divisées
par 100 lors des conversions.

### Devises — Frankfurter (sans clé)

Seuls les **montants agrégés** (valeur, montant investi, total, poids) sont
convertis dans la devise d'affichage du profil. Taux courants via
`api.frankfurter.app/latest` (cache mémoire 1 h), taux **historiques** jour
par jour pour les courbes de portefeuille.

### Performance

- **Performance d'une position** et « performance globale » (cartes membres,
  `/portfolios`) : simple rendement sur PRU, `(cours − PRU) / PRU`, agrégé en
  valeur pour le global.
- **Performance du portefeuille sur une période** (`/api/portfolio-history`) :
  **time-weighted return (TWR)**. La valeur du portefeuille est reconstruite à
  chaque point (quantités détenues à la date d'après `transactions`, prix
  historiques, change historique), les séries multi-marchés sont ramenées à un
  point par jour (sauf en 1D), puis chaque achat est traité comme un flux
  externe neutralisé dans sa sous-période. Un titre acheté en cours de période
  n'affecte donc la performance qu'à partir de sa date d'achat.
- **Benchmark** : S&P 500 (`^GSPC`), rebasé à 0 % au début de la période.
- **Performance du cercle** (`/api/circle-history`) : TWR de chaque membre,
  chaînés avec une pondération par la valeur de chaque portefeuille en début
  de sous-période — l'arrivée d'un nouveau membre change le capital, pas la
  performance. Affichée en % uniquement.

---

## Variables d'environnement

À mettre dans `.env.local` (ignoré par git — ne jamais commiter de valeurs réelles).

| Variable | Utilisée par | Requise |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | App (clients Supabase) + script de seed | **Oui** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | App (clients Supabase) | **Oui** |
| `OPENFIGI_API_KEY` | App — en-tête `X-OPENFIGI-APIKEY` pour la résolution d'ISIN | Optionnelle (augmente le quota) |
| `SUPABASE_SERVICE_ROLE_KEY` | `scripts/seed-tickers.ts` uniquement (bypass RLS) | Script seulement — **jamais côté client ni sur Vercel** |
| `FINNHUB_API_KEY` | `scripts/seed-tickers.ts` (liste bulk US) | Script seulement (hors mode `--fixture`) |
| `FMP_API_KEY` | `scripts/seed-tickers.ts` (résolution des tickers européens) | Script seulement (hors mode `--fixture`) |

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
# OPENFIGI_API_KEY=
# Seed uniquement :
# SUPABASE_SERVICE_ROLE_KEY=
# FINNHUB_API_KEY=
# FMP_API_KEY=
```

Yahoo Finance et Frankfurter ne nécessitent aucune clé.

---

## Démarrage local

Prérequis : Node.js ≥ 20.9 (exigence de Next 16), accès au projet Supabase.

```bash
npm install
# créer .env.local (voir ci-dessus)
npm run dev
```

Ouvrir <http://localhost:3000>. Pour créer un compte en local, il faut un lien
`/auth/signup?invite=<jeton>` (copié depuis `/members` d'un compte existant).

---

## Scripts npm

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de dev Next.js |
| `npm run build` | Build de production (nécessite les variables Supabase) |
| `npm start` | Sert le build |
| `npm run lint` | ESLint (config `eslint-config-next`) |
| `npm test` | Tests unitaires `node --test` via `tsx` (`src/**/*.test.ts`) : parsing Yahoo, ISIN, conversion, écart/classement watchlist, historique, YTD, TWR, fenêtre 1D, agrégation cercle, dates relatives du fil |
| `npm run seed:tickers` | Seed de `public.tickers` (lit `.env.local`) |

---

## Référentiel de tickers (seed)

La recherche de tickers interroge Yahoo en direct ; la table `public.tickers`
ne sert que de **repli** si Yahoo/OpenFIGI ne répondent pas. Elle est peuplée
par `scripts/seed-tickers.ts`, à relancer manuellement :

```bash
npm run seed:tickers
```

- **US** (~5,5k) : liste bulk gratuite Finnhub (`exchange=US`), filtrée aux
  actions/ADR/REIT de NASDAQ, NYSE, NYSE Arca, NYSE American, Cboe BZX.
- **Europe** (~300) : composition des indices CAC 40, DAX, FTSE 100, FTSE MIB,
  IBEX 35, SMI, AEX, BEL 20 extraite de Wikipedia, puis résolution de chaque
  ticker via FMP `search-symbol` (plan gratuit ≈ 250 req/jour ; le script
  s'arrête proprement sur un 429 et, grâce à l'upsert, peut être relancé plus
  tard). Voir `EUROPEAN_INDEX_CONFIGS` pour ajouter des indices.

Mode fixture (pas d'appel Finnhub/FMP) :

```bash
npm run seed:tickers -- --fixture=scripts/fixtures/tickers-sample.json
```

⚠️ Même en mode fixture, le script exige `NEXT_PUBLIC_SUPABASE_URL` et
`SUPABASE_SERVICE_ROLE_KEY` et **écrit réellement** dans la table `tickers`
du projet ciblé.

Le seed ne renseigne que `symbol`, `name`, `exchange` (pas `isin`,
`currency`, `quote_type`).

---

## Workflow de contribution

- **Guillaume** travaille sur des branches et ouvre des **Pull Requests** ;
  **seul Julien merge sur `main`**.
- Avant tout merge, vérifier sur la branche :

  ```bash
  npm test
  npm run build
  npx eslint <fichiers modifiés>   # ou npm run lint
  ```

- Les commits doivent avoir un **auteur (email) reconnu par l'équipe Vercel** :
  sinon Vercel bloque le déploiement (le check PR apparaît en échec
  « Deployment was blocked » — c'est une question d'autorisation, pas de build ;
  il se résout une fois le merge fait par Julien).
- Toute migration SQL doit être appliquée sur Supabase avant (ou avec) le
  merge du code qui l'utilise.

---

## Déploiement

Vercel, connecté au repo GitHub : chaque push sur `main` déclenche un
déploiement de production. Variables à configurer sur Vercel :
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et optionnellement
`OPENFIGI_API_KEY`.

---

## Limites connues et roadmap

Non implémenté aujourd'hui (vérifié dans le code) :

- **Ventes** : le schéma prévoit `transactions.kind = 'sell'` et les calculs
  d'historique le gèrent, mais aucune UI/action n'enregistre de vente. On ne
  peut que supprimer une position ou modifier ses ordres d'achat ; le fil
  « Transactions récentes » n'affiche donc que des achats (et plus ceux d'une
  position supprimée).
- **Ajout / suppression d'un ordre individuel** : seuls les ordres existants
  sont modifiables dans l'onglet « Achats ».
- **Notifications** : ni email ni push ; seulement le badge d'invitations en
  attente dans le header. Pas d'alerte quand un titre atteint son prix cible.
- **Discussions / commentaires par position** (idée d'origine, reportée) :
  partiellement couvert depuis par la « Demande d'avis » (un échange ponctuel
  et nominatif par position, pas un fil de discussion ouvert).
- **PWA** (manifest + icône « ajouter à l'écran d'accueil »).
- **Anti-spam du signup par lien** : un lien `?invite=` reste réutilisable
  jusqu'à sa régénération (pas de limite d'usage ni d'expiration automatique).
- **Référentiel `tickers`** : snapshot manuel (US majeurs + ~300 européens),
  sans cron. Moins critique depuis que la recherche est live sur Yahoo.
- **Dépendance à Yahoo Finance non officiel** : pas de SLA ; en cas de panne,
  seules les cotations encore dans le Data Cache ou dans l'ancienne table
  `price_cache` restent disponibles et les historiques échouent.
- **Monitoring d'erreurs** (Sentry ou équivalent) absent.
