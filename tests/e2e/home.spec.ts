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

  test("should prevent another request while an image request is in progress", async ({
    homePage,
    catApiMock,
  }) => {
    await homePage.goto();
    await expectImageLoaded(homePage, initialImageUrl);

    const { promise, resolve } = Promise.withResolvers<void>();
    catApiMock.respondOnce({ json: [{ url: nextImageUrl }] }, promise);

    try {
      await homePage.requestNextImage();
      await expect.poll(() => catApiMock.requestCount).toBe(1);
      await expect(homePage.nextImageButton).toBeDisabled();
      await expect(homePage.image).not.toBeVisible();

      // Attempt a user click without waiting for the disabled button to become enabled.
      await homePage.nextImageButton.click({ force: true });
      await expect(homePage.nextImageButton).toBeDisabled();
    } finally {
      resolve();
    }

    await expectImageLoaded(homePage, nextImageUrl);
    await expect(homePage.nextImageButton).toBeEnabled();
    expect(catApiMock.requestCount).toBe(1);
  });

  test("should preserve the last successfully loaded image and clear the error during a retry", async ({
    homePage,
    catApiMock,
  }) => {
    await homePage.goto();
    await expectImageLoaded(homePage, initialImageUrl);
    await homePage.requestNextImage();
    await expectImageLoaded(homePage, nextImageUrl);
    await expect(homePage.errorMessage).not.toBeVisible();

    catApiMock.respondOnce({
      body: "not JSON",
      contentType: "application/json",
    });
    await homePage.requestNextImage();

    await expect(homePage.errorMessage).toBeVisible();
    await expectImageLoaded(homePage, nextImageUrl);
    await expect(homePage.nextImageButton).toBeEnabled();

    const { promise, resolve } = Promise.withResolvers<void>();
    catApiMock.respondOnce({ json: [{ url: initialImageUrl }] }, promise);
    try {
      await homePage.requestNextImage();
      await expect.poll(() => catApiMock.requestCount).toBe(3);
      await expect(homePage.errorMessage).not.toBeVisible();
      await expect(homePage.nextImageButton).toBeDisabled();
    } finally {
      resolve();
    }

    await expectImageLoaded(homePage, initialImageUrl);
    await expect(homePage.errorMessage).not.toBeVisible();
    await expect(homePage.nextImageButton).toBeEnabled();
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

test("should preserve the last successful image and allow a retry after a network failure", async ({
  page,
  browserName,
  homePage,
  catApiMock,
  consoleErrors,
}) => {
  await homePage.goto();
  await expectImageLoaded(homePage, initialImageUrl);
  await homePage.requestNextImage();
  await expectImageLoaded(homePage, nextImageUrl);

  catApiMock.abortOnce();
  const [failedRequest] = await Promise.all([
    page.waitForEvent("requestfailed", {
      predicate: (request) => request.url() === catApiUrl,
    }),
    homePage.requestNextImage(),
  ]);
  const failure = failedRequest.failure();
  expect(failure).not.toBeNull();

  await expect(homePage.errorMessage).toBeVisible();
  await expectImageLoaded(homePage, nextImageUrl);
  await expect(homePage.nextImageButton).toBeEnabled();

  catApiMock.respondOnce({ json: [{ url: initialImageUrl }] });
  await homePage.requestNextImage();
  await expectImageLoaded(homePage, initialImageUrl);
  await expect(homePage.errorMessage).not.toBeVisible();
  await expect(homePage.nextImageButton).toBeEnabled();

  // Firefox reports the aborted cross-origin request as a CORS error without a location.
  const firefoxAbortError = `[JavaScript Error: "Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at ${catApiUrl}. (Reason: CORS request did not succeed). Status code: (null)."]`;
  const unexpectedErrors = consoleErrors.filter(({ url, text }) => {
    if (!failure) return true;
    const networkError = url === catApiUrl && text.includes(failure.errorText);
    const firefoxCorsError =
      browserName === "firefox" && url === "" && text === firefoxAbortError;
    return !(networkError || firefoxCorsError);
  });
  expect(unexpectedErrors).toEqual([]);
});
