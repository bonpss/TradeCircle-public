/**
 * Invitation helpers — pure logic (no I/O) so they can be unit-tested:
 * token parsing, invite link building and FR error mapping for the
 * signup / login / password reset / invite flows.
 */

/** base64url, like invite_links.token (43 chars); 40+ also rules out a 36-char uuid from old ?ref= links. */
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,128}$/;

/**
 * Normalises the `?invite=` query param. Returns null for anything that
 * can't be a real token (missing, empty, wrong charset/length) so the page
 * can show "lien invalide" without even calling the database.
 */
export function parseInviteToken(param: string | string[] | null | undefined): string | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (typeof raw !== "string") return null;
  const token = raw.trim();
  return INVITE_TOKEN_PATTERN.test(token) ? token : null;
}

export function buildInviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/auth/signup?invite=${encodeURIComponent(token)}`;
}

type AuthErrorLike = { message?: string | null; code?: string | null; status?: number | null } | null | undefined;

export const SIGNUP_DB_ERROR_MESSAGE =
  "Impossible de créer ton compte : ce lien d'invitation n'est plus valide ou ce pseudo vient d'être pris. Vérifie ton pseudo ou redemande un lien.";

/** Maps a Supabase Auth signUp error to a French, user-facing message. */
export function mapSignupError(error: AuthErrorLike): string {
  const message = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();

  // Any exception raised by the handle_new_user trigger (no/invalid invite
  // token, username unique violation…) surfaces as this generic message.
  if (message.includes("database error saving new user") || code === "unexpected_failure") {
    return SIGNUP_DB_ERROR_MESSAGE;
  }
  if (code === "user_already_exists" || message.includes("already registered") || message.includes("already been registered")) {
    return "Un compte existe déjà avec cet email. Connecte-toi plutôt.";
  }
  if (code === "weak_password" || message.includes("password should")) {
    return `Mot de passe trop faible. ${PASSWORD_REQUIREMENTS_MESSAGE}`;
  }
  if (code === "email_address_invalid" || message.includes("invalid format") || (message.includes("email address") && message.includes("invalid"))) {
    return "Adresse email invalide.";
  }
  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "Les inscriptions sont fermées pour le moment.";
  }
  if (error?.status === 429 || code.includes("rate_limit") || message.includes("rate limit")) {
    return "Trop de tentatives. Réessaie dans quelques minutes.";
  }
  return "Inscription impossible pour le moment. Réessaie dans un instant.";
}

/** Maps a Supabase Auth signInWithPassword error to a French message. */
export function mapLoginError(error: AuthErrorLike): string {
  const message = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Email ou mot de passe incorrect.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Confirme d'abord ton email : clique sur le lien reçu par mail.";
  }
  if (error?.status === 429 || code.includes("rate_limit") || message.includes("rate limit")) {
    return "Trop de tentatives. Réessaie dans quelques minutes.";
  }
  return "Connexion impossible pour le moment. Réessaie dans un instant.";
}

/** Password policy shared by signup and password reset. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_REQUIREMENTS_MESSAGE =
  "8 caractères minimum, avec au moins une majuscule, une minuscule, un chiffre et un symbole.";

/** Returns a French validation error, or null when the password is valid. */
export function getPasswordValidationError(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Ton mot de passe doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  }
  if (!/[A-Z]/.test(password)) {
    return "Ton mot de passe doit contenir au moins une majuscule.";
  }
  if (!/[a-z]/.test(password)) {
    return "Ton mot de passe doit contenir au moins une minuscule.";
  }
  if (!/[0-9]/.test(password)) {
    return "Ton mot de passe doit contenir au moins un chiffre.";
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return "Ton mot de passe doit contenir au moins un symbole.";
  }
  return null;
}

function isRateLimited(error: AuthErrorLike, message: string, code: string): boolean {
  return error?.status === 429 || code.includes("rate_limit") || message.includes("rate limit") || message.includes("security purposes");
}

/** Maps a Supabase Auth resetPasswordForEmail error to a French message. */
export function mapPasswordResetRequestError(error: AuthErrorLike): string {
  const message = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();

  if (isRateLimited(error, message, code)) {
    return "Trop de demandes, réessaie dans quelques minutes.";
  }
  if (code === "email_address_invalid" || message.includes("invalid format") || (message.includes("email address") && message.includes("invalid"))) {
    return "Adresse email invalide.";
  }
  return "Envoi impossible pour le moment. Réessaie dans un instant.";
}

/** Maps a Supabase Auth updateUser({ password }) error to a French message. */
export function mapUpdatePasswordError(error: AuthErrorLike): string {
  const message = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();

  if (code === "same_password" || message.includes("different from the old password")) {
    return "Ce mot de passe est identique à l'ancien. Choisis-en un nouveau.";
  }
  if (code === "weak_password" || message.includes("password should")) {
    return `Mot de passe trop faible. ${PASSWORD_REQUIREMENTS_MESSAGE}`;
  }
  if (code === "session_not_found" || code === "session_expired" || message.includes("session missing") || message.includes("session not found")) {
    return "Lien expiré. Redemande un lien de réinitialisation.";
  }
  if (code === "reauthentication_needed") {
    return "Pour des raisons de sécurité, reconnecte-toi puis réessaie.";
  }
  if (isRateLimited(error, message, code)) {
    return "Trop de demandes, réessaie dans quelques minutes.";
  }
  return "Impossible de changer le mot de passe pour le moment. Réessaie dans un instant.";
}

/** Statuses returned by the invite_member / invite_contact_by_id RPCs. */
export type InviteStatus = "invited" | "accepted" | "already_invited" | "already_connected";

export function isInviteStatus(value: unknown): value is InviteStatus {
  return value === "invited" || value === "accepted" || value === "already_invited" || value === "already_connected";
}

/** Outcome of an invite attempt, as shown to the user. */
export function describeInviteStatus(status: InviteStatus): { ok: boolean; message: string } {
  switch (status) {
    case "invited":
      return { ok: true, message: "Invitation envoyée" };
    case "accepted":
      return { ok: true, message: "Cette personne t'avait déjà invité : vous êtes maintenant connectés" };
    case "already_invited":
      return { ok: false, message: "Invitation déjà envoyée" };
    case "already_connected":
      return { ok: false, message: "Vous êtes déjà connectés" };
  }
}

/** Maps a Postgres error raised by the invite RPCs to a French message. */
export function mapInviteRpcError(error: { message?: string | null } | null | undefined): string {
  const message = error?.message ?? "";
  if (message.includes("member_not_found")) {
    return "Aucun membre avec cet email ou ce pseudo (il doit déjà avoir un compte)";
  }
  if (message.includes("cannot_invite_self")) return "Tu ne peux pas t'inviter toi-même";
  if (message.includes("invite_not_found")) return "Invitation introuvable ou déjà traitée";
  if (message.includes("not_authenticated")) return "Non authentifié";
  return "Une erreur est survenue. Réessaie.";
}
