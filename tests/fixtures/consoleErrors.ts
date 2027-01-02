import {
  type ConsoleMessage,
  expect,
  type Page,
  type PlaywrightWorkerOptions,
  type Request,
  type Response,
} from "@playwright/test";

type BrowserConsoleError = {
  text: string;
  url: string;
};

type ExpectedError = (error: BrowserConsoleError) => boolean;

export type ConsoleErrorMonitor = {
  allowHttpError: (response: Response) => void;
  allowNetworkError: (request: Request) => void;
};

type ConsoleErrorContext = { page: Page } & Pick<
  PlaywrightWorkerOptions,
  "browserName"
>;

const createHttpErrorMatcher = (response: Response): ExpectedError => {
  const responseUrl = response.url();
  const statusPattern = new RegExp(`\\b${response.status()}\\b`);
  return ({ url, text }) => url === responseUrl && statusPattern.test(text);
};

const createNetworkErrorMatcher = (
  request: Request,
  browserName: PlaywrightWorkerOptions["browserName"],
): ExpectedError => {
  const failure = request.failure();
  if (!failure) {
    throw new Error("The request did not fail");
  }

  const requestUrl = request.url();
  // Firefox reports the aborted cross-origin request as a CORS error without a location.
  const firefoxAbortError = `[JavaScript Error: "Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at ${requestUrl}. (Reason: CORS request did not succeed). Status code: (null)."]`;
  return ({ url, text }) => {
    const networkError = url === requestUrl && text.includes(failure.errorText);
    const firefoxCorsError =
      browserName === "firefox" && url === "" && text === firefoxAbortError;
    return networkError || firefoxCorsError;
  };
};

export const monitorConsoleErrors = async (
  { page, browserName }: ConsoleErrorContext,
  use: (monitor: ConsoleErrorMonitor) => Promise<void>,
) => {
  const errors: BrowserConsoleError[] = [];
  const expectedErrors: ExpectedError[] = [];

  const onConsole = (message: ConsoleMessage) => {
    if (message.type() !== "error") return;
    const text = message.text();
    // Next.js開発サーバー固有のMIMEタイプ警告は除外する
    if (text.includes("_clientMiddlewareManifest")) return;
    errors.push({ text, url: message.location().url });
  };

  page.on("console", onConsole);
  try {
    await use({
      allowHttpError(response) {
        expectedErrors.push(createHttpErrorMatcher(response));
      },
      allowNetworkError(request) {
        expectedErrors.push(createNetworkErrorMatcher(request, browserName));
      },
    });
  } finally {
    page.off("console", onConsole);
    const unexpectedErrors = errors.filter(
      (error) => !expectedErrors.some((matches) => matches(error)),
    );
    expect(
      unexpectedErrors,
      "予期しないconsole.errorが発生しました:\n" +
        unexpectedErrors.map(({ text }) => text).join("\n"),
    ).toEqual([]);
  }
};
