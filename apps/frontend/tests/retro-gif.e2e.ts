import { readFile } from "node:fs/promises";
import {
  advanceRetroPhase,
  expect,
  readRetroHistorySnapshot,
  test,
} from "./retro-fixtures";

const gifUrl = "https://media.giphy.com/media/example/giphy.gif";
const smallGif = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

test("previews private GIFs, reveals them on demand, and saves their fallback", async ({
  retro,
}) => {
  await retro.createRoom("GIF attachments");
  const { page } = retro.owner;
  const guest = await retro.joinParticipant("Bobby", {
    viewport: { width: 360, height: 780 },
    reducedMotion: "reduce",
  });
  await page.route(gifUrl, (route) =>
    route.fulfill({
      contentType: "image/gif",
      headers: { "access-control-allow-origin": "*" },
      body: smallGif,
    })
  );
  await guest.page.route(gifUrl, (route) => route.fulfill({ status: 404 }));

  const form = page.locator("form").filter({
    has: page.getByRole("button", { name: "Add to went well" }),
  });
  await form.getByLabel("Add a note").fill("Celebration");
  await form.getByText("Add a GIF", { exact: true }).click();
  await form.getByLabel("GIF URL").fill("https://example.org/test.gif");
  await expect(
    form.getByText("Enter a supported HTTPS GIPHY media URL.")
  ).toBeVisible();
  await form.getByLabel("GIF URL").fill(gifUrl);
  await form.getByLabel("GIF description").fill("A celebratory wave");
  const submit = form.getByRole("button", { name: "Add to went well" });
  await expect(submit).toBeDisabled();
  await form.getByRole("button", { name: "Preview GIF" }).click();
  await expect(
    form.getByRole("img", { name: "A celebratory wave" })
  ).toBeVisible();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(
    page.getByText("GIF: A celebratory wave", { exact: true })
  ).toBeVisible();
  await expect(guest.page.getByText("A celebratory wave")).toHaveCount(0);

  await advanceRetroPhase(page, "Reveal and arrange notes");
  await expect(
    guest.page.getByText("GIF: A celebratory wave", { exact: true })
  ).toBeVisible();
  await expect(
    guest.page.getByRole("img", { name: "A celebratory wave" })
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
