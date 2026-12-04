import { expect, test } from "@playwright/test";

const openAdvanced = async (
  page: import("@playwright/test").Page,
  query = "",
) => {
  await page.goto(`/tests/fixtures/settings-pages.html${query}`);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Advanced", exact: true })
    .click();
};

test("the overlay dropdown lists Murmur Wide and keeps it selected", async ({
  page,
}) => {
  await openAdvanced(page);
  const dropdown = page.getByRole("button", { name: "Minimal", exact: true });
  await dropdown.click();
  await expect(page.getByRole("option", { name: "Murmur Wide" })).toBeVisible();
  await page.getByRole("option", { name: "Murmur Wide" }).click();

  expect(await page.evaluate(() => window.settingsPages.calls)).toContainEqual({
    command: "change_overlay_style_setting",
    args: { style: "wide" },
  });
  await expect(
    page.getByRole("button", { name: "Murmur Wide" }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Minimal/ })).toHaveCount(0);
});

test("a saved Murmur Wide shows as Murmur Wide, without the live text row", async ({
  page,
}) => {
  await openAdvanced(page, "?overlay=wide");
  await expect(
    page.getByRole("button", { name: "Murmur Wide" }).first(),
  ).toBeVisible();
  await expect(page.getByText("Overlay position")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Show text while dictating" }),
  ).toHaveCount(0);
});
