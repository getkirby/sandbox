import { dialog, expect, tab, test } from "../fixtures.ts";
import { deleteTests, dialogItems, open, pickerTests } from "./picker.ts";

pickerTests({
	disabledValue: "File Template Change",
	empty: "No pages selected yet",
	items: ["Benchmarks", "Error", "Fields"],
	scheme: "page",
	title: "Pagepicker",
	type: "pagepicker"
});

test("navigates through the page tree", async ({ page }) => {
	await open(page, "pagepicker");

	const back = dialog(page).getByRole("button", { name: "Back" });
	await expect(back).toBeDisabled();
	await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText(
		"Lab"
	);

	// pages without children can't be opened
	await expect(
		dialog(page)
			.locator(".k-item")
			.filter({ hasText: /^Error/ })
			.getByRole("button", { name: "Open" })
	).toBeDisabled();

	await dialog(page)
		.locator(".k-item")
		.filter({ hasText: /^Fields/ })
		.getByRole("button", { name: "Open" })
		.click();

	await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText(
		"Fields"
	);
	await expect(dialogItems(page).first()).toHaveText("Blocks");

	await back.click();
	await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText(
		"Lab"
	);
});

test("keeps the search when navigating through the page tree", async ({
	page
}) => {
	await open(page, "pagepicker");

	await dialog(page)
		.locator(".k-item")
		.filter({ hasText: /^Fields/ })
		.getByRole("button", { name: "Open" })
		.click();

	const search = dialog(page).getByRole("searchbox");
	await search.fill("picker");
	await expect(dialogItems(page)).toHaveText([
		"Filepicker",
		"Pagepicker",
		"Userpicker"
	]);

	await dialog(page).getByRole("button", { name: "Back" }).click();
	await expect(dialog(page).getByRole("heading", { level: 2 })).toHaveText(
		"Lab"
	);

	// no top-level page matches the search
	await expect(search).toHaveValue("picker");
	await expect(dialog(page).locator(".k-empty")).toBeVisible();
	await expect(dialogItems(page)).toHaveCount(0);
});

test("keeps the search when paginating", async ({ page }) => {
	await tab(page, "Picker");
	await open(page, "pickerLimit");

	await dialog(page).getByRole("searchbox").fill("picker");
	await expect(dialogItems(page)).toHaveText(["Filepicker", "Pagepicker"]);

	await dialog(page).getByRole("button", { name: "Next" }).click();
	await expect(dialogItems(page)).toHaveText(["Userpicker"]);

	await dialog(page).getByRole("button", { name: "Previous" }).click();
	await expect(dialogItems(page)).toHaveText(["Filepicker", "Pagepicker"]);
});

deleteTests({
	dialog: "pages/benchmarks+snippets/delete",
	path: "content/benchmarks/snippets",
	pick: async (page) => {
		await open(page, "pagepicker");
		await dialog(page)
			.locator(".k-item")
			.filter({ hasText: /^Benchmarks/ })
			.getByRole("button", { name: "Open" })
			.click();
		await dialog(page)
			.locator(".k-item")
			.filter({ hasText: /^Snippets Benchmark/ })
			.click();
		await dialog(page).getByRole("button", { name: "Ok" }).click();
		await expect(dialog(page)).toBeHidden();
	},
	restore: ["content/benchmarks"],
	title: "Snippets Benchmark",
	type: "pagepicker",
	value: "page://j6ard7ag5xe9lyft"
});
