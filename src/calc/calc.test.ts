import { describe, expect, it } from "vitest";
import {
  calculateLanding, calculateTakeoff, describeWind, exportFile, headwindComponent, importFile, interpolate,
  parseNumber, runwayNameError, AIRCRAFT, AIRPORTS, A320_DISTANCE, type LandingInputs, type LandingResult,
  type Overrides, type TakeoffResult,
} from "./index";
import { cleanFlightNumber, landingSummary, takeoffSummary } from "./discord";

const base: LandingInputs = {
  aircraft: "A320", airport: "SPC", runway: "18", weight: "50", temperature: "27",
  windDirection: "", windSpeed: "0", surface: "wet", approach: "visual", flapProblem: false,
};
const land = (p: Partial<LandingInputs>, overrides?: Overrides) => {
  const r = calculateLanding({ ...base, ...p }, { overrides });
  if (!r.ok) throw new Error(r.problems.join(" | "));
  return r as LandingResult;
};
const takeoff = (p: Partial<LandingInputs>, overrides?: Overrides) => {
  const r = calculateTakeoff({ ...base, ...p }, { overrides });
  if (!r.ok) throw new Error(r.problems.join(" | "));
  return r as TakeoffResult;
};
const problems = (p: Partial<LandingInputs>) => {
  const r = calculateLanding({ ...base, ...p });
  return r.ok ? [] : r.problems;
};
const texts = (r: { cautions: { text: string }[] }) => r.cautions.map((c) => c.text).join(" | ");

describe("required checks", () => {
  it.each([
    ["SPC", "18", "27", "MEDIUM", 1600],
    ["ILO", "20", "32", "LOW", 2233],
    ["PLQ", "19", "20", "MEDIUM", 1544],
  ] as const)("A320 wet calm 50 t at %s %s", (airport, runway, temperature, brake, metres) => {
    const r = land({ airport, runway, temperature });
    expect(r.vapp.value).toBe(121);
    expect(r.flaps.value).toBe("FULL");
    expect(r.autobrakeText).toBe(brake);
    expect(Math.abs(r.distance!.needed - metres)).toBeLessThanOrEqual(2);
  });
  it("A320 take-off 60 t", () => {
    const r = takeoff({ weight: "60" });
    expect([r.flaps.value, r.v1.value, r.vr.value, r.v2.value]).toEqual(["1", 125, 125, 132]);
  });
  it("ATR 72 landing 17 t", () => {
    const r = land({ aircraft: "ATR72", weight: "17" });
    expect([r.vapp.value, r.flaps.value, r.autobrakeText]).toEqual([96, "30", "BRAKE BY HAND"]);
    expect(r.distance).toBeNull();
    expect(r.noDistanceReason).toBe("No distance data for the ATR 72 yet.");
  });
  it("ATR 72 landing 17 t with a flap problem", () => {
    const r = land({ aircraft: "ATR72", weight: "17", flapProblem: true });
    expect([r.vapp.value, r.flaps.value]).toEqual([107, "15"]);
  });
});

