import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

let server: ViteDevServer;
let ui: typeof import("../src/components/ui.tsx");

before(async () => {
  server = await createServer({
    root,
    configFile: false,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
  });
  ui = (await server.ssrLoadModule("/src/components/ui.tsx")) as typeof ui;
});

after(async () => {
  await server.close();
});

test("Button defaults to type=button inside a form", () => {
  const html = renderToStaticMarkup(
    createElement("form", null, createElement(ui.Button, null, "Import")),
  );
  assert.match(html, /<button type="button"/);
});

test("Button still allows an explicit submit type", () => {
  const html = renderToStaticMarkup(
    createElement(ui.Button, { type: "submit" }, "Save"),
  );
  assert.match(html, /type="submit"/);
});

test("IconButton is always type=button", () => {
  const html = renderToStaticMarkup(
    createElement(ui.IconButton, { label: "Close" }, "x"),
  );
  assert.match(html, /<button type="button"/);
});
