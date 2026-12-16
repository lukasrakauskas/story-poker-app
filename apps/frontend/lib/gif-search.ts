import {
  RETRO_GIF_MAX_ALT_LENGTH,
  retroGifUrlSchema,
} from "shared/retrospective";
import type { RetroGif } from "shared/retrospective";
import { z } from "zod";

const searchUrl = "https://gifs.so/api/rest/gifs";
const pageSize = 12;

const resultSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  description: z.string().nullish(),
  mp4Url: retroGifUrlSchema,
  thumbnailUrl: z
    .string()
    .regex(
      /^https:\/\/media\.gifs\.so\/assets\/[a-f0-9]{64}\.(?:gif|png|webp|jpg)$/
    ),
});
const responseSchema = z.object({
  items: z.array(z.unknown()),
  nextOffset: z.number().int().positive().nullish(),
});

export type GifSearchResult = {
  id: string;
  thumbnailUrl: string;
  gif: RetroGif;
};

export class GifSearchError extends Error {}

export async function searchGifs(
  query: string,
  offset: number,
  signal: AbortSignal
): Promise<{ results: GifSearchResult[]; nextOffset: number | null }> {
  const url = new URL(searchUrl);
  if (query) url.searchParams.set("query", query);
  url.searchParams.set("limit", String(pageSize));
  url.searchParams.set("offset", String(offset));
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  if (response.status === 429)
    throw new GifSearchError("Too many GIF searches. Try again later.");
  if (!response.ok) throw new GifSearchError("GIF search is unavailable.");
  const body = responseSchema.parse(await response.json());
  return {
    results: body.items.flatMap((item) => {
      const parsed = resultSchema.safeParse(item);
      if (!parsed.success) return [];
      const { id, title, description, mp4Url, thumbnailUrl } = parsed.data;
      const alt = (description?.trim() || title.trim() || "GIF")
        .slice(0, RETRO_GIF_MAX_ALT_LENGTH)
        .trim();
      return [{ id, thumbnailUrl, gif: { url: mp4Url, alt } }];
    }),
    nextOffset: body.nextOffset ?? null,
  };
}
