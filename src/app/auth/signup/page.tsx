"use client";

import { Suspense, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
  getPasswordValidationError,
  mapSignupError,
  parseInviteToken,
} from "@/lib/invite";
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

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}

function MessageCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{children}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/auth/login" className="text-sm underline">
            Retour à la connexion
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = parseInviteToken(searchParams.get("invite"));
  const hasInviteParam = searchParams.has("invite") || searchParams.has("ref");

  const [inviterUsername, setInviterUsername] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);
  const [checkingLink, setCheckingLink] = useState(!!token);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    const supabase = createClient();
    supabase
      .rpc("get_invite_info", { p_token: token })
      .then(({ data }) => {
        const inviter = data?.[0]?.inviter_username ?? null;
        setInviterUsername(inviter);
        setLinkInvalid(!inviter);
        setCheckingLink(false);
      });
  }, [token]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    const passwordError = getPasswordValidationError(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    setLoading(true);

    const supabase = createClient();
    const cleanUsername = username.trim();

    // Pre-check: the trigger refuses an invalid token / taken pseudo with a
    // generic "Database error saving new user"; checking first lets us show
    // the precise reason in French.
    const { data: check, error: checkError } = await supabase.rpc("get_invite_info", {
      p_token: token,
      p_username: cleanUsername,
    });
    if (!checkError) {
      const row = check?.[0];
      if (!row) {
        setLoading(false);
        setLinkInvalid(true);
        return;
      }
      if (row.username_available === false) {
        setLoading(false);
        setError("Ce pseudo est déjà pris, choisis-en un autre.");
        return;
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username: cleanUsername, invite_token: token },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    setLoading(false);

    if (error) {
      setError(mapSignupError(error));
      return;
    }

    if (data.session) {
      router.push("/onboarding");
      router.refresh();
    } else {
      setPendingConfirmation(true);
    }
  }

  if (!token) {
    return hasInviteParam ? (
      <MessageCard title="Lien invalide">
        Ce lien d&apos;invitation n&apos;est pas valide ou a expiré. Redemande un
        nouveau lien à la personne qui t&apos;a invité.
      </MessageCard>
    ) : (
      <MessageCard title="Inscription sur invitation">
        Tracle est un cercle privé, accessible uniquement sur invitation.
        Demande un lien d&apos;invitation à un membre pour créer ton compte.
      </MessageCard>
    );
  }

  if (checkingLink) {
    return (
      <div className="flex min-h-svh items-center justify-center p-4">
        <p className="text-sm text-muted-foreground">Vérification du lien...</p>
      </div>
    );
  }

  if (linkInvalid || !inviterUsername) {
    return (
      <MessageCard title="Lien invalide ou expiré">
        Ce lien d&apos;invitation n&apos;est plus valide (il a peut-être été
        régénéré). Redemande un nouveau lien à la personne qui t&apos;a invité.
      </MessageCard>
    );
  }

  if (pendingConfirmation) {
    return (
      <MessageCard title="Vérifie ta boîte mail">
        On a envoyé un lien de confirmation à {email}. Clique dessus pour
        activer ton compte.
      </MessageCard>
    );
  }

  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Créer ton compte Tracle</CardTitle>
          <CardDescription>
            {inviterUsername} t&apos;invite à rejoindre son cercle privé sur Tracle.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-2">
              <Label htmlFor="username">Pseudo</Label>
              <Input
                id="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={PASSWORD_MIN_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{PASSWORD_REQUIREMENTS_MESSAGE}</p>
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          </CardContent>
          <CardFooter className="mt-4 flex flex-col gap-4">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Création..." : "Créer mon compte"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
