import type { Page } from "@playwright/test";
import {
	dialog,
	expect,
	expectWidths,
	field,
	heading,
	tab,
	test
} from "../fixtures.ts";

const buttons = (page: Page, name: string) =>
	field(page, name).getByRole("link");

test.beforeEach(async ({ page }) => {
	await page.goto("/panel/pages/fields+buttons");
});

test("renders the buttons fields", async ({ page }) => {
	await expect(heading(page, "Buttons", 1)).toBeVisible();
	await expect(page.locator(".k-field-type-buttons").first()).toBeVisible();
});

test("shows the empty state", async ({ page }) => {
	await expect(field(page, "buttons").locator(".k-empty")).toHaveText(
		"No buttons"
	);
});

test("renders the buttons as links", async ({ page }) => {
	await expect(buttons(page, "simple")).toHaveText([
		"Button A",
		"Button B",
		"Button C"
	]);

	for (const button of await buttons(page, "simple").all()) {
		await expect(button).toHaveAttribute("href", "https://getkirby.com");
	}
});

test("shows the button icons", async ({ page }) => {
	const icons = buttons(page, "icons").locator(".k-button-icon .k-icon");

	await expect(icons.nth(0)).toHaveAttribute("data-type", "heart");
	await expect(icons.nth(1)).toHaveAttribute("data-type", "star");
	await expect(icons.nth(2)).toHaveAttribute("data-type", "badge");
});

test("applies the themes", async ({ page }) => {
	for (const [name, suffix] of [
		["themes", ""],
		["themesIcon", "-icon"]
	]) {
		const themed = buttons(page, name);

		await expect(themed.nth(0)).toHaveAttribute(
			"data-theme",
			`positive${suffix}`
		);
		await expect(themed.nth(1)).toHaveAttribute(
			"data-theme",
			`negative${suffix}`
		);
		await expect(themed.nth(2)).toHaveAttribute("data-theme", `info${suffix}`);
	}
});

test.describe("requests", () => {
	const button = (page: Page, name: string) =>
		field(page, "requests").getByRole("button", { exact: true, name });

	const notification = (page: Page) => page.locator(".k-panel-notification");

	test.beforeEach(async ({ page }) => {
		await tab(page, "Actions");
	});

	test("sends the request of a button once", async ({ page }) => {
		const requests: string[] = [];

		page.on("request", (request) => {
			const url = new URL(request.url());

			if (url.pathname.startsWith("/panel/button-requests/") === true) {
				requests.push(`${request.method()} ${url.pathname}`);
			}
		});

		const message = button(page, "Message");
		await message.click();

		// the icon turns into a loader while the request runs
		await expect(message).toHaveAttribute("aria-busy", "true");
		await expect(message.locator(".k-button-icon .k-icon")).toHaveAttribute(
			"data-type",
			"loader"
		);

		// a busy button ignores further clicks (forced, as
		// Playwright waits for `aria-disabled` buttons otherwise)
		await expect(message).toHaveAttribute("aria-disabled", "true");
		await message.click({ force: true });

		await expect(notification(page)).toHaveText("Synced fields/buttons");
		await expect(message.locator(".k-button-icon .k-icon")).toHaveAttribute(
			"data-type",
			"chat"
		);

		// the request URL template is resolved with the page id
		expect(requests).toEqual([
			"POST /panel/button-requests/message/fields/buttons"
		]);
	});

	test("sends the configured request method", async ({ page }) => {
		const request = page.waitForRequest(/\/panel\/button-requests\//);
		await button(page, "DELETE").click();

		expect((await request).method()).toBe("DELETE");
		await expect(notification(page)).toHaveText("Deleted via DELETE");
	});

	test("shows a loader in buttons without icon", async ({ page }) => {
		const plain = button(page, "Without icon");
		await expect(plain.locator(".k-button-icon")).toHaveCount(0);

		await plain.click();
		await expect(plain.locator(".k-button-icon .k-icon")).toHaveAttribute(
			"data-type",
			"loader"
		);

		await expect(notification(page)).toHaveText("Synced fields/buttons");
		await expect(plain.locator(".k-button-icon")).toHaveCount(0);
	});

	test("reloads the view after the request", async ({ page }) => {
		const reload = page.waitForRequest((request) =>
			new URL(request.url()).pathname.startsWith("/panel/pages/fields+buttons")
		);

		await button(page, "Reload").click();

		await expect(notification(page)).toHaveText("The view has been reloaded");
		await reload;
	});

	test.describe("invalid URLs", () => {
		test.use({ ignoreErrors: [/Invalid request URL/] });

		test("refuses request URLs with dot segments", async ({ page }) => {
			const requests: string[] = [];

			page.on("request", (request) => {
				requests.push(new URL(request.url()).pathname);
			});

			await field(page, "requestErrors")
				.getByRole("button", { exact: true, name: "Dot segments" })
				.click();

			await expect(dialog(page)).toContainText(
				"Invalid request URL: button-requests/../../api/site"
			);

			// neither the REST API nor the request route was called
			expect(
				requests.filter(
					(path) =>
						path === "/api/site" ||
						path.startsWith("/panel/button-requests/") === true
				)
			).toEqual([]);
		});
	});
});

test("aligns fields by width", async ({ page }) => {
	await tab(page, "Widths");
	await expectWidths(page);
});
