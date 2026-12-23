import type { Page } from "@playwright/test";
import {
	expect,
	expectWidths,
	field,
	heading,
	invalid,
	readContent,
	restoreAfterEach,
	save,
	tab,
	test,
	textbox
} from "../fixtures.ts";

/**
 * Returns a list that collects each value the Panel
 * sends for the given field, in the order of the requests
 */
const sent = (page: Page, name: string) => {
	const values: unknown[] = [];

	page.on("request", (request) => {
		if (request.url().includes("/changes/save") === true) {
			values.push(request.postDataJSON()[name]);
		}
	});

	return values;
};

/**
 * Returns the position of the caret in the given field
 */
const caret = (page: Page, name: string) =>
	textbox(page, name).evaluate((input: HTMLInputElement) => [
		input.selectionStart,
		input.selectionEnd
	]);

test.beforeEach(async ({ page }) => {
	await page.goto("/panel/pages/fields+slug");
});

test("renders the slug fields", async ({ page }) => {
	await expect(heading(page, "Slug", 1)).toBeVisible();
	await expect(page.locator(".k-field-type-slug").first()).toBeVisible();
});

test("converts input to a slug while typing", async ({ changes, page }) => {
	await textbox(page, "slug").pressSequentially("Hello World 2026");

	await expect(textbox(page, "slug")).toHaveValue("hello-world-2026");
	await expect(field(page, "slug").locator(".k-label")).toHaveAttribute(
		"data-has-diff",
		"true"
	);
	expect((await changes.saved()).slug).toBe("hello-world-2026");
});

test("collapses separators", async ({ page }) => {
	await textbox(page, "slug").pressSequentially("Kirby & Panel");
	await expect(textbox(page, "slug")).toHaveValue("kirby-panel");
});

test("transliterates special characters", async ({ page }) => {
	await textbox(page, "slug").pressSequentially("Wörld");
	await expect(textbox(page, "slug")).toHaveValue("world");
});

test.describe("stored value", () => {
	for (const [typed, slug] of [
		["Hello!", "hello"],
		["Hello World & Friends!", "hello-world-friends"],
		["!Hello", "hello"],
		["Hello -", "hello"]
	]) {
		test(`stores "${slug}" for "${typed}"`, async ({ changes, page }) => {
			await textbox(page, "slug").pressSequentially(typed);
			expect((await changes.saved()).slug).toBe(slug);
		});
	}

	test("never sends anything but slugs", async ({ changes, page }) => {
		const values = sent(page, "slug");

		// slow enough for a request per character
		await textbox(page, "slug").pressSequentially("Hi & Ü!", { delay: 400 });
		expect((await changes.saved()).slug).toBe("hi-u");

		expect(values.length).toBeGreaterThan(2);

		for (const value of values) {
			expect(value).toMatch(/^([a-z0-9]+(-[a-z0-9]+)*)?$/);
		}
	});

	test("stores an empty value when nothing is left", async ({
		changes,
		page
	}) => {
		await textbox(page, "slug").pressSequentially("a");
		expect((await changes.saved()).slug).toBe("a");

		await textbox(page, "slug").fill("!?");
		await textbox(page, "slug").blur();
		await expect(textbox(page, "slug")).toHaveValue("");
		expect((await changes.saved()).slug).toBe("");
	});
});

