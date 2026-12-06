"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
export async function sendContactSignal(recipientId:string,ticker:string,signal:"strengthen"|"sell") {
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return {error:"Non authentifié"};
 const cleanTicker=ticker.trim().toUpperCase();
 if(!cleanTicker||cleanTicker.length>24)return {error:"Valeur invalide"};
 const {error}=await supabase.from("contact_signals").insert({actor_id:user.id,recipient_id:recipientId,ticker:cleanTicker,signal});
 if(error)return {error:"Action impossible : le contact doit être accepté."};
 revalidatePath("/notifications");
 return {};
}

export async function markContactSignalRead(id:string) {
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return;
 await supabase.from("contact_signals").update({read_at:new Date().toISOString()}).eq("id",id).eq("recipient_id",user.id);
 revalidatePath("/notifications");
}
