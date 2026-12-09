import { test as base, expect } from "@playwright/test";

function allowed(raw: string) {
  const url = new URL(raw);
  return url.hostname === "127.0.0.1" && ["3011", "5436", "6381"].includes(url.port);
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route("**/*", (route) => {
      if (!allowed(route.request().url())) {
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    await use(context);
  },
});

export { expect };
