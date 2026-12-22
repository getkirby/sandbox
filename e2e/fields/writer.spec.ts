import type { Page } from "@playwright/test";
import {
	dialog,
	discard,
	expect,
	expectWidths,
	field,
	heading,
	invalid,
	tab,
	test
} from "../fixtures.ts";

const editor = (page: Page, name: string) =>
	field(page, name).locator(".ProseMirror");

const selectAll = async (page: Page) => {
	await page.keyboard.press("ControlOrMeta+a");
};

const toolbar = (page: Page, name: string) =>
	field(page, name).locator(".k-writer-toolbar");

const value = (page: Page, name: string) =>
	field(page, name).locator("textarea.input-hidden");

const write = async (page: Page, name: string, text: string) => {
	await editor(page, name).click();
	await page.keyboard.type(text);
};

test.beforeEach(async ({ page }) => {
	await page.goto("/panel/pages/fields+writer");
});

test("renders the writer fields", async ({ page }) => {
	await expect(heading(page, "Writer", 1)).toBeVisible();
	await expect(page.locator(".k-field-type-writer").first()).toBeVisible();
});

test("stores the typed text as HTML", async ({ page }) => {
	const label = field(page, "writer").locator(".k-label");

	await expect(label).toHaveAttribute("data-has-diff", "false");
	await write(page, "writer", "Kirby rocks");
	await expect(value(page, "writer")).toHaveValue("<p>Kirby rocks</p>");
	await expect(label).toHaveAttribute("data-has-diff", "true");
});

test("shows the inline toolbar for selections", async ({ page }) => {
	await write(page, "writer", "Kirby rocks");
	await expect(toolbar(page, "writer")).toBeHidden();

	await selectAll(page);
	await expect(toolbar(page, "writer")).toBeVisible();
	await expect(toolbar(page, "writer")).toMatchAriaSnapshot(`
		- navigation:
		  - button
		  - separator
		  - button "Bold"
		  - button "Italic"
		  - button "Underline"
		  - button "Strike-through"
		  - button "Code"
		  - separator
		  - button "Link"
		  - button "Email"
		  - separator
		  - button "Clear formatting"
	`);
});

test("keeps the inline toolbar for selections that end outside", async ({
	page
}) => {
	await write(page, "writer", "Kirby rocks");

	// drag from the start of the text to the right of the field,
	// the browser then sends the click to an element outside
	const text = await editor(page, "writer").locator("p").boundingBox();
	const box = await field(page, "writer").boundingBox();
	const y = text!.y + text!.height / 2;

	await page.mouse.move(text!.x + 1, y);
	await page.mouse.down();
	await page.mouse.move(box!.x + box!.width + 10, y, { steps: 10 });
	await page.mouse.up();

	const selection = () => page.evaluate(() => getSelection()?.toString());
	await expect.poll(selection).toBe("Kirby rocks");
	await expect(toolbar(page, "writer")).toBeVisible();
});

test("formats the selected text", async ({ page }) => {
	await write(page, "writer", "Kirby rocks");
	await selectAll(page);
	await toolbar(page, "writer").getByRole("button", { name: "Bold" }).click();

	await expect(value(page, "writer")).toHaveValue(
		"<p><strong>Kirby rocks</strong></p>"
	);

	await toolbar(page, "writer")
		.getByRole("button", { name: "Clear formatting" })
		.click();

	await expect(value(page, "writer")).toHaveValue("<p>Kirby rocks</p>");
});

