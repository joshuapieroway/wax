import assert from "node:assert/strict";
import test from "node:test";
import {
  albumScore,
  formatCompactDuration,
  formatDuration,
  formatTotalDuration,
  normalizeGenres,
  parseDuration,
  plural,
  scoreDistribution,
} from "../src/lib/utils.ts";

test("formatDuration never renders a 60-second remainder", () => {
  assert.equal(formatDuration(59.6), "1:00");
  assert.equal(formatDuration(119.6), "2:00");
  assert.equal(formatDuration(185), "3:05");
  assert.equal(formatDuration(0), "—");
  assert.equal(formatDuration(Number.NaN), "—");
});

test("formatTotalDuration rounds the total, not the remainder", () => {
  assert.equal(formatTotalDuration(3599), "1 hr");
  assert.equal(formatTotalDuration(3659), "1 hr 1 min");
  assert.equal(formatTotalDuration(7199), "2 hr");
  assert.equal(formatTotalDuration(90), "2 min");
  assert.equal(formatTotalDuration(0), "—");
});

test("formatCompactDuration keeps hours and minutes consistent", () => {
  assert.equal(formatCompactDuration(3599), "1h");
  assert.equal(formatCompactDuration(3659), "1h 1m");
  assert.equal(formatCompactDuration(90), "2 min");
});

test("parseDuration accepts seconds, mm:ss, and hh:mm:ss", () => {
  assert.equal(parseDuration("245"), 245);
  assert.equal(parseDuration("3:05"), 185);
  assert.equal(parseDuration("1:02:03"), 3723);
  assert.equal(parseDuration(""), 0);
  assert.equal(parseDuration("nope"), 0);
});

test("normalizeGenres trims, de-duplicates, and tidies casing", () => {
  assert.deepEqual(normalizeGenres([" indie pop ", "Indie Pop", ""]), ["Indie pop"]);
  assert.deepEqual(normalizeGenres(["rock & roll"]), ["Rock & roll"]);
  assert.deepEqual(normalizeGenres(["R&B"]), ["R&B"]);
  assert.deepEqual(normalizeGenres("not an array"), []);
});

test("scoreDistribution only counts rated scores", () => {
  const buckets = scoreDistribution([0, 1, 5, 9.4, 10, Number.NaN]);
  assert.deepEqual(
    buckets.map((bucket) => bucket.count),
    [2, 0, 1, 0, 1],
  );
});

test("albumScore falls back to the track average", () => {
  const album = {
    rating: 0,
    tracks: [
      { id: "a", title: "A", duration: 100, rating: 8 },
      { id: "b", title: "B", duration: 100, rating: 0 },
      { id: "c", title: "C", duration: 100, rating: 7 },
    ],
  };
  assert.equal(albumScore(album as never), 7.5);
});

test("plural handles the singular case", () => {
  assert.equal(plural(1, "album"), "1 album");
  assert.equal(plural(2, "album"), "2 albums");
  assert.equal(plural(2, "track", "tracks"), "2 tracks");
});
