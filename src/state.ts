import {
  AIRCRAFT, AIRPORTS, NO_OVERRIDES, findAirport, parseOverrides, runwayKey, runwayNameError,
  type AircraftId, type AirportId, type Approach, type LandingInputs, type Overrides, type RunwayNames, type Surface,
} from "./calc";

export type CalcTab = "takeoff" | "landing";
export type Tab = CalcTab | "settings";
export type Theme = "dark" | "light";

/** Remembered between runs. */
export interface Settings {
  theme: Theme;
  opacity: number;
  tab: Tab;
  overrides: Overrides;
  runwayNames: RunwayNames;
}
export const DEFAULT_SETTINGS: Settings = {
  theme: "dark", opacity: 90, tab: "takeoff", overrides: NO_OVERRIDES, runwayNames: {},
};

/** Aircraft, wind, surface and flight number are shared. The rest belongs to one tab. */
export interface TabInputs { airport: AirportId | null; runway: string | null; weight: string; temperature: string }
export interface Inputs {
  aircraft: AircraftId;
  windDirection: string;
  windSpeed: string;
  surface: Surface;
  flight: string;
  approach: Approach;
  flapProblem: boolean;
  takeoff: TabInputs;
  landing: TabInputs;
}
const emptyTab = (aircraft: AircraftId): TabInputs => ({
  airport: null, runway: null, weight: String(AIRCRAFT[aircraft].defaultWeight), temperature: "",
});
export const defaultInputs = (): Inputs => ({
  aircraft: "A320", windDirection: "", windSpeed: "0", surface: "dry", flight: "", approach: "visual",
  flapProblem: false, takeoff: emptyTab("A320"), landing: emptyTab("A320"),
});

/** The weights of one aircraft make no sense on the other, so both go back to the default. */
export function changeAircraft(i: Inputs, aircraft: AircraftId): Inputs {
  if (aircraft === i.aircraft) return i;
  const weight = String(AIRCRAFT[aircraft].defaultWeight);
  return { ...i, aircraft, flapProblem: false, takeoff: { ...i.takeoff, weight }, landing: { ...i.landing, weight } };
}
export const changeAirport = (t: TabInputs, airport: AirportId | null): TabInputs => {
  const found = findAirport(airport);
  return { ...t, airport, runway: null, temperature: found ? String(found.defaultTemp) : "" };
};

export const forTab = (i: Inputs, tab: CalcTab): LandingInputs => ({
  aircraft: i.aircraft, windDirection: i.windDirection, windSpeed: i.windSpeed, surface: i.surface,
  approach: i.approach, flapProblem: i.flapProblem, ...i[tab],
});

/** What the main window sends to the mini window. */
export interface Shared { inputs: Inputs; settings: Settings; tab: CalcTab; onTop: boolean }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads saved settings, keeping each good part and dropping any broken one. `lost` is true if numbers were dropped. */
export function readSettings(text: string | null): { settings: Settings; lost: boolean } {
  if (text === null) return { settings: DEFAULT_SETTINGS, lost: false };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { settings: DEFAULT_SETTINGS, lost: true };
  }
  if (!isObject(raw)) return { settings: DEFAULT_SETTINGS, lost: true };
  const parsed = parseOverrides(raw.overrides);
  const runwayNames: RunwayNames = {};
  if (isObject(raw.runwayNames)) {
    for (const airport of AIRPORTS) {
      const [a, b] = airport.runways;
      const saved = raw.runwayNames;
      const name = (id: string) => {
        const v = saved[runwayKey(airport.id, id)];
        return typeof v === "string" ? v : id;
      };
      if (runwayNameError(name(a.id), name(b.id)) || runwayNameError(name(b.id), name(a.id))) continue;
      for (const r of [a, b]) if (name(r.id) !== r.id) runwayNames[runwayKey(airport.id, r.id)] = name(r.id);
    }
  }
  const opacity = raw.opacity;
  return {
    settings: {
      theme: raw.theme === "light" ? "light" : "dark",
      opacity: typeof opacity === "number" && opacity >= 60 && opacity <= 100 ? Math.round(opacity) : DEFAULT_SETTINGS.opacity,
      tab: raw.tab === "landing" || raw.tab === "settings" ? raw.tab : "takeoff",
      overrides: parsed.ok ? parsed.overrides : NO_OVERRIDES,
      runwayNames,
    },
    lost: !parsed.ok,
  };
}
