import { expect, test, type Page } from "@playwright/test";

async function expectSocialMetadata(
  page: Page,
  expected: { title: string; description: string; url: string }
) {
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    expected.title
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    expected.description
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    expected.url
  );
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    "content",
    expected.title
  );
  await expect(
    page.locator('meta[name="twitter:description"]')
  ).toHaveAttribute("content", expected.description);
}

test("Poker and retrospective pages publish route-specific social metadata", async ({
  page,
}) => {
  await page.goto("/");
  await expectSocialMetadata(page, {
    title: "Story Poker",
    description: "Create or join a planning room",
    url: "http://localhost:3001",
  });

  const retrospective = {
    title: "Retrospective | Story Poker",
    description:
      "Reflect together, choose priorities, and leave with clear actions. Rooms expire after two hours.",
  };
  await page.goto("/retro");
  await expectSocialMetadata(page, {
    ...retrospective,
    url: "http://localhost:3001/retro",
  });

  await page.goto("/retro/sprint-42");
  await expectSocialMetadata(page, {
    ...retrospective,
    url: "http://localhost:3001/retro/sprint-42",
  });
});

for (const [kind, path] of [
  ["poker", "/poker-qr-room"],
  ["retro", "/retro/retro-qr-room"],
]) {
  test(`${kind} preview QR points to the canonical room`, async ({ page }) => {
    const { default: decodeQr } = await import("jsqr");
    await page.goto(`${path}?password=secret&next=example`);
    const canonical = new URL(path, page.url()).href;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      canonical
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      canonical
    );
    const imageUrl = await page
      .locator('meta[property="og:image"]')
      .getAttribute("content");
    expect(imageUrl).not.toBeNull();
    expect(new URL(imageUrl!).pathname).toBe("/og");
    expect(imageUrl).not.toContain("secret");
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      "content",
      imageUrl!
    );

    const imageResponse = await page.request.get(imageUrl!);
    expect(imageResponse.ok()).toBeTruthy();
    expect(imageResponse.headers()["content-type"]).toContain("image/png");
    const imageData = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 315;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      return {
        pixels: Array.from(pixels.data),
        width: canvas.width,
        height: canvas.height,
      };
    }, imageUrl!);
    const qr = decodeQr(
      Uint8ClampedArray.from(imageData.pixels),
      imageData.width,
      imageData.height
    );
    expect(qr?.data).toBe(canonical);
  });
}
