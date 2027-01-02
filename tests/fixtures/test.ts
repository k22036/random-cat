import {
  test as base,
  type ConsoleMessage,
  type Route,
} from "@playwright/test";
import { HomePage } from "../pages/HomePage";
import { nextImageUrl } from "./catImages";

type Fixtures = {
  homePage: HomePage;
  catApiMock: undefined;
  consoleErrors: string[];
};

const catApiUrl = "https://api.thecatapi.com/v1/images/search";

export const test = base.extend<Fixtures>({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  catApiMock: [
    async ({ page }, use) => {
      // Initial SSR uses the local server; client requests use a separate fixture.
      const respondWithNextImage = (route: Route) =>
        route.fulfill({
          json: [{ url: nextImageUrl }],
          headers: { "Access-Control-Allow-Origin": "*" },
        });

      await page.route(catApiUrl, respondWithNextImage);
      try {
        await use(undefined);
      } finally {
        await page.unroute(catApiUrl, respondWithNextImage);
      }
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      const onConsole = (message: ConsoleMessage) => {
        if (message.type() !== "error") return;
        // Next.js開発サーバー固有のMIMEタイプ警告は除外する
        if (message.text().includes("_clientMiddlewareManifest")) return;
        errors.push(message.text());
      };

      page.on("console", onConsole);
      try {
        await use(errors);
      } finally {
        page.off("console", onConsole);
      }
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
