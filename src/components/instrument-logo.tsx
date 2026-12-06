import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
export function InstrumentLogo({ticker,name}:{ticker:string;name:string|null}) {
 const token=process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN;
 const fallback=ticker.replace(/[^a-z0-9]/gi,"").slice(0,2).toUpperCase()||"?";
 const cryptoMatch=/^(.+)-(USD|EUR|USDT)$/i.exec(ticker); // Yahoo-style crypto tickers (e.g. BTC-USD) need logo.dev's /crypto/ lookup, not /ticker/
 const path=cryptoMatch?`crypto/${encodeURIComponent(cryptoMatch[1])}`:`ticker/${encodeURIComponent(ticker)}`;
 const src=token?(`https://img.logo.dev/${path}?token=${encodeURIComponent(token)}`):undefined;
 return <Avatar className="inline-flex size-6 shrink-0 align-middle"><AvatarImage src={src} alt={name??ticker} /><AvatarFallback className="text-[9px]">{fallback}</AvatarFallback></Avatar>;
}
