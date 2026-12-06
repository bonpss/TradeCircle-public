"use client";
import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HISTORY_RANGES, HISTORY_RANGE_LABELS, type HistoryRange } from "@/lib/history-core";
const ranges: {value:HistoryRange;label:string}[]=HISTORY_RANGES.map((value)=>({value,label:HISTORY_RANGE_LABELS[value]}));
export function PortfolioPeriodSelector({value,basePath}:{value:HistoryRange;basePath:string}) {
 const router=useRouter();
 return <Select value={value} onValueChange={(next)=>{if(!next)return;router.push(`${basePath}?period=${next}`);}}>
 <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger><SelectContent>{ranges.map(r=><SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent></Select>
}