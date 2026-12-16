import { RETRO_GIF_MAX_BYTES, retroGifUrlSchema } from "shared/retrospective";

const MAX_DIMENSION = 1_280;

export async function loadRetroGif(url: string, signal: AbortSignal) {
  const response = await fetch(retroGifUrlSchema.parse(url), {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  const type = response.headers.get("content-type");
  if (
    !response.ok ||
    !response.body ||
    (type !== "image/gif" && type !== "video/mp4") ||
    Number(response.headers.get("content-length")) > RETRO_GIF_MAX_BYTES
  ) {
    await response.body?.cancel();
    throw new Error("GIF is unavailable or too large.");
  }

  // The response length can be absent, so also enforce the limit as bytes arrive.
  const reader = response.body.getReader();
  const buffer = new Uint8Array(RETRO_GIF_MAX_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > buffer.byteLength) {
        await reader.cancel();
        throw new Error("GIF is too large.");
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  if (type === "video/mp4") {
    if (new TextDecoder().decode(buffer.subarray(4, 8)) !== "ftyp")
      throw new Error("GIF video has an invalid header.");
    return new Blob([buffer.subarray(0, length)], { type });
  }

  const signature = new TextDecoder().decode(buffer.subarray(0, 6));
  const header = new DataView(buffer.buffer);
  const width = header.getUint16(6, true);
  const height = header.getUint16(8, true);

  if (
    length < 13 ||
    (signature !== "GIF87a" && signature !== "GIF89a") ||
    !width ||
    !height ||
    width > MAX_DIMENSION ||
    height > MAX_DIMENSION
  ) {
    throw new Error("GIF has an invalid header or dimensions.");
  }

  return new Blob([buffer.subarray(0, length)], { type: "image/gif" });
}
