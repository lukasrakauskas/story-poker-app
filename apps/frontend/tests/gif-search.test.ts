import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { retroGifUrlSchema } from "shared/retrospective";
import { searchGifs } from "../lib/gif-search";

const originalFetch = globalThis.fetch;
const hash = "a".repeat(64);
const item = {
  id: "clap",
  title: "Clap GIF",
  description: "A cat claps",
  mp4Url: `https://media.gifs.so/assets/${hash}.mp4`,
  thumbnailUrl: `https://media.gifs.so/assets/${hash}.png`,
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("GIF search sends only the query and keeps usable provider results", async () => {
  let requested: URL | undefined;
  let options: RequestInit | undefined;
  globalThis.fetch = (async (input: URL, init: RequestInit) => {
    requested = input;
    options = init;
    return Response.json({
      items: [
        item,
        { ...item, id: "untitled", description: "x".repeat(200) },
        { ...item, id: "no-video", mp4Url: undefined },
        { ...item, id: "foreign", thumbnailUrl: "https://example.org/a.png" },
      ],
      sponsors: [{ id: "ad" }],
      nextOffset: 12,
    });
  }) as typeof fetch;
  const page = await searchGifs("slow clap", 0, new AbortController().signal);
  assert.equal(requested?.origin, "https://gifs.so");
  assert.equal(requested?.searchParams.get("query"), "slow clap");
  assert.equal(options?.credentials, "omit");
  assert.equal(options?.referrerPolicy, "no-referrer");
  assert.equal(page.nextOffset, 12);
  assert.deepEqual(
    page.results.map((result) => result.id),
    ["clap", "untitled"]
  );
  assert.deepEqual(page.results[0].gif, {
    url: item.mp4Url,
    alt: "A cat claps",
  });
  assert.equal(page.results[1].gif.alt.length, 160);
});

test("GIF search explains the provider rate limit", async () => {
  globalThis.fetch = (async () =>
    new Response("{}", { status: 429 })) as unknown as typeof fetch;
  await assert.rejects(
    searchGifs("", 0, new AbortController().signal),
    /Too many GIF searches/
  );
});

test("notes accept gifs.so videos and earlier GIPHY links only", () => {
  for (const [url, valid] of [
    [item.mp4Url, true],
    ["https://media.giphy.com/media/example/giphy.gif", true],
    [`https://media.gifs.so/assets/${hash}.gif`, false],
    [`https://media.gifs.so.example.org/assets/${hash}.mp4`, false],
    [`${item.mp4Url}?a=1`, false],
  ] as const)
    assert.equal(retroGifUrlSchema.safeParse(url).success, valid, url);
});
