import {
  test as base,
  type ConsoleMessage,
  type Route,
} from "@playwright/test";
import { HomePage } from "../pages/HomePage";
import { nextImageUrl } from "./catImages";

type MockResponse = NonNullable<Parameters<Route["fulfill"]>[0]>;

type CatApiMock = {
  readonly requestCount: number;
  respondOnce: (response: MockResponse, waitUntil?: Promise<void>) => void;
  abortOnce: () => void;
};

type BrowserConsoleError = {
  text: string;
  url: string;
};

type Fixtures = {
  homePage: HomePage;
  catApiMock: CatApiMock;
  consoleErrors: BrowserConsoleError[];
};

export const catApiUrl = "https://api.thecatapi.com/v1/images/search";

export const test = base.extend<Fixtures>({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  catApiMock: [
    async ({ page }, use) => {
      // Initial SSR uses the local server; client requests use a separate fixture.
      let requestCount = 0;
      let nextAction: ((route: Route) => Promise<void>) | undefined;
      const fulfill = (route: Route, response: MockResponse) =>
        route.fulfill({
          ...response,
          headers: { ...response.headers, "Access-Control-Allow-Origin": "*" },
        });

      const respondWithNextImage = async (route: Route) => {
        requestCount += 1;
        const action = nextAction;
        nextAction = undefined;
        if (action) {
          await action(route);
        } else {
          await fulfill(route, { json: [{ url: nextImageUrl }] });
        }
      };

      await page.route(catApiUrl, respondWithNextImage);
      try {
        await use({
          get requestCount() {
            return requestCount;
          },
          respondOnce(response, waitUntil) {
            nextAction = async (route) => {
              await waitUntil;
              await fulfill(route, response);
            };
          },
          abortOnce() {
            nextAction = (route) => route.abort("failed");
          },
        });
      } finally {
        await page.unroute(catApiUrl, respondWithNextImage);
      }
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, use) => {
      const errors: BrowserConsoleError[] = [];
      const onConsole = (message: ConsoleMessage) => {
        if (message.type() !== "error") return;
        // Next.js開発サーバー固有のMIMEタイプ警告は除外する
        if (message.text().includes("_clientMiddlewareManifest")) return;
        errors.push({ text: message.text(), url: message.location().url });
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
