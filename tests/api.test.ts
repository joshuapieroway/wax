import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

let server: ViteDevServer;
let api: typeof import("../src/lib/api.ts");

before(async () => {
  server = await createServer({
    root,
    configFile: false,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
  });
  api = (await server.ssrLoadModule("/src/lib/api.ts")) as typeof api;
});

after(async () => {
  await server.close();
});

test("parseLibrary accepts the export envelope", () => {
  const albums = api.parseLibrary(
    JSON.stringify({
      app: "wax",
      version: 1,
      albums: [
        {
          id: "album_1",
          title: "Ethereality",
          artist: "Pastel Ghost",
          year: 2018,
          genres: ["Dream Pop"],
          format: "Vinyl",
          label: "Ghostly",
          cover: "",
          accent: "#f2a878",
          rating: 8.4,
          notes: "",
          addedAt: "2024-01-01T00:00:00.000Z",
          tracks: [{ id: "track_1", title: "Intro", duration: 120, rating: 9 }],
        },
      ],
    }),
  );
  assert.equal(albums.length, 1);
  assert.equal(albums[0].title, "Ethereality");
  assert.equal(albums[0].tracks[0].rating, 9);
});

test("parseLibrary rejects arrays that are not albums", () => {
  assert.throws(() => api.parseLibrary(JSON.stringify([1, 2, 3])), /not-a-library/);
  assert.throws(
    () => api.parseLibrary(JSON.stringify([{ title: "" }])),
    /not-a-library/,
  );
  assert.throws(() => api.parseLibrary(JSON.stringify({ hello: "world" })), /not-a-library/);
});

test("parseLibrary fills in missing tracks and legacy genre fields", () => {
  const [album] = api.parseLibrary(
    JSON.stringify([
      {
        id: "album_1",
        title: "Legacy",
        genre: "Shoegaze",
        tracks: [null, 5, { title: "Only real track", rating: 7.26 }],
      },
    ]),
  );
  assert.deepEqual(album.genres, ["Shoegaze"]);
  assert.deepEqual(
    album.tracks.map((track) => track.title),
    ["Only real track"],
  );
  assert.equal(album.tracks[0].id, "track_0_2");
  assert.equal(album.tracks[0].rating, 7.3);
  assert.equal(album.format, "Vinyl");
  assert.equal(album.year, 0);
  assert.equal(album.rating, 0);
});

test("parseLibrary keeps every album even without ids", () => {
  const albums = api.parseLibrary(
    JSON.stringify([{ title: "One" }, { title: "Two" }]),
  );
  assert.deepEqual(
    albums.map((album) => album.id),
    ["album_0", "album_1"],
  );
});
