/**
 * "Quoi de neuf" modal content, maintained by hand before each beta->main
 * merge (see PM workflow — not auto-generated from commits). Bump
 * CURRENT_CHANGELOG_VERSION whenever ENTRIES changes: members whose
 * profiles.last_seen_changelog (0034) doesn't match get the modal once, on
 * their next login, before the broker survey modal if that one is also due.
 *
 * `requiresBroker` hides an entry for members who haven't declared that
 * broker (profiles.brokers, see lib/broker-import.ts) — e.g. no point
 * telling a Boursorama user about the Trade Republic CSV import.
 * `audience: "admin"` hides an entry from everyone except ADMIN_EMAILS
 * (Julien/Guillaume) — technical/admin-tooling changes nobody else can use.
 * Keep the default (no audience) entries short and non-technical; put the
 * "how it works" detail in the admin-only entries instead.
 */
export const CURRENT_CHANGELOG_VERSION = "2026-11-14-4";

export type ChangelogEntry = { text: string; requiresBroker?: string; audience?: "admin" };

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  { text: "Sondage courtier plus discret, modifiable à tout moment." },
  { text: "Tu peux voir tous les avis qu'on t'a demandés directement dans les notifications." },
  { text: "Les splits d'actions (division de titres) sont pris en compte automatiquement sur ton portefeuille." },
  {
    text: "Import automatique de tes mouvements Trade Republic, avec un aperçu avant validation.",
    requiresBroker: "trade_republic",
  },
  { text: "Petites améliorations d'UX et de design (icônes, logos, aperçu de lien partagé)." },
  {
    text: "Nouvelle page admin pour confirmer/rejeter les splits détectés, avec historique et attribution.",
    audience: "admin",
  },
  { text: "Suivi des erreurs en production, accessible depuis Réglages.", audience: "admin" },
];

export function relevantChangelogEntries(brokers: string[], isAdmin: boolean): ChangelogEntry[] {
  return CHANGELOG_ENTRIES.filter(
    (e) =>
      (!e.requiresBroker || brokers.includes(e.requiresBroker)) &&
      (e.audience !== "admin" || isAdmin),
  );
}