test.describe("typing", () => {
	test("keeps a separator at the end until blur", async ({ page }) => {
		await textbox(page, "slug").pressSequentially("Hello ");
		await expect(textbox(page, "slug")).toHaveValue("hello-");

		await textbox(page, "slug").pressSequentially("World ");
		await expect(textbox(page, "slug")).toHaveValue("hello-world-");

		await textbox(page, "slug").blur();
		await expect(textbox(page, "slug")).toHaveValue("hello-world");
	});

	test("keeps the caret when typing in the middle", async ({ page }) => {
		const input = textbox(page, "slug");

		await input.pressSequentially("helloworld");
		await input.evaluate((input: HTMLInputElement) =>
			input.setSelectionRange(5, 5)
		);

		await input.pressSequentially(" ");
		await expect(input).toHaveValue("hello-world");
		expect(await caret(page, "slug")).toEqual([6, 6]);

		// `ß` becomes two characters
		await input.pressSequentially("ß");
		await expect(input).toHaveValue("hello-ssworld");
		expect(await caret(page, "slug")).toEqual([8, 8]);

		await input.pressSequentially("Big ");
		await expect(input).toHaveValue("hello-ssbig-world");
		expect(await caret(page, "slug")).toEqual([12, 12]);
	});

	test("supports pasted text", async ({ changes, page }) => {
		const input = textbox(page, "slug");

		await input.focus();
		// inserts the text at once, like a paste
		await page.keyboard.insertText("  Größe & Maße!  ");
		await input.blur();

		await expect(input).toHaveValue("grosse-masse");
		expect((await changes.saved()).slug).toBe("grosse-masse");
	});

	// the accent first, then the accented letter
	for (const [accent, letter, typed, slug] of [
		["´", "é", ["caf", "s"], "cafes"],
		["^", "ê", ["cr", "pe"], "crepe"],
		["~", "ñ", ["man", "ana"], "mannana"]
	] as const) {
		test(`supports the dead key ${accent}`, async ({ changes, page }) => {
			const input = textbox(page, "slug");
			const client = await page.context().newCDPSession(page);
			const compose = (text: string) =>
				client.send("Input.imeSetComposition", {
					selectionEnd: text.length,
					selectionStart: text.length,
					text
				});

			await input.pressSequentially(typed[0]);
			await compose(accent);
			await expect(input).toHaveValue(typed[0] + accent);

			await compose(letter);
			await client.send("Input.insertText", { text: letter });
			await input.pressSequentially(typed[1]);

			await expect(input).toHaveValue(slug);
			expect((await changes.saved()).slug).toBe(slug);
		});
	}
});

test.describe("allow", () => {
	restoreAfterEach("content/fields/slug");

	test.beforeEach(async ({ page }) => {
		await tab(page, "Allow");
	});

	test("shows allowed characters while typing", async ({ page }) => {
		const input = textbox(page, "allow");
		let value = "";

		for (const character of "strings_like_this") {
			value += character;
			await input.pressSequentially(character);
			await expect(input).toHaveValue(value);
		}
	});

	test("keeps all characters when typing fast", async ({ changes, page }) => {
		await textbox(page, "allow").pressSequentially("strings_like_this");
		await expect(textbox(page, "allow")).toHaveValue("strings_like_this");
		expect((await changes.saved()).allow).toBe("strings_like_this");
	});

	test("keeps all characters when typing slowly", async ({ changes, page }) => {
		// each character gets saved before the next one
		await textbox(page, "allow").pressSequentially("a_b_c", { delay: 500 });
		await expect(textbox(page, "allow")).toHaveValue("a_b_c");
		expect((await changes.saved()).allow).toBe("a_b_c");
	});

	test("replaces characters that are not allowed", async ({
		changes,
		page
	}) => {
		await textbox(page, "allow").pressSequentially("Foo_Bar.Baz!");
		await textbox(page, "allow").blur();
		await expect(textbox(page, "allow")).toHaveValue("foo_bar-baz");
		expect((await changes.saved()).allow).toBe("foo_bar-baz");
	});

	test("trims allowed characters at the edges", async ({ changes, page }) => {
		await textbox(page, "allow").pressSequentially("_foo_");
		await expect(textbox(page, "allow")).toHaveValue("_foo_");
		expect((await changes.saved()).allow).toBe("foo");

		await textbox(page, "allow").blur();
		await expect(textbox(page, "allow")).toHaveValue("foo");
	});

	test("saves and reloads the value", async ({ changes, page }) => {
		// the page can't be saved without the required field
		await tab(page, "Validation");
		await textbox(page, "required").fill("kirby");
		await changes.settled();

		await tab(page, "Allow");
		await textbox(page, "allow").pressSequentially("strings_like_this");
		await save(page).click();
		await expect(save(page)).toBeHidden();

		expect(readContent("fields/slug/slug-field.en.txt").allow).toBe(
			"strings_like_this"
		);

		await page.reload();
		await tab(page, "Allow");
		await expect(textbox(page, "allow")).toHaveValue("strings_like_this");
	});

	test("creates no changes for stored values", async ({ idle, page }) => {
		const values = sent(page, "allowwithvalue");

		await expect(textbox(page, "allowWithValue")).toHaveValue("foo-bar");
		await idle();

		expect(values).toEqual([]);
		await expect(save(page)).toBeHidden();
	});
});

