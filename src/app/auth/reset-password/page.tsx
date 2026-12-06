import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ResetPasswordForm } from "@/components/reset-password-form";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Reached through /auth/callback?next=/auth/reset-password, which has just
// exchanged the recovery code for a session. The proxy lets this path
// through with or without a session; without one (link expired, already
// used, opened in another browser) we explain it instead of bouncing to
// the login page.
export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="flex min-h-svh items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Lien expiré</CardTitle>
            <CardDescription>
              Ce lien de réinitialisation n&apos;est plus valide (il a peut-être
              déjà servi ou a expiré). Redemande un nouveau lien.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-col items-start gap-2">
            <Link href="/auth/forgot-password" className="text-sm underline">
              Recevoir un nouveau lien
            </Link>
            <Link href="/auth/login" className="text-sm text-muted-foreground underline">
              Retour à la connexion
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return <ResetPasswordForm email={user.email ?? null} />;
}
