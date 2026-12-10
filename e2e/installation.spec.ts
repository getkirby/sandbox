import {
	chmodSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync
} from "node:fs";
import type { Page } from "@playwright/test";
import { expect, field, invalid, test, textbox } from "./fixtures.ts";

// the installation starts without any session
test.use({ storageState: { cookies: [], origins: [] } });

const accounts = "public/site/accounts";

/**
 * The installed lab accounts are moved here during the tests
 * of an uninstalled site. Moving instead of copying keeps the
 * modification time of the password files, which Kirby compares
 * with the login time, so the shared admin session stays valid.
 */
const backup = "public/site/accounts.e2e-backup";

/**
 * Reads the account files and returns
 * the folder name (user ID) and content of each account
 */
const accountFiles = () =>
	readdirSync(accounts, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => ({
			content: readFileSync(`${accounts}/${entry.name}/index.php`, "utf8"),
			id: entry.name
		}));

const email = (page: Page) => textbox(page, "email");

const fill = async (page: Page, user: string, pass: string) => {
	await email(page).fill(user);
	await password(page).fill(pass);
};

const install = (page: Page) =>
	page.getByRole("button", { exact: true, name: "Install" });

const language = (page: Page) => field(page, "language").getByRole("combobox");

const menu = (page: Page) => page.getByRole("navigation", { name: "Menu" });

const notification = (page: Page) => page.locator(".k-panel-notification");

const password = (page: Page) => field(page, "password").locator("input");

test.describe("uninstalled site", () => {
	test.beforeEach(() => {
		renameSync(accounts, backup);
		mkdirSync(accounts);
	});

	test.afterEach(async ({ idle }) => {
		// requests that are still running on the server
		// could otherwise write to the restored accounts
		try {
			await idle();
		} finally {
			chmodSync(accounts, 0o755);
			rmSync(accounts, { force: true, recursive: true });
			renameSync(backup, accounts);
		}
	});

	test("redirects to the installation view", async ({ page }) => {
		await page.goto("/panel/site");

		await expect(page).toHaveURL(/\/panel\/installation$/);
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Installation"
		);
		await expect(menu(page)).toHaveCount(0);
	});

	test("shows the installation form", async ({ page }) => {
		await page.goto("/panel/installation");

		await expect(email(page)).toHaveAttribute("type", "email");
		await expect(email(page)).toBeFocused();
		await expect(email(page)).toHaveValue("");
		await expect(password(page)).toHaveAttribute("type", "password");
		await expect(password(page)).toHaveValue("");

		// the Panel language defaults to English
		// and offers all Panel translations
		await expect(language(page)).toHaveValue("en");
		await expect(
			language(page).locator("option", { hasText: "Deutsch" })
		).toHaveCount(1);
	});

	test("installs the first admin account", async ({ page }) => {
		await page.goto("/panel/installation");
		await fill(page, "install@getkirby.com", "installpassword");
		await install(page).click();

		// the new admin is logged in right away
		await expect(page).toHaveURL(/\/panel\/site$/);
		await expect(notification(page)).toHaveText("Welcome!");
		await expect(menu(page)).toBeVisible();

		const created = accountFiles();
		expect(created).toHaveLength(1);
		expect(created[0].content).toContain("install@getkirby.com");
		expect(created[0].content).toMatch(/'role' => 'admin'/);
		expect(created[0].content).toMatch(/'language' => 'en'/);
	});

	test("installs with another Panel language", async ({ page }) => {
		await page.goto("/panel/installation");
		await fill(page, "install@getkirby.com", "installpassword");
		await language(page).selectOption({ label: "Deutsch" });
		await install(page).click();
		await expect(page).toHaveURL(/\/panel\/site$/);

		// the Panel switches to German after reloading
		await page.reload();
		await expect(
			page.getByRole("navigation", { name: "Menü" }).getByRole("link", {
				name: "Abmelden"
			})
		).toBeVisible();

		expect(accountFiles()[0].content).toMatch(/'language' => 'de'/);
	});

	test("requires an email address and a password", async ({ page }) => {
		await page.goto("/panel/installation");
		await install(page).click();

		await expect(page).toHaveURL(/\/panel\/installation$/);
		await expect(email(page)).toBeFocused();
		expect(accountFiles()).toHaveLength(0);
	});

	test("requires passwords with at least 8 characters", async ({ page }) => {
		await page.goto("/panel/installation");
		await fill(page, "install@getkirby.com", "1234");
		await install(page).click();

		await expect(invalid(page, "password")).toBeVisible();
		await expect(page).toHaveURL(/\/panel\/installation$/);
		expect(accountFiles()).toHaveLength(0);
	});

	test("rejects too short passwords via the API", async ({ session }) => {
		const request = await session();
		const response = await request.post("/api/system/install", {
			data: {
				email: "install@getkirby.com",
				language: "en",
				password: "1234",
				role: "admin"
			}
		});

		expect(response.ok()).toBe(false);
		expect((await response.json()).message).toContain(
			"at least 8 characters"
		);
		expect(accountFiles()).toHaveLength(0);
	});

	test("lists the issues of the server setup", async ({ page }) => {
		chmodSync(accounts, 0o555);
		await page.goto("/panel/installation");

		await expect(page.locator(".k-installation-issues li")).toHaveText([
			"The /site/accounts folder does not exist or is not writable"
		]);
		await expect(install(page)).toHaveCount(0);

		// the form appears after fixing the issue
		chmodSync(accounts, 0o755);
		await page.getByRole("button", { name: "Try again" }).click();
		await expect(email(page)).toBeVisible();
		await expect(page.locator(".k-installation-issues")).toHaveCount(0);
	});
});

test.describe("installed site", () => {
	test("redirects the installation view to the login", async ({ page }) => {
		await page.goto("/panel/installation");

		await expect(page).toHaveURL(/\/panel\/login/);
		await expect(install(page)).toHaveCount(0);
	});

	test("refuses to install another account via the API", async ({
		session
	}) => {
		const before = accountFiles().length;
		const request = await session();
		const response = await request.post("/api/system/install", {
			data: {
				email: "intruder@getkirby.com",
				language: "en",
				password: "intruderpassword",
				role: "admin"
			}
		});

		expect(response.ok()).toBe(false);
		expect((await response.json()).message).toBe(
			"The Panel is already installed"
		);
		expect(accountFiles()).toHaveLength(before);
	});
});
