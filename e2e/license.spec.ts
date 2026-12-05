import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { dialog, expect, field, invalid, test } from "./fixtures.ts";

const file = "public/site/config/.license";

const activate = (page: Page) =>
	page
		.getByRole("navigation", { name: "Menu" })
		.getByRole("button", { exact: true, name: "Activate" });

const bubble = (page: Page) => page.locator(".k-activation");

const license = () =>
	existsSync(file) === true ? JSON.parse(readFileSync(file, "utf8")) : null;

const stat = (page: Page) =>
	page
		.getByRole("main")
		.locator(".k-stat")
		.filter({ has: page.locator("dt", { hasText: "license" }) });

const submit = (page: Page, name: string) =>
	dialog(page).locator(".k-dialog-footer").getByRole("button", { name });

const toggle = (page: Page, label: string) =>
	field(page, "type").locator(`label[title="${label}"]`);

const warning =
	"You are about to activate your Kirby license for your local domain sandbox.test";

/**
 * The free license that the lab installation registered
 * (the lab environment itself does not ship a license file)
 */
let original: string;

test.beforeEach(() => {
	original = readFileSync(file, "utf8");
});

test.afterEach(async ({ idle }) => {
	// a running request could otherwise
	// still write or remove the license file
	try {
		await idle();
	} finally {
		writeFileSync(file, original);
	}
});

test.describe("removal", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/panel/system");
		await expect(stat(page).locator("dd")).toHaveText("Development");
	});

	test("removes the development license", async ({ page }) => {
		await stat(page).click();
		await dialog(page).getByRole("button", { name: "Remove" }).click();

		await expect(dialog(page)).toContainText(
			"Removing the license will irreversibly delete the license file"
		);
		await submit(page, "Remove").click();

		await expect(dialog(page)).toBeHidden();
		await expect(stat(page).locator("dd")).toHaveText("Unregistered");
		await expect(stat(page).locator("dt")).toHaveText(
			"Please activate your license"
		);
		expect(license()).toBeNull();
	});

	test("shows the activation in the menu afterwards", async ({ page }) => {
		await expect(activate(page)).toHaveCount(0);

		await stat(page).click();
		await dialog(page).getByRole("button", { name: "Remove" }).click();
		await submit(page, "Remove").click();
		await expect(stat(page).locator("dd")).toHaveText("Unregistered");

		await page.reload();
		await expect(activate(page)).toBeVisible();
		await expect(bubble(page)).toContainText("Ready to launch your site?");
	});
});

test.describe("registration", () => {
	test.beforeEach(async ({ page }) => {
		rmSync(file, { force: true });

		await page.goto("/panel/system");
		await expect(stat(page).locator("dd")).toHaveText("Unregistered");
	});

	test("asks to activate the site", async ({ page }) => {
		await expect(activate(page)).toBeVisible();
		await expect(bubble(page)).toContainText("Ready to launch your site?");
		await expect(
			bubble(page).getByRole("link", { name: "Buy a license" })
		).toHaveAttribute("href", "https://getkirby.com/buy");
	});

	test("opens the registration from the menu", async ({ page }) => {
		await activate(page).click();
		await expect(field(page, "type")).toBeVisible();
	});

	test("opens the registration from the activation bubble", async ({
		page
	}) => {
		await bubble(page).getByRole("button", { name: "Activate it now" }).click();
		await expect(field(page, "type")).toBeVisible();
	});

	test("opens the registration from the system view", async ({ page }) => {
		await stat(page).click();
		await expect(field(page, "type")).toBeVisible();
	});

	test("hides the activation bubble", async ({ page }) => {
		await bubble(page).locator(".k-activation-toggle").click();
		await expect(bubble(page)).toBeHidden();

		// the bubble stays closed for the session
		await page.reload();
		await expect(activate(page)).toBeVisible();
		await expect(bubble(page)).toBeHidden();
	});

	test("asks for a license code by default", async ({ page }) => {
		await activate(page).click();

		await expect(dialog(page)).toContainText(
			"Your license will be activated for sandbox.test."
		);
		await expect(
			field(page, "type").locator('input[value="regular"]')
		).toBeChecked();
		await expect(field(page, "license")).toBeVisible();
		await expect(field(page, "email")).toBeVisible();
		await expect(field(page, "acknowledge")).toBeHidden();

		// the sandbox runs on a local domain
		await expect(dialog(page)).toContainText(warning);
	});

	test("asks to acknowledge the development license", async ({ page }) => {
		await activate(page).click();
		await toggle(page, "Development").click();

		await expect(field(page, "acknowledge")).toBeVisible();
		await expect(field(page, "acknowledge")).toContainText(
			"Installation is purely for development"
		);
		await expect(
			field(page, "acknowledge").getByRole("link", { name: "license terms" })
		).toHaveAttribute("href", "https://getkirby.com/license/free-licenses");

		// local development licenses need no warning and no code
		await expect(dialog(page)).not.toContainText(warning);
		await expect(field(page, "license")).toBeHidden();
		await expect(field(page, "email")).toBeHidden();
	});

	test("requires the acknowledgement", async ({ page }) => {
		await activate(page).click();
		await toggle(page, "Development").click();

		await expect(invalid(page, "acknowledge")).toBeVisible();

		await submit(page, "Activate").click();
		await expect(dialog(page)).toBeVisible();
		expect(license()).toBeNull();
	});

	test("activates a development license", async ({ page }) => {
		await activate(page).click();
		await toggle(page, "Development").click();
		await field(page, "acknowledge").locator('input[type="checkbox"]').check();
		await expect(invalid(page, "acknowledge")).toBeHidden();
		await submit(page, "Activate").click();

		await expect(dialog(page)).toBeHidden();
		await expect(page.locator(".k-panel-notification")).toHaveText(
			"Activated as development site"
		);
		await expect(stat(page).locator("dd")).toHaveText("Development");
		await expect(stat(page).locator("dt")).toHaveText("Active free license");

		expect(license()).toMatchObject({
			code: "FREE",
			domain: "sandbox.test",
			email: "licensing@getkirby.com"
		});

		// the menu no longer asks for an activation
		await page.reload();
		await expect(activate(page)).toHaveCount(0);
		await expect(bubble(page)).toHaveCount(0);
	});

	test("shows the development license details", async ({ page }) => {
		await activate(page).click();
		await toggle(page, "Development").click();
		await field(page, "acknowledge").locator('input[type="checkbox"]').check();
		await submit(page, "Activate").click();
		await expect(stat(page).locator("dd")).toHaveText("Development");

		await stat(page).click();

		const details = dialog(page).locator("dl");
		await expect(details).toContainText("Development");
		await expect(details).toContainText("sandbox.test");
		await expect(details).toContainText(
			"You confirmed to comply with the free license requirements"
		);

		// free licenses have no code to show
		await expect(details).not.toContainText("Code");
	});
});
