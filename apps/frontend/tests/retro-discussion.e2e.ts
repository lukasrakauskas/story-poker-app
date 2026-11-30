import { readFile } from "node:fs/promises";
import {
  advanceRetroPhase,
  advanceRetroTo,
  expect,
  seedRetroNotes,
  test,
} from "./retro-fixtures";

test("shares participant comments and opens a promoted action's source from mobile and history", async ({
  page,
  retro,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await retro.createRoom("Retro discussion");
  const { page: guest } = await retro.joinParticipant("Bobby");
  const noteText = "Document our review process";
  const commentText = "Publish the review checklist";
  await seedRetroNotes(page, [{ column: "ideas", text: noteText }]);
  await advanceRetroTo(page, "discuss");

  await guest.getByRole("button", { name: "Add comment", exact: true }).click();
  await expect(guest.getByLabel("Comment", { exact: true })).toBeFocused();
  await guest.getByLabel("Comment", { exact: true }).fill(commentText);
  await guest
    .getByRole("button", { name: "Post comment", exact: true })
    .click();
  const comments = page.getByRole("region", { name: "Note comments" });
  await expect(comments.getByText("Bobby", { exact: true })).toBeVisible();
  await expect(comments.getByText(commentText, { exact: true })).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Promote to action" })
  ).toHaveCount(0);
  await comments.getByRole("button", { name: "Promote to action" }).click();
  await expect(comments.getByText("Promoted to action item")).toBeVisible();

  await page.getByRole("button", { name: "Create action from note" }).click();
  const linkedEditor = page.getByRole("form", { name: "New action from note" });
  await linkedEditor
    .getByLabel("Next step")
    .fill("Assign checklist maintenance");
  await linkedEditor
    .getByRole("button", { name: "Add action", exact: true })
    .click();

  await page.getByRole("button", { name: /Action items · 2/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("link", { name: `Note: ${noteText}` })
  ).toBeVisible();
  await sheet
    .getByRole("link", { name: `Comment by Bobby on ${noteText}` })
    .click();
  await expect(sheet).toHaveCount(0);
  await expect(comments.getByRole("listitem")).toBeFocused();

  await guest.reload();
  await guest
    .getByRole("button", { name: "Continue as Bobby", exact: true })
    .click();
  await expect(guest.getByText("Promoted to action item")).toBeVisible();

  await advanceRetroPhase(page, "Close retrospective");
  await page
    .getByRole("link", { name: "Previous retrospectives", exact: true })
    .click();
  const historySource = page.getByRole("link", {
    name: `Comment by Bobby on ${noteText}`,
  });
  await historySource.click();
  await expect(
    page.getByRole("region", { name: "Note comments" })
  ).toContainText(commentText);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export JSON" }).click(),
  ]);
  const exported = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(exported.actions[0].source).toMatchObject({
    kind: "comment",
    id: exported.notes[0].comments[0].id,
    noteId: exported.notes[0].id,
    authorName: "Bobby",
  });
  expect(exported.actions[1].source).toMatchObject({
    kind: "note",
    id: exported.notes[0].id,
  });
});
