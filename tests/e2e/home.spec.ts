import { expect, type Page, test } from "@playwright/test";
import { initialImageUrl, nextImageUrl } from "../fixtures/catImages";

test.beforeEach(async ({ page }) => {
  const consoleErrors: string[] = [];

  // console.errorをキャッチして収集する
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      // Next.js開発サーバー固有のMIMEタイプ警告は除外する
      if (msg.text().includes("_clientMiddlewareManifest")) return;
      consoleErrors.push(msg.text());
    }
  });

  // Initial SSR uses the local server; client requests use a separate fixture.
  await page.route("https://api.thecatapi.com/v1/images/search", (route) =>
    route.fulfill({
      json: [{ url: nextImageUrl }],
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );

  await page.goto("/");

  // ページ読み込み後にまとめてアサートする
  expect(
    consoleErrors,
    `予期しないconsole.errorが発生しました:\n${consoleErrors.join("\n")}`,
  ).toHaveLength(0);
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach("screenshot", {
      body: screenshot,
      contentType: "image/png",
    });
  }
});

test.describe("Home Tests", () => {
  const expectImageLoaded = async (page: Page, src: string) => {
    const img = page.getByRole("img", { name: "A random cat" });
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute("src", src);
    await expect
      .poll(() =>
        img.evaluate(
          (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
        ),
      )
      .toBe(true);
  };

  test("should render image on home page", async ({ page }) => {
    await expectImageLoaded(page, initialImageUrl);
  });

  test("should change image on home page", async ({ page }) => {
    await expectImageLoaded(page, initialImageUrl);
    await page.getByRole("button", { name: "One more cat!" }).click();
    await expectImageLoaded(page, nextImageUrl);
  });
});
