import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/profile";
import { isAdminEmail } from "@/lib/admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getReceivedAdviceRequests } from "@/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckSignalButton } from "@/components/notifications-read-button";
import { ADVICE_RESPONSE_META } from "@/lib/advice-response-meta";

// shortcut: admin-only pending-split count, no email/push — see admin.ts.
async function pendingSplitCount(email: string | null | undefined) {
  if (!isAdminEmail(email)) return 0;
  const admin = createServiceRoleClient();
  const { count } = await admin
    .from("corporate_actions")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}

export default async function NotificationsPage() {
 const { user } = await requireProfile();
 const splitCount = await pendingSplitCount(user.email);
 const adviceRequests = await getReceivedAdviceRequests(user.id);
 const supabase=await createClient();
 const {data}=await supabase.from("contact_signals").select("id,ticker,signal,created_at,read_at,actor:profiles!contact_signals_actor_id_fkey(username)").order("created_at",{ascending:false}).limit(50);
 const items=(data??[]) as {id:string;ticker:string;signal:string;created_at:string;read_at:string|null;actor:{username:string}|null}[];
 return <div className="flex flex-col gap-4"><h1 className="font-heading text-2xl font-bold">Notifications</h1>{splitCount>0&&<Link href="/admin/corporate-actions"><Card className="border-primary"><CardContent className="flex items-center justify-between gap-3 py-4 text-sm"><span>🔔 {splitCount} split{splitCount>1?"s":""} détecté{splitCount>1?"s":""} en attente de confirmation</span><span className="text-primary underline">Voir</span></CardContent></Card></Link>}
 <Card data-tour="advice-requests-received">
   <CardHeader><CardTitle className="text-base">Avis demandés</CardTitle></CardHeader>
   <CardContent className="divide-y">
     {adviceRequests.length ? adviceRequests.map((request) => {
       const meta = request.response ? ADVICE_RESPONSE_META[request.response] : null;
       const Icon = meta?.icon;
       return (
         <Link key={request.id} href={`/avis/${request.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-muted/30">
           <div>
             <strong>{request.requesterUsername}</strong> te demande ton avis sur <span className="font-mono">{request.ticker}</span>
             {request.responseNote && <p className="text-xs text-muted-foreground">&laquo; {request.responseNote} &raquo;</p>}
           </div>
           {request.status === "pending" ? (
             <Badge variant="secondary">À répondre</Badge>
           ) : (
             <Badge variant="outline" className="gap-1">
               {Icon && <Icon className={`size-3 ${meta!.toneClass}`} aria-hidden="true" />}
               {meta?.label}
             </Badge>
           )}
         </Link>
       );
     }) : <p className="py-6 text-sm text-muted-foreground">Aucun avis demandé pour le moment.</p>}
   </CardContent>
 </Card>
 <Card><CardHeader><CardTitle className="text-base">Conseils de tes contacts</CardTitle></CardHeader><CardContent className="divide-y">{items.length?items.map(n=><div key={n.id} className="flex items-center justify-between gap-3 py-3"><div className="text-sm"><strong>{n.actor?.username??"Un contact"}</strong> suggère de <strong>{n.signal==="strengthen"?"renforcer":"vendre"}</strong> {n.ticker}<div className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("fr-FR")}</div></div>{!n.read_at&&<CheckSignalButton id={n.id}/>}</div>):<p className="py-6 text-sm text-muted-foreground">Aucune notification.</p>}</CardContent></Card></div>;
}
