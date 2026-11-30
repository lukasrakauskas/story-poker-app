import {
  advanceRetroPhase,
  expect,
  readRetroHistorySnapshot,
  seedRetroNotes,
  test,
} from "./retro-fixtures";

test("keeps writing and voting blind until discussion starts", async ({
  retro,
}) => {
  await retro.createRoom("Blind phases");
  const owner = retro.owner;
  const guest = await retro.joinParticipant("Bobby");
  await expect(
    guest.page.getByText("0 notes submitted across the room")
  ).toBeVisible();
  await seedRetroNotes(owner.page, [
    { column: "went-well", text: "Private owner note" },
  ]);
  await expect(
    guest.page.getByText("1 note submitted across the room")
  ).toBeVisible();
  await seedRetroNotes(guest.page, [
    { column: "improve", text: "Private guest note" },
  ]);
  await expect(
    owner.page.getByText("2 notes submitted across the room")
  ).toBeVisible();
  await guest.page.getByRole("button", { name: "Mark writing done" }).click();
  await expect(
    owner.page.getByText("1 of 2 active participants ready")
  ).toBeVisible();
  await expect(
    owner.page.getByText("Private guest note", { exact: true })
  ).toHaveCount(0);
  await expect(
    guest.page.getByText("Private owner note", { exact: true })
  ).toHaveCount(0);

  await advanceRetroPhase(owner.page, "Reveal and arrange notes");
  await advanceRetroPhase(owner.page, "Start voting");
  await guest.page
    .getByRole("button", {
      name: "Vote for note: Private owner note",
      exact: true,
    })
    .click();

  await expect(
    owner.page.getByText("0 of 2 active participants ready · 1 of 2 voted")
  ).toBeVisible();
  await expect(owner.page.getByText("1 vote", { exact: true })).toHaveCount(0);
  await expect(
    guest.page.getByRole("button", {
      name: "Remove vote from note: Private owner note",
      exact: true,
    })
  ).toHaveText("Voted");
  const ownerSnapshot = await readRetroHistorySnapshot(owner.page);
  const guestSnapshot = await readRetroHistorySnapshot(guest.page);
  expect(
    ownerSnapshot.room.notes.find((note) => note.text === "Private owner note")
  ).toMatchObject({ voteCount: null, votedBySelf: false });
  expect(
    guestSnapshot.room.notes.find((note) => note.text === "Private owner note")
  ).toMatchObject({ voteCount: null, votedBySelf: true });
  expect(JSON.stringify(ownerSnapshot)).not.toContain("voterIds");
  expect(JSON.stringify(guestSnapshot)).not.toContain("voterIds");

  await advanceRetroPhase(owner.page, "Start discussion");
  await expect(owner.page.getByText("1 vote", { exact: true })).toBeVisible();
  await expect(guest.page.getByText("1 vote", { exact: true })).toBeVisible();
});
