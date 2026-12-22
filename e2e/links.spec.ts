import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const url = "/panel/pages/other+links";

test.describe("anchors", () => {
	const link = (page: Page) =>
		page.getByRole("link", { name: "writing guidelines" });

	const target = (page: Page) => page.locator("#guidelines");

	test("moves to an anchor within the view", async ({ page }) => {
		await page.goto(url);
		await expect(target(page)).not.toBeInViewport();

		await link(page).click();

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});

	test("moves to the current anchor again", async ({ page }) => {
		await page.goto(url);
		await link(page).click();
		await expect(target(page)).toBeInViewport();

		await page.evaluate(() => window.scrollTo(0, 0));
		await expect(target(page)).not.toBeInViewport();

		await link(page).click();

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});

	test("goes back from an anchor within the view", async ({ page }) => {
		await page.goto(url);
		await link(page).click();
		await expect(target(page)).toBeInViewport();

		await page.goBack();

		await expect(page).toHaveURL(/\/other\+links$/);
		await expect(link(page)).toBeInViewport();
	});

	test("scrolls to the anchor of a direct link", async ({ page }) => {
		await page.goto(`${url}#guidelines`);

		await expect(page).toHaveURL(/\/other\+links#guidelines$/);
		await expect(target(page)).toBeInViewport();
	});
});
