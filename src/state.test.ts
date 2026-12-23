import { describe, expect, it } from "vitest";
import { calculateTakeoff } from "./calc";
import { changeAircraft, changeAirport, defaultInputs, DEFAULT_SETTINGS, forTab, readSettings } from "./state";

describe("inputs", () => {
  it("start calm, at the default weight, with no airport and so no result", () => {
    const r = calculateTakeoff(forTab(defaultInputs(), "takeoff"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(["Airport is missing. Choose an airport.", "Temperature is missing. Choosing an airport fills it in."]);
  });
  it("an airport brings its temperature and clears the old runway", () => {
    const t = changeAirport({ airport: "SPC", runway: "18", weight: "50", temperature: "5" }, "ILO");
    expect(t).toEqual({ airport: "ILO", runway: null, weight: "50", temperature: "32" });
  });
  it("a new aircraft resets both weights", () => {
    const i = changeAircraft(defaultInputs(), "ATR72");
    expect([i.takeoff.weight, i.landing.weight]).toEqual(["17", "17"]);
  });
});

describe("saved settings", () => {
  it("round-trip", () => {
    const s = { ...DEFAULT_SETTINGS, theme: "light" as const, opacity: 70, overrides: { A320: { v1: 120 }, ATR72: {} }, runwayNames: { "SPC-18": "18L" } };
    expect(readSettings(JSON.stringify(s))).toEqual({ settings: s, lost: false });
  });
  it("survive a broken file and report lost numbers", () => {
    expect(readSettings("{oops")).toEqual({ settings: DEFAULT_SETTINGS, lost: true });
    expect(readSettings(null).lost).toBe(false);
    const r = readSettings(JSON.stringify({ theme: "light", opacity: 5, runwayNames: { "SPC-18": "36" }, overrides: { A320: { v1: 1 }, ATR72: {} } }));
    expect(r.lost).toBe(true);
    expect(r.settings).toMatchObject({ theme: "light", opacity: 90, runwayNames: {}, overrides: { A320: {}, ATR72: {} } });
  });
});
