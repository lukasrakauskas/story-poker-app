import { advanceRetroTo, expect, seedRetroNotes, test } from "./retro-fixtures";

test("keeps the room status and note actions usable on desktop and mobile", async ({
  retro,
}, testInfo) => {
  await retro.createRoom("Responsive room");
  const page = retro.owner.page;
  await seedRetroNotes(page, [
    { column: "went-well", text: "Responsive note" },
  ]);
  const status = page.getByRole("region", { name: "Room status" });
  const desktopBoard = page.getByLabel("Retrospective notes", { exact: true });
  const desktopStatusBox = (await status.boundingBox())!;
  const desktopBoardBox = (await desktopBoard.boundingBox())!;
  expect(desktopStatusBox.x).toBeGreaterThan(desktopBoardBox.x);
  await page.screenshot({
    path: testInfo.outputPath("retro-responsive-desktop.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileStatusBox = (await status.boundingBox())!;
  const mobileBoardBox = (await desktopBoard.boundingBox())!;
  expect(mobileStatusBox.y).toBeLessThan(mobileBoardBox.y);
  const noteActions = page.getByRole("button", {
    name: "Actions for note: Responsive note",
    exact: true,
  });
  await noteActions.click();
  await expect(
    page.getByRole("menuitem", { name: "Edit", exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("retro-responsive-mobile.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(noteActions).toBeFocused();
});

test("keeps the sidebar in view and inside the window while the discussion scrolls", async ({
  retro,
}) => {
  await retro.createRoom("Sidebar room");
  const page = retro.owner.page;
  await page.setViewportSize({ width: 1440, height: 800 });
  await seedRetroNotes(
    page,
    Array.from({ length: 12 }, (_, index) => ({
      column: "ideas" as const,
      text: `Topic ${index + 1}`,
    }))
  );
  await advanceRetroTo(page, "discuss");
  const sidebar = page.getByRole("complementary", {
    name: "Room information and actions",
  });
  const before = (await sidebar.boundingBox())!;
  const last = page.getByRole("article").last();
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await sidebar.boundingBox()).toEqual(before);
  expect(before.y + before.height).toBeLessThanOrEqual(800);
  expect(before.y + before.height).toBeGreaterThan(760);
  expect(
    await page
      .locator("#app-content")
      .evaluate((element) => element.scrollHeight <= element.clientHeight)
  ).toBe(true);
});