test.describe("other fields as source", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Sources");
	});

	test("keeps a custom slug when opening the form", async ({
		changes,
		idle,
		page
	}) => {
		const values = sent(page, "syncwithvalue");

		await expect(textbox(page, "source")).toHaveValue("Hello World");
		await expect(textbox(page, "syncWithValue")).toHaveValue("custom");
		await expect(textbox(page, "sync")).toHaveValue("");
		await idle();

		expect(values).toEqual([]);
		await expect(save(page)).toBeHidden();

		// changing the other field still syncs
		await textbox(page, "source").fill("New Title");
		await expect(textbox(page, "syncWithValue")).toHaveValue("new-title");
		expect((await changes.saved()).syncwithvalue).toBe("new-title");
	});

	test("creates the slug from another field", async ({ changes, page }) => {
		const button = field(page, "wizard").getByRole("button", {
			name: "Create from source"
		});

		// the field is still empty
		await textbox(page, "source").fill("Hello World!");
		await button.click();
		await expect(textbox(page, "wizard")).toHaveValue("hello-world");
		expect((await changes.saved()).wizard).toBe("hello-world");

		await textbox(page, "source").fill("Second Title?");
		await button.click();
		await expect(textbox(page, "wizard")).toHaveValue("second-title");
		expect((await changes.saved()).wizard).toBe("second-title");
	});

	test("syncs the slug with another field", async ({ changes, page }) => {
		await textbox(page, "source").fill("");
		await textbox(page, "source").pressSequentially("Hello World!");
		await expect(textbox(page, "sync")).toHaveValue("hello-world");
		expect((await changes.saved()).sync).toBe("hello-world");
	});
});

test("shows placeholder, icon, before and after texts", async ({ page }) => {
	await expect(textbox(page, "placeholder")).toHaveAttribute(
		"placeholder",
		"Write something …"
	);

	const all = field(page, "beforeAndAfterAndIcon");
	await expect(all.locator(".k-input-before")).toHaveText("Before");
	await expect(all.locator(".k-input-after")).toHaveText("After");
	await expect(all.locator('.k-input-icon [data-type="edit"]')).toBeVisible();
});

test("disables the input", async ({ page }) => {
	await expect(textbox(page, "disabled")).toBeDisabled();
	await expect(textbox(page, "disabledWithValue")).toBeDisabled();
	await expect(textbox(page, "disabledWithValue")).toHaveValue(
		"this-is-a-slug"
	);
});

test("hides the wizard when disabled", async ({ page }) => {
	await expect(textbox(page, "disabledWithWizard")).toBeDisabled();
	await expect(
		field(page, "disabledWithWizard").getByRole("button", {
			name: "Create from placeholder"
		})
	).toHaveCount(0);
});

test("shows the help text", async ({ page }) => {
	await expect(field(page, "help").locator(".k-field-help")).toHaveText(
		"Some help text"
	);
});

test.describe("validation", () => {
	test.beforeEach(async ({ page }) => {
		await tab(page, "Validation");
	});

	test("validates required fields", async ({ page }) => {
		await expect(invalid(page, "required")).toBeVisible();
		await textbox(page, "required").pressSequentially("kirby");
		await expect(invalid(page, "required")).toBeHidden();
	});

	test("validates the minimum length", async ({ page }) => {
		await textbox(page, "minlength").pressSequentially("kirby");
		await expect(invalid(page, "minlength")).toBeVisible();
		await textbox(page, "minlength").pressSequentially("-rocks");
		await expect(invalid(page, "minlength")).toBeHidden();
	});

	test("limits the maximum length", async ({ page }) => {
		await textbox(page, "maxlength").pressSequentially("kirby-is-awesome");
		await expect(textbox(page, "maxlength")).toHaveValue("kirby-is-a");
	});
});

test("aligns fields by width", async ({ page }) => {
	await tab(page, "Widths");
	await expectWidths(page);
});
