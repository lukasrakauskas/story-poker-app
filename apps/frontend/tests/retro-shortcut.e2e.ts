import { advanceRetroTo, expect, test } from "./retro-fixtures";

test("submits notes, comments and actions with a modifier and Enter", async ({
  retro,
}) => {
  await retro.createRoom("Keyboard room");
  const { page } = retro.owner;
  const note = page.getByLabel("Add a note", { exact: true }).first();
  await note.fill("First line");
  await note.press("Enter");
  await expect(note).toHaveValue("First line\n");
  await expect(page.getByRole("article")).toHaveCount(0);
  await note.press("Control+Enter");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(note).toHaveValue("");
  await expect(note).toBeFocused();
  await page.keyboard.type("Second note");
  await page.keyboard.press("Meta+Enter");
  await expect(page.getByRole("article")).toHaveCount(2);

  await advanceRetroTo(page, "discuss");
  await page.getByRole("button", { name: "Add comment" }).first().click();
  const comment = page.getByLabel("Comment", { exact: true });
  await comment.fill("Keyboard comment");
  await comment.press("Control+Enter");
  await expect(
    page
      .getByRole("region", { name: "Note comments" })
      .getByRole("listitem")
      .getByText("Keyboard comment", { exact: true })
  ).toBeVisible();
  const action = page
    .getByRole("form", { name: "New action", exact: true })
    .getByLabel("Next step", { exact: true });
  await action.fill("Keyboard action");
  await action.press("Control+Enter");
  await expect(
    page
      .getByRole("listitem")
      .getByText("Keyboard action", { exact: true })
      .last()
  ).toBeVisible();
});