describe("source data", () => {
  it("matches the airport brief", () => {
    expect(AIRPORTS.flatMap((a) => a.runways.map((r) => [a.icao, a.elevation, a.defaultTemp, r.id, r.heading, r.takeoffLength, r.landingLength, r.ils]))).toEqual([
      ["GCLA", 107, 27, "18", 183, 2110, 2058, false], ["GCLA", 107, 27, "36", 3, 2200, 2058, false],
      ["RPVI", 153, 32, "02", 24, 2500, 2500, false], ["RPVI", 153, 32, "20", 204, 2500, 2500, true],
      ["EYPA", 33, 20, "01", 7, 2280, 2130, false], ["EYPA", 33, 20, "19", 187, 2280, 2130, true],
    ]);
  });
  it("matches the distance brief", () => {
    const row = (s: "dry" | "wet") => Object.values(A320_DISTANCE[s]).map((r) => [r.base, r.speed, r.alt, r.tail, r.temp]);
    expect(row("dry")).toEqual([[1860, 130, 70, 200, 70], [1330, 90, 50, 140, 40], [1060, 70, 40, 130, 30]]);
    expect(row("wet")).toEqual([[1860, 130, 70, 200, 70], [1380, 110, 70, 200, 60], [1320, 110, 70, 200, 60]]);
  });
  it.each([[13, 104, 110, 96, 107], [17, 104, 110, 96, 107], [18, 104, 110, 99, 111], [19, 104, 110, 102, 114],
    [20, 105, 110, 105, 117], [21, 106, 111, 108, 120], [22, 111, 114, 111, 124]])("ATR 72 row %s t", (w, v1, v2, v30, v15) => {
    const p = { aircraft: "ATR72" as const, weight: String(w) };
    const t = takeoff(p);
    expect([t.v1.value, t.vr.value, t.v2.value, t.flaps.value]).toEqual([v1, v1, v2, "15"]);
    expect(land(p).vapp.value).toBe(v30);
    expect(land({ ...p, flapProblem: true }).vapp.value).toBe(v15);
  });
  it.each([[42.5, 122, 126], [50, 122, 126], [55, 124, 127], [57.5, 125, 130]])("A320 take-off %s t", (w, v1, v2) => {
    const t = takeoff({ weight: String(w) });
    expect([t.v1.value, t.vr.value, t.v2.value]).toEqual([v1, v1, v2]);
  });
});

describe("speeds and interpolation", () => {
  it("is linear between rows and flat outside", () => {
    expect(interpolate(AIRCRAFT.A320.v2, 52.5)).toBe(126.5);
    expect(interpolate(AIRCRAFT.A320.v2, 1)).toBe(126);
    expect(interpolate(AIRCRAFT.A320.v2, 99)).toBe(132);
  });
  it.each([[50, 121], [52, 123], [52.5, 123], [55, 125], [60, 130]])("A320 VAPP at %s t", (w, v) =>
    expect(land({ weight: String(w) }).vapp.value).toBe(v));
  it("adds 5 from 20 kt of headwind, not before", () => {
    expect(land({ windDirection: "183", windSpeed: "19" }).vapp.value).toBe(121);
    expect(land({ windDirection: "183", windSpeed: "20" }).vapp.value).toBe(126);
    expect(land({ aircraft: "ATR72", weight: "17", windDirection: "183", windSpeed: "20" }).vapp.value).toBe(101);
  });
});

describe("distance", () => {
  it("gives no credit for headwind or for cold air", () => {
    const calm = land({}).distance!.stops;
    expect(land({ windDirection: "183", windSpeed: "10" }).distance!.stops).toEqual(calm);
    expect(land({ temperature: "-20" }).distance!.stops).toEqual(land({ temperature: "14" }).distance!.stops);
  });
  it("adds distance for a tailwind", () => {
    // Wet MEDIUM: 1.15 x 200 x 5 / 5 = 230 m more.
    const med = (r: LandingResult) => r.distance!.stops[1].distance;
    expect(Math.abs(med(land({ windDirection: "3", windSpeed: "5" })) - med(land({})) - 230)).toBeLessThanOrEqual(1);
  });
  it("moves from MEDIUM to MAX with a caution, then to DO NOT LAND", () => {
    const max = land({ windDirection: "3", windSpeed: "9", weight: "50" });
    expect(max.autobrakeText).toBe("MAX");
    expect(texts(max)).toContain("Only MAX autobrake fits");
    const none = land({ windDirection: "3", windSpeed: "15", weight: "60" });
    expect(none.doNotLand).toBe(true);
    expect(none.autobrake).toBeNull();
    expect(none.distance!.spare).toBeLessThan(0);
    expect(texts(none)).toContain("DO NOT LAND ON THIS RUNWAY");
  });
  it("needed plus spare is the runway available", () => {
    const r = land({});
    expect(r.distance!.needed + r.distance!.spare).toBe(r.runwayAvailable);
  });
});

