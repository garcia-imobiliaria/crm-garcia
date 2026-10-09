import { expect, test } from "../fixtures";

test("vitrine pública abre sem login", async ({ page }) => {
	await page.goto("/site");
	await expect(page).toHaveURL(/\/site$/);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