test.describe("clear formatting", () => {
	const clear = (page: Page) =>
		toolbar(page, "writer")
			.getByRole("button", { name: "Clear formatting" })
			.click();

	const format = (page: Page, name: string) =>
		toolbar(page, "writer").getByRole("button", { name }).click();

	/**
	 * Selects the given number of characters
	 * to the left of the cursor
	 */
	const selectLeft = async (page: Page, characters: number) => {
		for (let i = 0; i < characters; i++) {
			await page.keyboard.press("Shift+ArrowLeft");
		}
	};

	test("clears multiple formats", async ({ page }) => {
		await write(page, "writer", "Kirby rocks");
		await selectAll(page);
		await format(page, "Bold");
		await format(page, "Italic");
		await format(page, "Underline");

		await expect(value(page, "writer")).toHaveValue(
			"<p><strong><em><u>Kirby rocks</u></em></strong></p>"
		);

		await clear(page);
		await expect(value(page, "writer")).toHaveValue("<p>Kirby rocks</p>");
	});

	test("clears formats that cover parts of the selection", async ({ page }) => {
		await write(page, "writer", "Kirby rocks");
		await selectLeft(page, 5);
		await format(page, "Italic");

		// collapses the selection and moves before the space: ProseMirror
		// undoes a jump to the document start right after the editor got focus
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await selectLeft(page, 5);
		await format(page, "Bold");

		await expect(value(page, "writer")).toHaveValue(
			"<p><strong>Kirby</strong> <em>rocks</em></p>"
		);

		await selectAll(page);
		await clear(page);
		await expect(value(page, "writer")).toHaveValue("<p>Kirby rocks</p>");
	});

	test("keeps formats outside of the selection", async ({ page }) => {
		await write(page, "writer", "Kirby rocks");
		await selectAll(page);
		await format(page, "Bold");
		await format(page, "Italic");

		// collapses the selection to its end
		await page.keyboard.press("ArrowRight");
		await selectLeft(page, 5);
		await clear(page);

		await expect(value(page, "writer")).toHaveValue(
			"<p><strong><em>Kirby </em></strong>rocks</p>"
		);
	});
});

test("creates lists with input rules", async ({ page }) => {
	await write(page, "writer", "- First");
	await page.keyboard.press("Enter");
	await page.keyboard.type("Second");

	await expect(value(page, "writer")).toHaveValue(
		"<ul><li><p>First</p></li><li><p>Second</p></li></ul>"
	);
});

test("disables the editor", async ({ page }) => {
	await expect(editor(page, "disabled")).toHaveAttribute(
		"contenteditable",
		"false"
	);
	await expect(editor(page, "disabledWithValue")).toHaveAttribute(
		"contenteditable",
		"false"
	);
	await expect(editor(page, "disabledWithValue")).toHaveText("This is a value");
});

test("shows the help text", async ({ page }) => {
	await expect(field(page, "help").locator(".k-field-help")).toHaveText(
		"Some help text"
	);
});

test("stores inline text without paragraphs", async ({ page }) => {
	await write(page, "inline", "Kirby rocks");
	await expect(value(page, "inline")).toHaveValue("Kirby rocks");
});

test.describe("toolbar", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Toolbar");
	});

	test("shows the fixed toolbar without selection", async ({ page }) => {
		await expect(toolbar(page, "toolbar")).toBeVisible();
	});

	test("converts paragraphs to headings", async ({ page }) => {
		await write(page, "toolbar", "Kirby rocks");
		await toolbar(page, "toolbar").getByRole("button").first().click();

		const nodes = page.getByRole("dialog");
		await expect(nodes).toMatchAriaSnapshot(`
			- dialog:
			  - separator
			  - button "Heading 1"
			  - button "Heading 2"
			  - button "Heading 3"
			  - button "Heading 4"
			  - button "Heading 5"
			  - button "Heading 6"
			  - separator
			  - button "Bullet list"
			  - button "Ordered list"
		`);

		await nodes.getByRole("button", { name: "Heading 2" }).click();
		await expect(value(page, "toolbar")).toHaveValue("<h2>Kirby rocks</h2>");
	});

	test("hides the toolbar when disabled", async ({ page }) => {
		await expect(editor(page, "toolbarDisabled")).toBeVisible();
		await expect(toolbar(page, "toolbarDisabled")).toHaveCount(0);
	});
});

test.describe("nodes", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Nodes");
	});

	const nodes = async (page: Page, name: string) => {
		await editor(page, name).click();
		await toolbar(page, name).getByRole("button").first().click();
		return page.getByRole("dialog");
	};

	test("limits the available nodes", async ({ page }) => {
		await expect(await nodes(page, "limitedNodes")).toMatchAriaSnapshot(`
			- dialog:
			  - button "Paragraph ✓"
			  - separator
			  - button "Ordered list"
			  - separator
			  - button "Bullet list"
		`);
	});

	test("limits the nodes in the toolbar", async ({ page }) => {
		await expect(await nodes(page, "limitedNodesInToolbar"))
			.toMatchAriaSnapshot(`
			- dialog:
			  - button "Paragraph ✓"
			  - separator
			  - button "Ordered list"
		`);
	});

	test("hides the nodes dropdown for a single node", async ({ page }) => {
		await expect(toolbar(page, "singleNode")).toBeVisible();
		await expect(
			toolbar(page, "singleNode").getByRole("button").first()
		).toHaveAccessibleName("Bold");
	});

	test("supports non-default nodes", async ({ page }) => {
		const dialog = await nodes(page, "nonDefaultNodes");
		await dialog.getByRole("button", { name: "Quote" }).click();

		await page.keyboard.type("Kirby rocks");
		await expect(value(page, "nonDefaultNodes")).toHaveValue(
			"<blockquote><p>Kirby rocks</p></blockquote>"
		);
	});

	test("supports custom nodes from plugins", async ({ page }) => {
		// the `marker` node has no schema and only adds an inline button
		await expect(
			toolbar(page, "customNodes").getByRole("button", { name: "Mark" })
		).toBeVisible();

		const dialog = await nodes(page, "customNodes");
		await dialog.getByRole("button", { name: "Advert" }).click();

		await page.keyboard.type("Kirby rocks");
		await expect(value(page, "customNodes")).toHaveValue(
			"<blockquote><p>Kirby rocks</p></blockquote>"
		);
	});
});

