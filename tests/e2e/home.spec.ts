import { initialImageUrl, nextImageUrl } from "../fixtures/catImages";
import { catApiUrl, expect, test } from "../fixtures/test";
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
      `予期しないconsole.errorが発生しました:\n${consoleErrors.map(({ text }) => text).join("\n")}`,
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

  test("should restore the previous image after a failed request and allow a retry", async ({
    homePage,
    catApiMock,
  }) => {
    await homePage.goto();
    await expectImageLoaded(homePage, initialImageUrl);
    await expect(homePage.errorMessage).not.toBeVisible();

    catApiMock.respondOnce({
      body: "not JSON",
      contentType: "application/json",
    });
    await homePage.requestNextImage();

    await expect(homePage.errorMessage).toBeVisible();
    await expectImageLoaded(homePage, initialImageUrl);

    await homePage.requestNextImage();

    await expectImageLoaded(homePage, nextImageUrl);
    await expect(homePage.errorMessage).not.toBeVisible();
  });

  for (const { description, json } of [
    { description: "an empty array", json: [] },
    { description: "a non-array response", json: { message: "no images" } },
    { description: "an empty image URL field", json: [{ url: "" }] },
    { description: "an invalid image URL", json: [{ url: "not a URL" }] },
  ]) {
    test(`should keep the previous image when the API returns ${description}`, async ({
      homePage,
      catApiMock,
    }) => {
      await homePage.goto();
      await expectImageLoaded(homePage, initialImageUrl);

      catApiMock.respondOnce({ json });
      await homePage.requestNextImage();

      await expect(homePage.errorMessage).toBeVisible();
      await expectImageLoaded(homePage, initialImageUrl);
    });
  }
});

test("should reject an unsuccessful HTTP response even if its body contains an image", async ({
  page,
  homePage,
  catApiMock,
  consoleErrors,
}) => {
  await homePage.goto();
  await expectImageLoaded(homePage, initialImageUrl);

  catApiMock.respondOnce({
    status: 503,
    json: [{ url: nextImageUrl }],
  });
  const [response] = await Promise.all([
    page.waitForResponse(catApiUrl),
    homePage.requestNextImage(),
  ]);
  expect(response.status()).toBe(503);

  await expect(homePage.errorMessage).toBeVisible();
  await expectImageLoaded(homePage, initialImageUrl);

  await homePage.requestNextImage();
  await expectImageLoaded(homePage, nextImageUrl);
  await expect(homePage.errorMessage).not.toBeVisible();

  // The browser may log the deliberately mocked HTTP 503 response itself.
  // All other console errors must still fail this test.
  const unexpectedErrors = consoleErrors.filter(
    ({ url, text }) => !(url === catApiUrl && /\b503\b/.test(text)),
  );
  expect(unexpectedErrors).toEqual([]);
});
