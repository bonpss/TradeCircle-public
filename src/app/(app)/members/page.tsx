import { Users, Inbox, Send } from "lucide-react";
import { requireProfile } from "@/lib/profile";
import { getContacts, getMyInviteToken } from "@/lib/data";
import { InviteForm } from "@/components/invite-form";
import { InviteLinkCard } from "@/components/invite-link-card";
import { ContactRow } from "@/components/contact-row";
import { InviteRow } from "@/components/invite-row";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default async function MembersPage() {
  const { profile } = await requireProfile();
  const [{ accepted, sent, received }, inviteToken] = await Promise.all([
    getContacts(profile.id),
    getMyInviteToken(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Membres</h1>
        <p className="text-sm text-muted-foreground">Ton cercle et tes invitations en cours.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card data-tour="members-list">
          <CardHeader>
            <CardTitle>Membres</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {accepted.length === 0 ? (
              <EmptyState icon={Users} title="Aucun membre pour le moment" description="Invite tes proches pour former ton cercle." />
            ) : (
              accepted.map((c) => <ContactRow key={c.memberId} contact={c} />)
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card data-tour="members-invite-link">
            <CardHeader>
              <CardTitle>Inviter un nouveau membre</CardTitle>
            </CardHeader>
            <CardContent>
              <InviteLinkCard token={inviteToken} />
            </CardContent>
          </Card>

          <Card data-tour="members-invite-existing">
            <CardHeader>
              <CardTitle>Inviter un membre existant</CardTitle>
            </CardHeader>
            <CardContent>
              <InviteForm />
            </CardContent>
          </Card>

          <Card data-tour="members-received">
            <CardHeader>
              <CardTitle>Invitations reçues</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {received.length === 0 ? (
                <EmptyState icon={Inbox} title="Aucune invitation en attente" className="py-6" />
              ) : (
                received.map((i) => <InviteRow key={i.memberId} invite={i} direction="received" />)
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Invitations envoyées</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {sent.length === 0 ? (
                <EmptyState icon={Send} title="Aucune invitation envoyée" className="py-6" />
              ) : (
                sent.map((i) => <InviteRow key={i.memberId} invite={i} direction="sent" />)
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