test.describe("marks", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Marks");
	});

	test("limits the marks in the toolbar", async ({ page }) => {
		await expect(toolbar(page, "limitedMarksInToolbar")).toMatchAriaSnapshot(`
			- navigation:
			  - button
			  - separator
			  - button "Bold"
			  - button "Italic"
		`);
	});

	test("supports non-default marks", async ({ page }) => {
		await expect(toolbar(page, "nonDefaultMarks")).toMatchAriaSnapshot(`
			- navigation:
			  - button "Superscript"
			  - button "Subscript"
		`);

		await write(page, "nonDefaultMarks", "2");
		await selectAll(page);
		await toolbar(page, "nonDefaultMarks")
			.getByRole("button", { name: "Superscript" })
			.click();

		await expect(value(page, "nonDefaultMarks")).toHaveValue(
			"<p><sup>2</sup></p>"
		);
	});

	test("supports custom marks from plugins", async ({ page }) => {
		await write(page, "customMarks", "Kirby");
		await selectAll(page);
		await toolbar(page, "customMarks")
			.getByRole("button", { name: "Color" })
			.click();

		await expect(value(page, "customMarks")).toHaveValue(
			"<p><mark>Kirby</mark></p>"
		);
	});

	test("keeps email links without the email mark", async ({ page }) => {
		const link = editor(page, "linkWithoutEmail").locator(
			"a[href='mailto:mail@example.com']"
		);

		await expect(link).toHaveText("us");

		// editing the field must not drop the stored link
		await editor(page, "linkWithoutEmail").click();
		await selectAll(page);
		await page.keyboard.press("ArrowRight");
		await page.keyboard.type("!");

		await expect(value(page, "linkWithoutEmail")).toHaveValue(
			'<p>Write to <a href="mailto:mail@example.com">us</a>!</p>'
		);
	});
});

test.describe("validation", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Validation");
	});

	test("validates required fields", async ({ page }) => {
		await expect(invalid(page, "required")).toBeVisible();
		await write(page, "required", "Kirby");
		await expect(invalid(page, "required")).toBeHidden();
	});

	test("validates the minimum length", async ({ page }) => {
		await expect(invalid(page, "minlength")).toBeHidden();
		await write(page, "minlength", "Kirby");
		await expect(invalid(page, "minlength")).toBeVisible();
		await page.keyboard.type(" rocks");
		await expect(invalid(page, "minlength")).toBeHidden();
	});

	test("validates the maximum length", async ({ page }) => {
		await write(page, "maxlength", "Kirby");
		await expect(invalid(page, "maxlength")).toBeHidden();
		await page.keyboard.type(" is awesome");
		await expect(invalid(page, "maxlength")).toBeVisible();
	});

	test("clears length errors after discarding changes", async ({
		changes,
		page
	}) => {
		await write(page, "minlength", "Kirby");
		await write(page, "maxlength", "Kirby is awesome");
		await expect(invalid(page, "minlength")).toBeVisible();
		await expect(invalid(page, "maxlength")).toBeVisible();
		await changes.settled();

		await discard(page).click();
		await dialog(page).getByRole("button", { name: "Discard" }).click();
		await expect(discard(page)).toBeHidden();

		// the values are reset to the empty stored values
		await expect(editor(page, "minlength")).toHaveText("");
		await expect(editor(page, "maxlength")).toHaveText("");
		await expect(invalid(page, "minlength")).toBeHidden();
		await expect(invalid(page, "maxlength")).toBeHidden();
	});
});

test("aligns fields by width", async ({ page }) => {
	await tab(page, "Widths");
	await expectWidths(page);
});
