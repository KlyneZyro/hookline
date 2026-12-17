import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { HARBOUR_ONLY, NORTHGATE_BEC, NORTHGATE_STAFF2, signIn } from "./helpers";

const phish = readFileSync(join(__dirname, "..", "tests", "fixtures", "credential-phish.eml"), "utf8");

test("anonymous visitors are sent to sign in", async ({ page }) => {
  await page.goto("/app/reports/" + NORTHGATE_BEC);
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Freports%2F/);
});

test("open redirect via ?next is refused", async ({ page }) => {
  await page.goto("/login?next=//evil.example");
  await page.getByLabel("Email").fill("staff@northgate.test");
  await page.getByLabel("Password").fill("hookline-demo-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("http://127.0.0.1:3000/app");
});

test("wrong password gives a generic error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("staff@northgate.test");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("a reporter submits a phish and only sees their own reports", async ({ page }) => {
  await signIn(page, "staff@northgate.test");
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();

  await page.getByRole("link", { name: "Report an email" }).first().click();
  await page.getByLabel("Raw email (headers + body)").fill(phish);
  await expect(page.getByText("Lookalike domain")).toBeVisible(); // live preview
  await page.getByRole("button", { name: "Submit report" }).click();

  await expect(page).toHaveURL(/\/app\/reports\/[0-9a-f-]+\?submitted=1/);
  await expect(page.getByText("your report was sent to your security team")).toBeVisible();
  await expect(page.getByText("high100").first()).toBeVisible();
  await expect(page.getByText("Triage", { exact: true })).toHaveCount(0);

  // Another reporter's report and another tenant's report both 404.
  for (const id of [NORTHGATE_STAFF2, HARBOUR_ONLY]) {
    await page.goto("/app/reports/" + id);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
});

test("an analyst triages a report and the change is audited", async ({ page }) => {
  await signIn(page, "analyst@northgate.test");
  await expect(page.getByRole("heading", { name: "Report queue" })).toBeVisible();
  await expect(page.getByText("High risk open")).toBeVisible();

  await page.goto("/app/reports/" + NORTHGATE_BEC);
  await expect(page.getByText("Payment or bank-detail change request")).toBeVisible();
  await expect(page.getByText(/reported .* by staff@northgate\.test/)).toBeVisible();

  await page.getByLabel("Status").selectOption("confirmed_phish");
  await page.getByLabel("Analyst note").fill("Called the firm on a known number: details were not changed.");
  await page.getByRole("button", { name: "Save triage" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");

  await page.reload();
  await expect(page.getByText("Status New → Confirmed phish by you")).toBeVisible();

  await page.goto("/app?status=confirmed_phish");
  await expect(page.getByRole("link", { name: /updated bank details/ })).toBeVisible();
});

test("tenants are isolated even for admins", async ({ page }) => {
  await signIn(page, "admin@harbourlaw.test");
  await expect(page.getByText("Harbour Law LLP").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /updated bank details/ })).toHaveCount(0);
  await page.goto("/app/reports/" + NORTHGATE_BEC);
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
});

test("only admins see the team page", async ({ page }) => {
  await signIn(page, "analyst@northgate.test");
  await page.goto("/app/team");
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, "admin@northgate.test");
  await page.goto("/app/team");
  await expect(page.getByRole("cell", { name: "staff2@northgate.test" })).toBeVisible();
});
