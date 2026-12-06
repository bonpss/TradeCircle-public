"use client";
import { useState, useTransition } from "react";
import { ThumbsUp, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendContactSignal } from "@/lib/actions/contact-signals";
export function ContactSignalButtons({recipientId,ticker}:{recipientId:string;ticker:string}) {
 const [pending,start]=useTransition(),[message,setMessage]=useState("");
 const send=(signal:"strengthen"|"sell")=>start(async()=>{const r=await sendContactSignal(recipientId,ticker,signal);setMessage(r.error??"Notification envoyée");});
 return <span className="inline-flex items-center gap-1"><Button type="button" size="icon" variant="ghost" aria-label={`Suggérer de renforcer ${ticker}`} title="Renforcer" disabled={pending} onClick={()=>send("strengthen")}><ThumbsUp className="size-3.5 text-positive"/></Button><Button type="button" size="icon" variant="ghost" aria-label={`Suggérer de vendre ${ticker}`} title="Vendre" disabled={pending} onClick={()=>send("sell")}><TrendingDown className="size-3.5 text-negative"/></Button>{message&&<span className="sr-only" role="status">{message}</span>}</span>;
}
