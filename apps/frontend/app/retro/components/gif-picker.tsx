"use client";

import { useEffect, useState } from "react";
import { ImagePlay, Search } from "lucide-react";
import type { RetroGif } from "shared/retrospective";
import { Button } from "ui/components/button";
import { Input } from "ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "ui/components/popover";
import {
  GifSearchError,
  searchGifs,
  type GifSearchResult,
} from "../../../lib/gif-search";

export function GifPicker({
  disabled,
  onSelect,
}: {
  disabled: boolean;
  onSelect: (gif: RetroGif) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled}
          aria-label="Add a GIF"
          title="Add a GIF"
        >
          <ImagePlay aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Search GIFs"
        className="w-80 max-w-[calc(100vw-2rem)] space-y-3 p-3"
      >
        <GifSearch
          onSelect={(gif) => {
            onSelect(gif);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function GifSearch({ onSelect }: { onSelect: (gif: RetroGif) => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ query: "", offset: 0 });
  const [results, setResults] = useState<GifSearchResult[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    searchGifs(search.query, search.offset, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setResults((current) => {
          if (!search.offset) return page.results;
          const known = new Set(current.map((item) => item.id));
          return [
            ...current,
            ...page.results.filter((item) => !known.has(item.id)),
          ];
        });
        setNextOffset(page.nextOffset);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          failure instanceof GifSearchError
            ? failure.message
            : "GIF search is unavailable."
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, [search]);

  function start(offset: number) {
    setError(null);
    setLoading(true);
    if (!offset) {
      setResults([]);
      setNextOffset(null);
    }
    setSearch({ query: offset ? search.query : query.trim(), offset });
  }

  return (
    <>
      <div className="flex gap-2">
        <Input
          type="search"
          aria-label="Search GIFs"
          placeholder="Search gifs.so"
          maxLength={100}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            start(0);
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Search"
          onClick={() => start(0)}
        >
          <Search aria-hidden="true" />
        </Button>
      </div>
      <div className="max-h-64 space-y-2 overflow-y-auto overscroll-contain">
        {results.length > 0 && (
          <ul aria-label="GIF results" className="grid grid-cols-3 gap-1">
            {results.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-label={`Select GIF: ${item.gif.alt}`}
                  title={item.gif.alt}
                  className="block aspect-square w-full overflow-hidden rounded border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  onClick={() => onSelect(item.gif)}
                >
                  {/* eslint-disable-next-line next/no-img-element -- Thumbnails come directly from the GIF provider. */}
                  <img
                    src={item.thumbnailUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
        <output className="block text-sm text-muted-foreground empty:hidden">
          {loading
            ? "Loading GIFs…"
            : !error && !results.length
              ? "No GIFs found."
              : null}
        </output>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {nextOffset !== null && !loading && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="w-full"
            onClick={() => start(nextOffset)}
          >
            Show more
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        GIFs from{" "}
        <a
          href="https://gifs.so"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4"
        >
          gifs.so
        </a>
      </p>
    </>
  );
}