describe("wind", () => {
  it("handles pure crosswind and wrap-around", () => {
    expect(headwindComponent(93, 20, 3)).toBe(0);
    expect(headwindComponent(360, 10, 3)).toBeGreaterThan(9.9);
    expect(describeWind(0)).toEqual({ kind: "NONE", knots: 0 });
  });
  it("offers the opposite runway for any tailwind", () => {
    const r = land({ windDirection: "3", windSpeed: "1" });
    expect(r.wind).toEqual({ kind: "TAILWIND", knots: 1 });
    expect(r.cautions[0].switchTo).toBe("36");
  });
  it("warns above 10 kt, not at 10 kt", () => {
    expect(texts(takeoff({ windDirection: "3", windSpeed: "10" }))).not.toContain("too strong");
    const r = takeoff({ windDirection: "3", windSpeed: "11" });
    expect(texts(r)).toBe("Tailwind too strong. Use the other runway.");
    expect(r.cautions[0].switchTo).toBe("36");
  });
});

describe("missing and wrong inputs give no result", () => {
  it.each([
    [{ airport: null, runway: null }, "Airport is missing"], [{ runway: null }, "Runway is missing"],
    [{ weight: "" }, "Weight is missing"], [{ weight: "abc" }, "Weight is not a number"],
    [{ temperature: " " }, "Temperature is missing"], [{ windSpeed: "" }, "Wind speed is missing"],
    [{ windSpeed: "8" }, "Wind direction is missing"], [{ windSpeed: "8", windDirection: "400" }, "Wind direction must be"],
    [{ weight: "42.4" }, "too light"], [{ weight: "60.1" }, "too heavy"], [{ windSpeed: "-5" }, "Wind speed must be"],
    [{ aircraft: "ATR72", weight: "12.9" }, "too light"], [{ aircraft: "ATR72", weight: "22.1" }, "too heavy"],
  ] as [Partial<LandingInputs>, string][])("%o", (p, message) => {
    expect(problems(p).join(" ")).toContain(message);
    expect(calculateTakeoff({ ...base, ...p }).ok).toBe(false);
  });
  it("lists every problem at once", () => expect(problems({ airport: null, weight: "", temperature: "" })).toHaveLength(3));
  it("accepts the edges and a decimal comma", () => {
    expect(problems({ weight: "42,5" })).toEqual([]);
    expect(problems({ weight: "60" })).toEqual([]);
    expect(parseNumber("50,5")).toBe(50.5);
    expect(parseNumber("1e3")).toBeNaN();
  });
});

describe("approach", () => {
  it("sets the gate", () => {
    expect(land({ approach: "ils" }).gate.feet).toBe(1000);
    expect(land({ approach: "visual" }).gate.feet).toBe(500);
  });
  it("warns about ILS only where there is none", () => {
    expect(texts(land({ approach: "ils" }))).toContain("No ILS at the real airport");
    expect(texts(land({ approach: "ils", airport: "ILO", runway: "20", temperature: "32" }))).toBe("");
    expect(texts(land({ approach: "ils", airport: "ILO", runway: "02", temperature: "32" }))).toContain("No ILS");
  });
});

describe("game-tested numbers", () => {
  it("replaces results and marks them", () => {
    const o: Overrides = { A320: { v1: 120, vapp: 130, autobrake: "MAX" }, ATR72: {} };
    const t = takeoff({}, o);
    expect(t.v1).toEqual({ value: 120, gameTested: true });
    expect(t.vr).toEqual({ value: 122, gameTested: false });
    const l = land({}, o);
    expect(l.vapp).toEqual({ value: 130, gameTested: true });
    expect(l.autobrake).toEqual({ value: "MAX", gameTested: true });
    expect(l.distance!.chosen).toBe("MAX");
    expect(l.distance!.stops[1].distance).toBeGreaterThan(land({}).distance!.stops[1].distance);
  });
  it("never shortens the distance for a slow replaced speed", () =>
    expect(land({}, { A320: { vapp: 100 }, ATR72: {} }).distance!.stops)
      .toEqual(land({}, { A320: { vapp: 116 }, ATR72: {} }).distance!.stops));
  it("does not use a replaced autobrake that does not fit", () => {
    const r = land({}, { A320: { autobrake: "LOW" }, ATR72: {} });
    expect(r.autobrake).toEqual({ value: "MEDIUM", gameTested: false });
    expect(texts(r)).toContain("does not fit");
  });
  it("warns when speeds are out of order", () =>
    expect(texts(takeoff({}, { A320: { v1: 140 }, ATR72: {} }))).toContain("V1 (140) is higher than VR (122)"));
  it("has no distance for other flaps", () => {
    const r = land({}, { A320: { landingFlaps: "3" }, ATR72: {} });
    expect(r.distance).toBeNull();
    expect(r.autobrakeText).toBe("NO DATA");
  });
  it("ignores normal landing replacements in a flap problem", () => {
    const r = land({ aircraft: "ATR72", weight: "17", flapProblem: true }, { A320: {}, ATR72: { vapp: 90, landingFlaps: "30" } });
    expect(r.vapp).toEqual({ value: 107, gameTested: false });
    expect(r.flaps.value).toBe("15");
  });
  it("still gives no result outside the weight range", () =>
    expect(calculateTakeoff({ ...base, weight: "70" }, { overrides: { A320: { v1: 120 }, ATR72: {} } }).ok).toBe(false));
});

