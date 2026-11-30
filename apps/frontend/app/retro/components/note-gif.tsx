"use client";

import { useEffect, useId, useState } from "react";
import {
  RETRO_GIF_MAX_ALT_LENGTH,
  retroGifSchema,
  retroGifUrlSchema,
  type RetroGif,
} from "shared/retrospective";
import { Button } from "ui/components/button";
import { Input } from "ui/components/input";
import { Label } from "ui/components/label";
import { loadRetroGif } from "../../../lib/retro-gif";

export function useNoteGifDraft() {
  const [fields, setFields] = useState<RetroGif>({ url: "", alt: "" });
  const [originalUrl, setOriginalUrl] = useState("");
  const [previewedUrl, setPreviewedUrl] = useState("");
  const parsed = retroGifSchema.safeParse(fields);
  const url = fields.url.trim();
  return {
    fields,
    setFields,
    setPreviewedUrl,
    gif: parsed.data,
    hasFields: !!(fields.url || fields.alt),
    canSave:
      (!url && !fields.alt.trim()) ||
      (parsed.success && (url === originalUrl || url === previewedUrl)),
    reset(gif?: RetroGif) {
      setFields(gif ?? { url: "", alt: "" });
      setOriginalUrl(gif?.url ?? "");
      setPreviewedUrl("");
    },
  };
}

export function NoteGifEditor({
  draft,
  disabled,
  onDraftChange,
}: {
  draft: ReturnType<typeof useNoteGifDraft>;
  disabled: boolean;
  onDraftChange?: (hasDraft: boolean) => void;
}) {
  const id = useId();
  const source = retroGifUrlSchema.safeParse(draft.fields.url);
  function update(fields: RetroGif) {
    draft.setFields(fields);
    onDraftChange?.(!!(fields.url || fields.alt));
  }

  return (
    <details className="space-y-2 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">
        {draft.fields.url ? "GIF attachment" : "Add a GIF"}
      </summary>
      <div className="space-y-2">
        <Label htmlFor={`${id}-url`}>GIF URL</Label>
        <Input
          id={`${id}-url`}
          type="url"
          value={draft.fields.url}
          onChange={(event) =>
            update({ ...draft.fields, url: event.target.value })
          }
          aria-describedby={`${id}-help`}
          maxLength={2048}
          disabled={disabled}
        />
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          Use a direct GIPHY link ending in .gif (up to 2 MB). Preview new GIFs
          before saving.
        </p>
        {!!draft.fields.url.trim() && !source.success && (
          <output className="block text-xs text-destructive">
            Enter a supported HTTPS GIPHY media URL.
          </output>
        )}
        <Label htmlFor={`${id}-alt`}>GIF description</Label>
        <Input
          id={`${id}-alt`}
          value={draft.fields.alt}
          onChange={(event) =>
            update({ ...draft.fields, alt: event.target.value })
          }
          maxLength={RETRO_GIF_MAX_ALT_LENGTH}
          required={source.success}
          disabled={disabled}
        />
        {source.success && (
          <NoteGif
            key={source.data}
            gif={{ url: source.data, alt: draft.fields.alt || "GIF preview" }}
            preview
            onLoad={() => draft.setPreviewedUrl(source.data)}
          />
        )}
        {draft.hasFields && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => update({ url: "", alt: "" })}
          >
            Remove GIF
          </Button>
        )}
      </div>
    </details>
  );
}

export function NoteGif({
  gif,
  preview = false,
  onLoad,
}: {
  gif: RetroGif;
  preview?: boolean;
  onLoad?: () => void;
}) {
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
        {playing ? "Hide GIF" : preview ? "Preview GIF" : "Play GIF"}
      </Button>
      <div id={id} hidden={!playing}>
        {playing && <GifImage key={gif.url} gif={gif} onLoad={onLoad} />}
      </div>
    </div>
  );
}

function GifImage({ gif, onLoad }: { gif: RetroGif; onLoad?: () => void }) {
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void loadRetroGif(gif.url, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImage(objectUrl);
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
  if (!image) return <output className="block text-sm">Loading GIF…</output>;
  return (
    // eslint-disable-next-line next/no-img-element -- Render the locally validated animation blob.
    <img
      src={image}
      alt={gif.alt}
      className="h-auto max-h-48 w-auto max-w-full rounded object-contain"
      onLoad={onLoad}
      onError={() => setFailed(true)}
    />
  );
}
