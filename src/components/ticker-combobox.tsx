"use client";

import { useEffect, useState, useTransition } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxStatus,
} from "@/components/ui/combobox";
import { useDebounce } from "@/hooks/use-debounce";
import { searchTickers, type TickerResult } from "@/lib/actions/tickers";

export function TickerCombobox({
  id,
  name = "ticker",
  required,
  defaultValue,
  placeholder = "AAPL ou Apple",
}: {
  id?: string;
  name?: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
}) {
  const [inputValue, setInputValue] = useState(defaultValue ?? "");
  const [items, setItems] = useState<TickerResult[]>([]);
  const [selected, setSelected] = useState<TickerResult | null>(null);
  const [pending, startTransition] = useTransition();
  const debouncedQuery = useDebounce(inputValue, 300);

  useEffect(() => {
    if (debouncedQuery.trim().length < 1) {
      startTransition(() => setItems([]));
      return;
    }
    startTransition(async () => {
      setItems(await searchTickers(debouncedQuery));
    });
  }, [debouncedQuery]);

  return (
    <Combobox
      items={items}
      filter={null}
      name={name}
      inputValue={inputValue}
      onInputValueChange={(value) => {
        setInputValue(value);
        if (selected && value.trim().toUpperCase() !== selected.symbol) {
          setSelected(null);
        }
      }}
      onValueChange={(value) => setSelected(value)}
      itemToStringLabel={(t: TickerResult) => `${t.symbol} — ${t.name}`}
      itemToStringValue={(t: TickerResult) => t.symbol}
    >
      <ComboboxInput
        id={id}
        required={required}
        placeholder={placeholder}
        autoComplete="off"
      />
      <input type="hidden" name="isin" value={selected?.isin ?? ""} />
      <input type="hidden" name="instrument_name" value={selected?.name ?? ""} />
      <ComboboxContent>
        <ComboboxStatus>
          {pending ? "Recherche en cours…" : null}
        </ComboboxStatus>
        <ComboboxEmpty>Aucun ticker trouvé</ComboboxEmpty>
        <ComboboxList>
          {(item: TickerResult) => (
            <ComboboxItem key={item.symbol} value={item}>
              <span className="font-medium">{item.symbol}</span>
              <span className="truncate text-muted-foreground">
                {item.name}
              </span>
              {(item.exchange || item.currency) && (
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {[item.exchange, item.currency].filter(Boolean).join(" · ")}
                </span>
              )}
              {item.isin && (
                <span className="sr-only">ISIN {item.isin}</span>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
