import { expect, openDemo, taskBar, test } from "../support/demo";

// The browser window of a 14-inch laptop. The task card scrolls as a whole when
// its content is long, but with nothing extra in it everything has to fit: a
// new field once pushed the buttons below the edge of such a screen.
test.use({ viewport: { width: 1512, height: 828 } });

// One person, no repeat, no comments (src/features/demo/lib/demoSeed.ts).
const TASK = "Fix: experiment bucket leaks across tabs";

test("the task card fits a laptop window with its buttons", async ({ page }) => {
  await openDemo(page);
  await taskBar(page, TASK).scrollIntoViewIfNeeded();
  await taskBar(page, TASK).click();

  const card = page.getByRole("dialog", { name: "Task details" });
  await expect(card).toBeInViewport({ ratio: 1 });
  await expect(card.getByRole("button", { name: "Done", exact: true })).toBeInViewport({ ratio: 1 });

  // The parameters column moves up beside the actions menu: it must not cover it.
  await card.getByRole("button", { name: "Task actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Duplicate task" })).toBeVisible();
});

test("the new-task form fits a laptop window with its buttons", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Add task", exact: true }).first().click();

  const form = page.getByRole("dialog", { name: "Create new task" });
  await expect(form).toBeInViewport({ ratio: 1 });
  await expect(form.getByRole("button", { name: "Create task", exact: true })).toBeInViewport({ ratio: 1 });
});
