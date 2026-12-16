import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  advanceRetroPhase,
  expect,
  readRetroHistorySnapshot,
  test,
} from "./retro-fixtures";

const asset = `https://media.gifs.so/assets/${"a".repeat(64)}`;
const gifUrl = `${asset}.mp4`;
const thumbnail = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

async function mockGifSearch(page: Page, queries: string[]) {
  await page.route("https://gifs.so/api/rest/gifs?*", (route) => {
    const query = new URL(route.request().url()).searchParams.get("query");
    queries.push(query ?? "");
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        items:
          query === "nothing"
            ? []
            : [
                {
                  id: "wave",
                  title: "Wave GIF",
                  description: "A celebratory wave",
                  mp4Url: gifUrl,
                  thumbnailUrl: `${asset}.gif`,
                },
              ],
        nextOffset: null,
      },
    });
  });
  await page.route(`${asset}.gif`, (route) =>
    route.fulfill({ contentType: "image/gif", body: thumbnail })
  );
}

test("searches GIFs, keeps them private until reveal, and saves their fallback", async ({
  retro,
}) => {
  await retro.createRoom("GIF attachments");
  const { page } = retro.owner;
  const guest = await retro.joinParticipant("Bobby", {
    viewport: { width: 360, height: 780 },
    reducedMotion: "reduce",
  });
  const queries: string[] = [];
  await mockGifSearch(page, queries);
  const mediaRequests: string[] = [];
  await page.route(gifUrl, (route) => {
    mediaRequests.push(route.request().url());
    return route.fulfill({ status: 404 });
  });
  await guest.page.route(gifUrl, (route) => route.fulfill({ status: 404 }));

  const form = page.locator("form").filter({
    has: page.getByRole("button", { name: "Add to went well" }),
  });
  await form.getByLabel("Add a note").fill("Celebration");
  await form.getByRole("button", { name: "Add a GIF" }).click();
  const picker = page.getByRole("dialog", { name: "Search GIFs" });
  const search = picker.getByRole("searchbox", { name: "Search GIFs" });
  await search.fill("nothing");
  await search.press("Enter");
  await expect(picker.getByText("No GIFs found.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await search.fill("wave");
  await picker.getByRole("button", { name: "Search", exact: true }).click();
  await picker
    .getByRole("button", { name: "Select GIF: A celebratory wave" })
    .click();
  await expect(picker).toHaveCount(0);
  expect(queries.slice(-2)).toEqual(["nothing", "wave"]);
  await expect(form.getByText("GIF: A celebratory wave")).toBeVisible();
  await form.getByRole("button", { name: "Remove GIF" }).click();
  await expect(form.getByText("GIF: A celebratory wave")).toHaveCount(0);
  await form.getByRole("button", { name: "Add a GIF" }).click();
  await picker
    .getByRole("button", { name: "Select GIF: A celebratory wave" })
    .click();
  const submit = form.getByRole("button", { name: "Add to went well" });
  await submit.click();
  await expect(
    page.getByText("GIF: A celebratory wave", { exact: true })
  ).toBeVisible();
  await expect(guest.page.getByText("A celebratory wave")).toHaveCount(0);
  expect(mediaRequests).toEqual([]);

  await advanceRetroPhase(page, "Reveal and arrange notes");
  await expect(
    guest.page.getByText("GIF: A celebratory wave", { exact: true })
  ).toBeVisible();
  await expect(
    guest.page.getByLabel("A celebratory wave", { exact: true })
  ).toHaveCount(0);
  await guest.page.getByRole("button", { name: "Play GIF" }).click();
  await expect(
    guest.page.getByText("GIF unavailable. A celebratory wave")
  ).toBeVisible();
  await advanceRetroPhase(page, "Start voting");
  await advanceRetroPhase(page, "Start discussion");
  const snapshot = await readRetroHistorySnapshot(page);
  expect(snapshot.room.notes[0]?.gif).toEqual({
    url: gifUrl,
    alt: "A celebratory wave",
  });

  await advanceRetroPhase(page, "Close retrospective");
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export Markdown", exact: true })
    .click();
  const download = await downloadPromise;
  expect(await readFile(await download.path(), "utf8")).toContain(
    "Celebration (GIF: A celebratory wave)"
  );
});
