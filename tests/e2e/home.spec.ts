import { initialImageUrl, nextImageUrl } from "../fixtures/catImages";
import { expect, test } from "../fixtures/test";
import type { HomePage } from "../pages/HomePage";

const expectImageLoaded = async (homePage: HomePage, src: string) => {
  await expect(homePage.image).toBeVisible();
  await expect(homePage.image).toHaveAttribute("src", src);
  await expect.poll(() => homePage.isImageLoaded()).toBe(true);
};

test.describe("Home Tests", () => {
  test.afterEach(({ consoleErrors }) => {
    expect(
      consoleErrors,
      `予期しないconsole.errorが発生しました:\n${consoleErrors.join("\n")}`,
    ).toHaveLength(0);
  });

  test("should render image on home page", async ({ homePage }) => {
    await homePage.goto();

    await expectImageLoaded(homePage, initialImageUrl);
  });

  test("should change image on home page", async ({ homePage }) => {
    await homePage.goto();
    await expectImageLoaded(homePage, initialImageUrl);

    await homePage.requestNextImage();

    await expectImageLoaded(homePage, nextImageUrl);
  });
});
