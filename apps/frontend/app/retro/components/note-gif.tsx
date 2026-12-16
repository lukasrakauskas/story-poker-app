"use client";

import { useEffect, useId, useState } from "react";
import type { RetroGif } from "shared/retrospective";
import { Button } from "ui/components/button";
import { loadRetroGif } from "../../../lib/retro-gif";

export function NoteGifDraft({
  gif,
  disabled,
  onRemove,
}: {
  gif: RetroGif;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-1.5 rounded-md border bg-background p-2">
      <NoteGif key={gif.url} gif={gif} />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={onRemove}
      >
        Remove GIF
      </Button>
    </div>
  );
}

export function NoteGif({ gif }: { gif: RetroGif }) {
  const [playing, setPlaying] = useState(false);
  const id = useId();

  return (
    <div className="space-y-1.5">
      {!playing && (
        <p className="text-sm text-muted-foreground break-words">
          GIF: {gif.alt}
        </p>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={playing}
        aria-controls={id}
        onClick={() => setPlaying((active) => !active)}
      >
        {playing ? "Hide GIF" : "Play GIF"}
      </Button>
      <div id={id} hidden={!playing}>
        {playing && <GifMedia key={gif.url} gif={gif} />}
      </div>
    </div>
  );
}

function GifMedia({ gif }: { gif: RetroGif }) {
  const [media, setMedia] = useState<{ url: string; video: boolean } | null>(
    null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void loadRetroGif(gif.url, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setMedia({ url: objectUrl, video: blob.type === "video/mp4" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [gif.url]);

  if (failed) {
    return (
      <output className="block break-words text-sm text-muted-foreground">
        GIF unavailable. {gif.alt}
      </output>
    );
  }
  if (!media) return <output className="block text-sm">Loading GIF…</output>;
  if (media.video)
    return (
      <video
        src={media.url}
        aria-label={gif.alt}
        className="h-auto max-h-48 w-auto max-w-full rounded object-contain"
        autoPlay
        loop
        muted
        playsInline
        onError={() => setFailed(true)}
      />
    );
  return (
    // eslint-disable-next-line next/no-img-element -- Render the locally validated animation blob.
    <img
      src={media.url}
      alt={gif.alt}
      className="h-auto max-h-48 w-auto max-w-full rounded object-contain"
      onError={() => setFailed(true)}
    />
  );
}
