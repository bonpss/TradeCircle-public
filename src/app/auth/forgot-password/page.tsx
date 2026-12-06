"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { mapPasswordResetRequestError } from "@/lib/invite";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const SUCCESS_MESSAGE =
  "Si un compte existe pour cet email, tu vas recevoir un lien pour choisir un nouveau mot de passe. Pense à vérifier tes spams.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    // The recovery link goes through /auth/callback (PKCE code exchange),
    // which then forwards to the validated `next` = /auth/reset-password.
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
    });

    setLoading(false);

    // Only errors that say nothing about the account (rate limit, malformed
    // email) are shown; anything else gets the same neutral success message
    // so this form never reveals whether an account exists for an email.
    if (error) {
      const message = mapPasswordResetRequestError(error);
      if (message.startsWith("Trop de demandes") || message === "Adresse email invalide.") {
        setError(message);
        return;
      }
    }

    setSent(true);
  }

  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Mot de passe oublié</CardTitle>
          <CardDescription>
            {sent
              ? SUCCESS_MESSAGE
              : "Indique l'email de ton compte Tracle, on t'envoie un lien pour choisir un nouveau mot de passe."}
          </CardDescription>
        </CardHeader>
        {sent ? (
          <CardFooter>
            <Link href="/auth/login" className="text-sm underline">
              Retour à la connexion
            </Link>
          </CardFooter>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            </CardContent>
            <CardFooter className="mt-4 flex flex-col gap-4">
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Envoi..." : "Envoyer le lien"}
              </Button>
              <Link href="/auth/login" className="text-sm underline">
                Retour à la connexion
              </Link>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
