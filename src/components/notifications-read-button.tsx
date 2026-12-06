"use client";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markContactSignalRead } from "@/lib/actions/contact-signals";
export function CheckSignalButton({id}:{id:string}) {const [pending,start]=useTransition();return <Button size="icon" variant="ghost" aria-label="Marquer comme lu" disabled={pending} onClick={()=>start(()=>markContactSignalRead(id))}><Check className="size-4"/></Button>}
