import { expect, type Page } from "@playwright/test";

async function chooseHistory(page: Page, label: string) {
  const choice = page.getByRole("region", {
    name: "Keep a copy in this browser",
    exact: true,
  });
  await expect(choice).toBeVisible();
  await choice
    .getByLabel("Keep a copy in this browser", { exact: true })
    .selectOption({ label });
  await choice.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(choice).toHaveCount(0);
}

export function chooseRecoveryHistory(page: Page) {
  return chooseHistory(page, "Progress and final result");
}

export function chooseNoHistory(page: Page) {
  return chooseHistory(page, "Do not save");
}

export function chooseFinalOnlyHistory(page: Page) {
  return chooseHistory(page, "Final result only");
}
