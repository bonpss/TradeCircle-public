/**
 * Guided tour content. Only imported by the lazy-loaded tour component, so
 * none of this ships to users who aren't taking the tour.
 *
 * `target` is the value of a `data-tour="…"` attribute on the page. When the
 * element isn't rendered (e.g. no position yet), the bubble is shown centered
 * without a highlight. `tour-steps.test.ts` checks that every target still
 * exists somewhere in src/, so a removed feature can't leave a stale step.
 *
 * No step goes to /avis/[requestId] or /contacts/[id]: those pages need a
 * real id the tour can't know, so they're described from the pages that lead
 * to them (Portefeuille, Membres).
 */
export type TourStep = {
  path: "/home" | "/portefeuille" | "/watchlist" | "/members";
  target: string | null;
  title: string;
  body: string;
};

export const TOUR_STEPS: TourStep[] = [
  // Dashboard
  {
    path: "/home",
    target: null,
    title: "Bienvenue sur Tracle",
    body: "Tracle, c'est ton cercle privé d'amis investisseurs : chacun partage ses positions et sa watchlist, et vous vous demandez des avis. Petit tour en 2 minutes — tu peux quitter à tout moment et le relancer depuis les Réglages.",
  },
  {
    path: "/home",
    target: "nav",
    title: "Navigation",
    body: "Quatre onglets : Dashboard, Portefeuille, Watchlist et Membres. Sur mobile, ils sont dans la barre en bas de l'écran.",
  },
  {
    path: "/home",
    target: "home-overview",
    title: "Les portefeuilles du cercle",
    body: "Une carte par membre, toi compris : valeur (ou « Masqué » si le membre ne partage pas ses montants), performance sur la période choisie et courbe. Clique sur une carte pour ouvrir le portefeuille.",
  },
  {
    path: "/home",
    target: "home-feed",
    title: "Transactions récentes",
    body: "Les derniers achats et ventes du cercle, avec leur prix. Clique sur un pseudo pour voir le portefeuille du membre.",
  },
  {
    path: "/home",
    target: "home-holdings",
    title: "Titres détenus par ton cercle",
    body: "Qui détient quoi, le cours et la cible moyenne du cercle. Clique sur un titre pour voir son graphique et enregistrer ta propre zone d'achat (elle s'ajoute à ta watchlist). Tant que ton cercle n'a rien partagé, c'est un exemple fictif.",
  },
  {
    path: "/home",
    target: "home-buyzone",
    title: "Entreprises en zone d'achat",
    body: "Les titres des watchlists du cercle dont le cours est sous la cible moyenne (en vert) ou à moins de 5 % au-dessus (en rouge). Tant que ton cercle n'a rien partagé, c'est un exemple fictif.",
  },
  // Portefeuille
  {
    path: "/portefeuille",
    target: "portfolio-add",
    title: "Ajouter une position",
    body: "Une action, un ETF, une crypto ou un ISIN, avec ton prix d'entrée, la quantité (obligatoire) et la date. Si tu détiens déjà le titre, l'achat est fusionné avec ta position.",
  },
  {
    path: "/portefeuille",
    target: "portfolio-performance",
    title: "Valeur et performance",
    body: "La valeur de ton portefeuille et sa performance sur la période choisie, comparée au S&P 500. Tant que tu n'as aucune position, c'est un exemple fictif.",
  },
  {
    path: "/portefeuille",
    target: "portfolio-allocation",
    title: "Poids des positions",
    body: "La répartition de ton portefeuille par ligne. Le poids de chaque position est toujours visible par ton cercle, même si tu masques tes montants.",
  },
  {
    path: "/portefeuille",
    target: "portfolio-positions",
    title: "Tes positions",
    body: "PRU, quantité, cours, performance et poids de chaque ligne ; clique sur un en-tête pour trier. Clique sur une ligne pour son graphique et ses ordres (ajouter un achat, une vente, corriger un ordre). Le crayon modifie, la corbeille supprime.",
  },
  {
    path: "/portefeuille",
    target: "advice-requests-sent",
    title: "Demander un avis",
    body: "L'icône bulle « ? » au bout d'une ligne te permet de demander l'avis d'un ou plusieurs membres. Tu obtiens un lien à leur envoyer toi-même (WhatsApp, copier…). Ils répondent Garde, Renforce, Vend partiellement ou Vend totalement, avec un mot s'ils veulent : les réponses arrivent ici. Tant que tu n'as demandé aucun avis, c'est un exemple fictif.",
  },
  // Watchlist
  {
    path: "/watchlist",
    target: "watchlist-add",
    title: "Ajouter à la watchlist",
    body: "Suis un titre sans le détenir, avec un prix cible optionnel dans sa devise de cotation.",
  },
  {
    path: "/watchlist",
    target: "watchlist-list",
    title: "Ta watchlist et tes thèses",
    body: "Ta cible, le cours et l'écart (en vert sous ta cible). L'icône note te permet d'écrire ta thèse et d'y coller un lien Drive. Ton cercle voit ta watchlist et tes notes, et peut cliquer « Je partage cet avis ». Tant que ta watchlist est vide, c'est un exemple fictif.",
  },
  // Membres
  {
    path: "/members",
    target: "members-list",
    title: "Ton cercle",
    body: "Les membres de ton cercle. « Portefeuille » ouvre ses positions et sa watchlist : tu peux lui suggérer de renforcer ou de vendre une ligne, lire ses thèses et dire « Je partage cet avis ». « Retirer » le retire de ton cercle.",
  },
  {
    path: "/members",
    target: "members-invite-link",
    title: "Inviter un ami",
    body: "Ton lien d'invitation personnel : copie-le et envoie-le. La personne crée son compte avec et rejoint directement ton cercle.",
  },
  {
    path: "/members",
    target: "members-invite-existing",
    title: "Inviter un membre existant",
    body: "La personne a déjà un compte ? Invite-la avec son email ; elle devra accepter ton invitation.",
  },
  {
    path: "/members",
    target: "members-received",
    title: "Invitations reçues",
    body: "Accepte ou refuse ici les invitations des autres membres. Un badge sur l'onglet Membres signale celles en attente.",
  },
  {
    path: "/members",
    target: "notifications",
    title: "Notifications",
    body: "La cloche regroupe les suggestions « renforcer » ou « vendre » que tes amis t'envoient sur tes positions. Les demandes d'avis, elles, t'arrivent par le lien que ton ami t'envoie.",
  },
  {
    path: "/members",
    target: "settings",
    title: "Réglages",
    body: "Ton pseudo, ta devise, le partage de tes montants avec le cercle, l'import Excel de tes achats et cette visite, à relancer quand tu veux. Bonne découverte !",
  },
];
