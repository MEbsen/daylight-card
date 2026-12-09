const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "../daylight-card.js"), "utf8");
const { solarDay, localDay, daylightModel, duration } = runInNewContext(
  source + "\n({ solarDay, localDay, daylightModel, duration });",
  { HTMLElement: class {}, customElements: { get: () => true } },
);
const formatter = (timeZone) => new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "numeric", day: "numeric",
});
const copenhagen = formatter("Europe/Copenhagen");
const calculate = (day) => solarDay(day, 55.6761, 12.5683, copenhagen);

test("Copenhagen daylight is about 7 h 14 min on 8 December", () => {
  const { minutes, rise, set } = calculate(Date.UTC(2026, 11, 8));
  assert.ok(Math.abs(minutes - 434) < 2);
  assert.ok(Math.abs(rise - Date.UTC(2026, 11, 8, 7, 26)) < 120_000);
  assert.ok(Math.abs(set - Date.UTC(2026, 11, 8, 14, 39)) < 120_000);
});

test("winter comparisons change sign after the shortest day", () => {
  const before = daylightModel(Date.UTC(2026, 11, 9), calculate);
  assert.ok(before.delta(1) < 0 && before.tomorrow < 0);
  assert.equal(before.next.day, Date.UTC(2026, 11, 21));
  const after = daylightModel(Date.UTC(2027, 0, 3), calculate);
  assert.ok(after.delta(1) > 0 && after.tomorrow > 0);
  assert.equal(after.previous.day, before.next.day);
});

test("civil date follows HA through midnight and the date line", () => {
  assert.equal(localDay(Date.UTC(2026, 2, 29, 22), copenhagen), Date.UTC(2026, 2, 30));
  const apia = formatter("Pacific/Apia");
  const day = Date.UTC(2026, 11, 9);
  const { rise, set } = solarDay(day, -13.83, -171.76, apia);
  assert.equal(localDay(rise, apia), day);
  assert.equal(localDay(set, apia), day);
});

test("handles polar night and midnight sun", () => {
  const oslo = formatter("Europe/Oslo");
  assert.equal(solarDay(Date.UTC(2026, 11, 21), 69.65, 18.96, oslo).minutes, 0);
  assert.equal(solarDay(Date.UTC(2026, 5, 21), 69.65, 18.96, oslo).minutes, 1440);
});

test("small changes remain visible near the solstice", () => {
  assert.equal(duration(-0.2, true), "−12 sek.");
  assert.equal(duration(63, true), "+1 t. 3 min.");
  assert.equal(duration(-0, true), "0 min.");
});
