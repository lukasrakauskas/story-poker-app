import { expect, test } from "@playwright/test";

test("keeps planning controls fixed while a long participant list scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto("/");
  await page.getByLabel("Name", { exact: true }).fill("Alice");
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  const reveal = page.getByRole("button", { name: "Reveal results" });
  await expect(reveal).toBeVisible();

  const port = process.env.PLAYWRIGHT_BACKEND_PORT ?? "4000";
  await page.evaluate(async (port) => {
    const room = location.pathname.slice(1);
    for (let index = 0; index < 12; index++) {
      await new Promise<void>((resolve, reject) => {
        const socket = new WebSocket(`ws://localhost:${port}`);
        socket.addEventListener("error", reject, { once: true });
        socket.addEventListener("open", () =>
          socket.send(
            JSON.stringify({
              event: "join-room",
              data: { room, name: `Participant ${index + 1}` },
            })
          )
        );
        socket.addEventListener("message", ({ data }) => {
          const { event } = JSON.parse(data);
          if (event === "room-joined") resolve();
          if (event === "is-alive")
            socket.send(JSON.stringify({ event: "keep-alive" }));
        });
      });
    }
  }, port);

  const list = page.getByRole("list", { name: "People in the room" });
  await expect(list.getByRole("listitem")).toHaveCount(13);
  const revealBefore = await reveal.boundingBox();
  expect(revealBefore).not.toBeNull();
  expect(revealBefore!.y + revealBefore!.height).toBeLessThan(600);
  await list.focus();
  await expect(list).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect
    .poll(() => list.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  expect(await reveal.boundingBox()).toEqual(revealBefore);
});
