import { expect, type Page } from "@playwright/test";

export const PASSWORD = "hookline-demo-123";

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

// Seeded report ids (supabase/seed.sql)
export const NORTHGATE_BEC = "c0000000-0000-4000-8000-000000000001";
export const NORTHGATE_STAFF2 = "c0000000-0000-4000-8000-000000000003";
export const HARBOUR_ONLY = "c0000000-0000-4000-8000-000000000099";
