import type { Page } from "@playwright/test";
import { expect, field, heading, test } from "./fixtures.ts";

const url = "/panel/pages/other+links";

const link = (page: Page, name: string) =>
	field(page, "links").getByRole("link", { exact: true, name });

test.describe("anchors", () => {
	const anchor = (page: Page) =>
		page.getByRole("link", { exact: true, name: "writing guidelines" });

	const target = (page: Page) => page.locator("#guidelines");

	test("moves to an anchor within the view", async ({ page }) => {
		await page.goto(url);
		await expect(target(page)).not.toBeInViewport();

		await anchor(page).click();

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});

	test("moves to the current anchor again", async ({ page }) => {
		await page.goto(url);
		await anchor(page).click();
		await expect(target(page)).toBeInViewport();

		await page.evaluate(() => window.scrollTo(0, 0));
		await expect(target(page)).not.toBeInViewport();

		await anchor(page).click();

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});

	test("moves to an anchor via the view path", async ({ page }) => {
		await page.goto(url);
		await expect(target(page)).not.toBeInViewport();

		await link(page, "Writing guidelines via the view path").click();

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});

	test("goes back from an anchor within the view", async ({ page }) => {
		await page.goto(url);
		await anchor(page).click();
		await expect(target(page)).toBeInViewport();

		await page.goBack();

		await expect(page).toHaveURL(/\/other\+links$/);
		await expect(anchor(page)).toBeInViewport();
	});

	test("scrolls to the anchor of a direct link", async ({ page }) => {
		await page.goto(`${url}#guidelines`);

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});
});

test("opens a view", async ({ page }) => {
	await page.goto(url);

	await link(page, "Other examples").click();

	await expect(page).toHaveURL(/\/panel\/pages\/other$/);
	await expect(heading(page, "Other", 1)).toBeVisible();
});

test("opens a view in a new tab", async ({ page }) => {
	await page.goto(url);

	const tab = page.waitForEvent("popup");
	await link(page, "Other examples in a new tab").click();

	await expect(await tab).toHaveURL(/\/panel\/pages\/other$/);
	await expect(page).toHaveURL(/\/other\+links$/);
});

test("opens an external page", async ({ page }) => {
	await page.route("https://getkirby.com/**", (route) =>
		route.fulfill({ body: "Kirby", contentType: "text/html" })
	);
	await page.goto(url);

	await link(page, "Kirby website").click();

	await expect(page).toHaveURL("https://getkirby.com/");
});
