import { useEffect, useId, useMemo, useState } from "react";
import type { CountryRef } from "../engine/types";

/** Type-to-search country combobox. The map can also set the value; the text then follows it. */
export default function CountryPicker({ countries, value, onChange, disabled, testId }: { countries: CountryRef[]; value: string; onChange: (code: string) => void; disabled?: boolean; testId?: string }) {
  const id = useId();
  const selected = countries.find((c) => c.code === value);
  const [text, setText] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => { if (selected) setText(selected.name); }, [selected]);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q || q === selected?.name.toLowerCase()) return countries.slice(0, 7);
    const starts = countries.filter((c) => c.name.toLowerCase().startsWith(q));
    const has = countries.filter((c) => !starts.includes(c) && c.name.toLowerCase().includes(q));
    return [...starts, ...has].slice(0, 7);
  }, [text, countries, selected?.name]);

  const choose = (c: CountryRef) => { onChange(c.code); setText(c.name); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(matches.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && open && matches[active]) { e.preventDefault(); choose(matches[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        className="field" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active].code}` : undefined} aria-label="Country of origin"
        placeholder="Type a country" value={text} disabled={disabled} data-testid={testId}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); if (value) onChange(""); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={onKey}
      />
      {open && !disabled && matches.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="panel absolute inset-x-0 bottom-[calc(100%+6px)] z-30 max-h-72 overflow-auto p-1.5 sm:bottom-auto sm:top-[calc(100%+6px)]">
          {matches.map((c, k) => (
            <li key={c.code} id={`${id}-${c.code}`} role="option" aria-selected={k === active}
              onMouseDown={(e) => { e.preventDefault(); choose(c); }} onMouseEnter={() => setActive(k)}
              className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 ${k === active ? "bg-[var(--bg-2)]" : ""}`}>
              <span>{c.name}</span><span className="text-sm text-[var(--muted)]">{c.region}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
