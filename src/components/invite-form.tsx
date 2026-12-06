"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendInvite } from "@/lib/actions/contacts";

export function InviteForm() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    setError(null);

    startTransition(async () => {
      const result = await sendInvite(formData);
      if (result.message === undefined) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      form.reset();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-2">
      <div className="flex items-end gap-2">
        <div className="grid flex-1 gap-2">
          <Label htmlFor="invite-identifier">Email ou pseudo</Label>
          <Input
            id="invite-identifier"
            name="identifier"
            type="text"
            required
            autoComplete="off"
            placeholder="membre@email.com ou pseudo"
            aria-invalid={error ? true : undefined}
            aria-describedby="invite-identifier-help"
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Envoi..." : "Inviter"}
        </Button>
      </div>
      <p id="invite-identifier-help" className="text-sm text-muted-foreground">
        Saisis l&apos;email ou le pseudo exact d&apos;un membre déjà inscrit.
      </p>
    </form>
  );
}
