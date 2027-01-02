import type { Locator, Page } from "@playwright/test";

export class HomePage {
  readonly image: Locator;
  private readonly nextImageButton: Locator;

  constructor(private readonly page: Page) {
    this.image = page.getByRole("img", { name: "A random cat" });
    this.nextImageButton = page.getByRole("button", { name: "One more cat!" });
  }

  async goto() {
    await this.page.goto("/");
  }

  async requestNextImage() {
    await this.nextImageButton.click();
  }

  async isImageLoaded() {
    return this.image.evaluate(
      (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
    );
  }
}