describe("import and export", () => {
  const good: Overrides = { A320: { v1: 120, vr: 121, v2: 126, landingFlaps: "FULL" }, ATR72: { autobrake: "LOW" } };
  it("round-trips", () => expect(importFile(exportFile(good))).toEqual({ ok: true, overrides: good }));
  const file = (aircraft: unknown, extra = {}) =>
    JSON.stringify({ format: "astools-game-tested-numbers", version: 1, aircraft, ...extra });
  it.each([
    ["not json", "damaged"], ["", "damaged"], ["[]", "not an ASTools"], ["null", "not an ASTools"],
    [file({ A320: {}, ATR72: {} }, { version: 2 }), "different version"],
    [file(null), "numbers are missing"], [file({ A320: {} }), "ATR 72 part is missing"],
    [file({ A320: { v1: "120" }, ATR72: {} }), "A320 V1 must be"], [file({ A320: { v1: 999 }, ATR72: {} }), "A320 V1 must be"],
    [file({ A320: { v1: 120.5 }, ATR72: {} }), "whole number"], [file({ A320: { v1: 130, vr: 120 }, ATR72: {} }), "higher than VR"],
    [file({ A320: { autobrake: "HIGH" }, ATR72: {} }), "Autobrake must be"], [file({ A320: { x: 1 }, ATR72: {} }), "unknown entry"],
    [file({ A320: {}, ATR72: {}, B737: {} }), "unknown aircraft"], ["x".repeat(70000), "too large"],
    ['{"format":"astools-game-tested-numbers","version":1,"aircraft":{"A320":{"__proto__":{}},"ATR72":{}}}', "unknown entry"],
  ])("refuses a broken file %#", (text, why) => {
    const r = importFile(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(why);
  });
});

describe("Discord text and names", () => {
  it("has every take-off result", () => {
    const text = takeoffSummary(base, takeoff({}), "nz 12*3", {});
    for (const s of ["NEW ZEALAND AS | TAKE-OFF", "Flight: NZ 123", "A320", "La Palma (SPC / GCLA)", "Runway: 18", "50 t",
      "Flaps: **1**", "V1: **122 kt**", "VR: **122 kt**", "V2: **126 kt**", "2,110 m", "No headwind or tailwind"]) expect(text).toContain(s);
  });
  it("has every landing result, renamed runways and cautions", () => {
    const names = { "SPC-18": "18L" };
    const text = landingSummary({ ...base, approach: "ils" }, land({ approach: "ils" }), "", names);
    for (const s of ["Runway: 18L", "VAPP): **121 kt**", "Flaps: **FULL**", "Autobrake: **MEDIUM**", "needed: 1,6", "available: 2,058 m",
      "spare: 45", "Stable by 1,000 ft", "CAUTION: No ILS"]) expect(text).toContain(s);
    expect(text).not.toContain("Flight:");
  });
  it("cleans flight numbers and checks runway names", () => {
    expect(cleanFlightNumber("@everyone**nz1")).toBe("EVERYONENZ");
    expect(runwayNameError("18L", "36")).toBeNull();
    expect(runwayNameError("36", "36")).toContain("same name");
    expect(runwayNameError("", "36")).toContain("1 to 4");
  });
});
