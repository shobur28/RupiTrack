import { test as setup, expect } from "@playwright/test";
import path from "path";

const AUTH_FILE = path.join(__dirname, ".auth/user.json");

setup("authenticate supabase user", async ({ page }) => {
  const email = process.env.QA_EMAIL;
  const password = process.env.QA_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Set QA_EMAIL dan QA_PASSWORD di env sebelum menjalankan auth setup."
    );
  }

  await page.goto("/login");

  const emailInput = page
    .locator('input[type="email"]')
    .or(page.getByPlaceholder(/email/i))
    .first();
  await emailInput.fill(email);

  const passwordInput = page
    .locator('input[type="password"]')
    .or(page.getByPlaceholder(/password|kata sandi/i))
    .first();
  await passwordInput.fill(password);

  await page
    .locator('button[type="submit"]')
    .or(page.getByRole("button", { name: /masuk sekarang|login|sign in/i }))
    .first()
    .click();

  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 20_000,
  });
  await expect(page).not.toHaveURL(/\/login/);

  await page.context().storageState({ path: AUTH_FILE });
});