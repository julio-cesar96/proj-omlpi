"use client";

import { useEffect, useRef, useState } from "react";

export interface SelectedUploadLocale {
  id: number;
  name: string;
  state?: string;
  hasPlan: boolean;
}

interface SearchItem {
  id: number;
  name: string;
  state?: string;
  type: "city" | "state";
}

interface Props {
  selected: SelectedUploadLocale | null;
  onSelect: (locale: SelectedUploadLocale | null) => void;
  disabled?: boolean;
  error?: string;
}

function formatSelected(locale: SelectedUploadLocale): string {
  return `${locale.name}${locale.state ? ` (${locale.state})` : ""}`;
}

export function UploadPlanoLocaleField({
  selected,
  onSelect,
  disabled,
  error,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchItem[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const inputValue = selected ? formatSelected(selected) : query;

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || selected || trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/locales?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as SearchItem[];
          setResults(data);
        }
      } catch {
        // Ignora abort ou falha transitória
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, selected]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  async function handleChoose(item: SearchItem) {
    setOpen(false);
    setQuery(`${item.name}${item.state ? ` (${item.state})` : ""}`);

    let hasPlan = false;
    try {
      const res = await fetch(`/api/locales?id=${item.id}`);
      if (res.ok) {
        const detail = (await res.json()) as { hasPlan?: boolean };
        hasPlan = Boolean(detail.hasPlan);
      }
    } catch {
      // Se falhar, o servidor ainda valida no POST /api/upload-plan
    }

    onSelect({
      id: item.id,
      name: item.name,
      state: item.state,
      hasPlan,
    });
  }

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      <label
        htmlFor="upload-locale"
        className="text-sm font-medium text-foreground"
      >
        Município ou Estado <span className="text-destructive">*</span>
      </label>
      <input
        id="upload-locale"
        type="text"
        value={inputValue}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          const val = e.target.value;
          setQuery(val);
          setOpen(true);
          if (val.trim().length < 2) setResults([]);
          if (selected) onSelect(null);
        }}
        placeholder="Digite o nome do município ou estado..."
        aria-describedby={error ? "upload-locale-error" : undefined}
        className={[
          "w-full px-4 py-2.5 rounded-lg border text-sm bg-input-background",
          "focus:outline-2 focus:outline-ring transition-colors",
          error ? "border-destructive" : "border-border",
        ].join(" ")}
      />

      {open && !selected && query.trim().length >= 2 && (
        <ul
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-border bg-white shadow-lg divide-y divide-border/50"
        >
          {searching && results.length === 0 && (
            <li className="px-3.5 py-2.5 text-xs text-muted-foreground">
              Buscando localidades...
            </li>
          )}
          {!searching && results.length === 0 && (
            <li className="px-3.5 py-2.5 text-xs text-muted-foreground">
              Nenhuma localidade encontrada.
            </li>
          )}
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleChoose(item)}
                className="w-full text-left px-3.5 py-2.5 text-sm hover:bg-muted transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="font-medium text-foreground">
                  {item.name}
                  {item.type === "city" && item.state ? ` — ${item.state}` : ""}
                </span>
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {item.type === "state" ? "Estado" : "Município"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p id="upload-locale-error" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
