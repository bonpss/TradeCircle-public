import assert from "node:assert/strict";
import test from "node:test";

import {
  SIGNUP_DB_ERROR_MESSAGE,
  buildInviteUrl,
  describeInviteStatus,
  isInviteStatus,
  mapInviteRpcError,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
  getPasswordValidationError,
  mapLoginError,
  mapPasswordResetRequestError,
  mapSignupError,
  mapUpdatePasswordError,
  parseInviteToken,
} from "@/lib/invite";

const TOKEN = "Ab3_-xYz0123456789abcdefghijklmnopqrstuvw"; // 41 chars, base64url

test("parseInviteToken accepts base64url tokens and trims them", () => {
  assert.equal(parseInviteToken(TOKEN), TOKEN);
  assert.equal(parseInviteToken(`  ${TOKEN} `), TOKEN);
  assert.equal(parseInviteToken([TOKEN, "other"]), TOKEN);
});

test("parseInviteToken rejects missing, short or non-base64url values", () => {
  assert.equal(parseInviteToken(null), null);
  assert.equal(parseInviteToken(undefined), null);
  assert.equal(parseInviteToken(""), null);
  assert.equal(parseInviteToken("   "), null);
  assert.equal(parseInviteToken("short_token"), null);
  // An old ?ref= style uuid is not a valid token.
  assert.equal(parseInviteToken("3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f"), null);
  assert.equal(parseInviteToken(`${TOKEN.slice(0, 35)}+/=`), null);
  assert.equal(parseInviteToken(`${TOKEN}<script>`), null);
  assert.equal(parseInviteToken("a".repeat(129)), null);
});

test("buildInviteUrl points to /auth/signup?invite= and encodes the token", () => {
  assert.equal(buildInviteUrl("https://tracle.app", TOKEN), `https://tracle.app/auth/signup?invite=${TOKEN}`);
  assert.equal(buildInviteUrl("https://tracle.app/", TOKEN), `https://tracle.app/auth/signup?invite=${TOKEN}`);
  assert.equal(buildInviteUrl("http://localhost:3000", "a b"), "http://localhost:3000/auth/signup?invite=a%20b");
});

test("mapSignupError maps the trigger failure and common auth errors to French", () => {
  assert.equal(mapSignupError({ message: "Database error saving new user", status: 500 }), SIGNUP_DB_ERROR_MESSAGE);
  assert.equal(mapSignupError({ message: "x", code: "unexpected_failure" }), SIGNUP_DB_ERROR_MESSAGE);
  assert.match(mapSignupError({ message: "User already registered", code: "user_already_exists" }), /existe déjà/);
  assert.match(mapSignupError({ message: "Password should be at least 8 characters and contain uppercase, lowercase, digit, and special character.", code: "weak_password" }), /8 caractères minimum/);
  assert.match(mapSignupError({ message: "Unable to validate email address: invalid format" }), /email invalide/);
  assert.match(mapSignupError({ message: "Signups not allowed for this instance" }), /fermées/);
  assert.match(mapSignupError({ message: "email rate limit exceeded", status: 429 }), /Trop de tentatives/);
  assert.match(mapSignupError({ message: "Something unexpected" }), /Inscription impossible/);
  assert.match(mapSignupError(null), /Inscription impossible/);
});

test("mapLoginError never leaks raw English messages", () => {
  assert.equal(mapLoginError({ message: "Invalid login credentials", code: "invalid_credentials" }), "Email ou mot de passe incorrect.");
  assert.match(mapLoginError({ message: "Email not confirmed" }), /Confirme/);
  assert.match(mapLoginError({ message: "Request rate limit reached", status: 429 }), /Trop de tentatives/);
  assert.match(mapLoginError({ message: "boom" }), /Connexion impossible/);
});

test("invite statuses and RPC errors are described in French", () => {
  assert.equal(isInviteStatus("invited"), true);
  assert.equal(isInviteStatus("accepted"), true);
  assert.equal(isInviteStatus("nope"), false);
  assert.equal(isInviteStatus(null), false);
  assert.deepEqual(describeInviteStatus("invited"), { ok: true, message: "Invitation envoyée" });
  assert.equal(describeInviteStatus("accepted").ok, true);
  assert.deepEqual(describeInviteStatus("already_invited"), { ok: false, message: "Invitation déjà envoyée" });
  assert.deepEqual(describeInviteStatus("already_connected"), { ok: false, message: "Vous êtes déjà connectés" });

  assert.match(mapInviteRpcError({ message: "member_not_found" }), /Aucun membre/);
  assert.equal(mapInviteRpcError({ message: "cannot_invite_self" }), "Tu ne peux pas t'inviter toi-même");
  assert.match(mapInviteRpcError({ message: "invite_not_found" }), /introuvable/);
  assert.match(mapInviteRpcError({ message: "permission denied" }), /erreur/);
});

test("mapPasswordResetRequestError translates rate limits and invalid emails", () => {
  assert.equal(
    mapPasswordResetRequestError({ status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" }),
    "Trop de demandes, réessaie dans quelques minutes.",
  );
  assert.equal(
    mapPasswordResetRequestError({ message: "For security purposes, you can only request this after 42 seconds." }),
    "Trop de demandes, réessaie dans quelques minutes.",
  );
  assert.equal(mapPasswordResetRequestError({ code: "email_address_invalid" }), "Adresse email invalide.");
  assert.equal(mapPasswordResetRequestError({ message: "boom" }), "Envoi impossible pour le moment. Réessaie dans un instant.");
});

test("password policy requires length and character classes", () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.equal(
    PASSWORD_REQUIREMENTS_MESSAGE,
    "8 caractères minimum, avec au moins une majuscule, une minuscule, un chiffre et un symbole.",
  );
  assert.match(getPasswordValidationError("Court1!") ?? "", /8 caractères/);
  assert.match(getPasswordValidationError("abcdefgh1!") ?? "", /majuscule/);
  assert.match(getPasswordValidationError("ABCDEFGH1!") ?? "", /minuscule/);
  assert.match(getPasswordValidationError("Abcdefgh!") ?? "", /chiffre/);
  assert.match(getPasswordValidationError("Abcdefgh1") ?? "", /symbole/);
  assert.equal(getPasswordValidationError("Abcdefg1!"), null);
});
test("mapUpdatePasswordError translates same/weak password and missing session", () => {
  assert.equal(
    mapUpdatePasswordError({ code: "same_password", message: "New password should be different from the old password." }),
    "Ce mot de passe est identique à l'ancien. Choisis-en un nouveau.",
  );
  assert.equal(
    mapUpdatePasswordError({ code: "weak_password", message: "Password should be at least 8 characters." }),
    `Mot de passe trop faible. ${PASSWORD_REQUIREMENTS_MESSAGE}`,
  );
  assert.equal(mapUpdatePasswordError({ message: "Auth session missing!" }), "Lien expiré. Redemande un lien de réinitialisation.");
  assert.equal(mapUpdatePasswordError({ status: 429, message: "x" }), "Trop de demandes, réessaie dans quelques minutes.");
  assert.equal(
    mapUpdatePasswordError({ message: "boom" }),
    "Impossible de changer le mot de passe pour le moment. Réessaie dans un instant.",
  );
});
