import { advanceRetroPhase, expect, test } from "./retro-fixtures";

test("shares phase timers with a mobile participant and clears them when the phase advances", async ({
  retro,
}) => {
  await retro.createRoom("Timed retro");
  const owner = retro.owner.page;
  const { page: guest } = await retro.joinParticipant("Bobby", {
    viewport: { width: 390, height: 844 },
  });

  await expect(guest.getByRole("button", { name: "Start timer" })).toHaveCount(
    0
  );
  await owner.getByRole("button", { name: "Timer controls" }).click();
  await owner.getByLabel("Timer (minutes)").fill("2");
  await owner.getByRole("button", { name: "Start timer" }).click();
  await expect(guest.getByRole("timer")).toHaveText(/^(2:00|1:59)$/);
  await owner.getByRole("button", { name: "Pause timer" }).click();
  await expect(
    guest.getByRole("status").filter({ hasText: "Timer paused" })
  ).toHaveCount(1);
  await owner.getByRole("button", { name: "Reset timer" }).click();
  await expect(guest.getByRole("timer")).toHaveText("2:00");
  await owner.getByRole("button", { name: "Resume timer" }).click();
  await expect(
    guest.getByRole("status").filter({ hasText: "Timer paused" })
  ).toHaveCount(0);
  await owner.getByRole("button", { name: "Clear timer" }).click();
  await expect(guest.getByRole("timer")).toHaveCount(0);
  await owner.getByRole("button", { name: "Start timer" }).click();
  await expect(guest.getByRole("timer")).toBeVisible();
  await owner.keyboard.press("Escape");
  await advanceRetroPhase(owner, "Reveal and arrange notes");
  await expect(guest.getByRole("timer")).toHaveCount(0);
});

test("recovers a paused Poker timer and announces expiry without revealing votes", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByLabel("Name", { exact: true }).fill("Alice");
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await page.getByRole("button", { name: "Timer controls" }).click();
  await page.getByLabel("Timer (minutes)").fill("2");
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.getByRole("button", { name: "Pause timer" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Timer paused" })
  ).toHaveCount(1);

  const context = await browser.newContext();
  const guest = await context.newPage();
  try {
    await guest.goto(page.url());
    await guest.getByLabel("Name", { exact: true }).fill("Bobby");
    await guest.getByRole("button", { name: "Join room", exact: true }).click();
    await expect(guest.getByRole("timer")).toHaveText(/^(2:00|1:59)$/);
    await guest.reload();
    await expect(
      guest.getByRole("status").filter({ hasText: "Timer paused" })
    ).toHaveCount(1);
    await expect(
      guest.getByRole("button", { name: "Resume timer" })
    ).toHaveCount(0);

    await page.evaluate(() => {
      window.__webSocketClient?.send(
        JSON.stringify({
          event: "phase-timer",
          data: { action: "start", seconds: 1 },
        })
      );
    });
    await expect(
      guest.getByRole("status").filter({ hasText: "Time is up" })
    ).toHaveCount(1);
    await expect(
      guest.getByRole("heading", { name: "Choose your estimate" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Reveal results" }).click();
    await expect(
      guest.getByRole("status").filter({ hasText: "Time is up" })
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
