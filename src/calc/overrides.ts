/** "Game-tested numbers": instructor replacements, their checks and their file format. */
import { AIRCRAFT, type AircraftId } from "./data";

export interface AircraftOverrides {
  v1?: number;
  vr?: number;
  v2?: number;
  vapp?: number;
  takeoffFlaps?: string;
  landingFlaps?: string;
  autobrake?: string;
}
export type Overrides = Record<AircraftId, AircraftOverrides>;
export type OverrideKey = keyof AircraftOverrides;

export const NO_OVERRIDES: Overrides = { A320: {}, ATR72: {} };
export const SPEED_MIN = 60;
export const SPEED_MAX = 200;
export const SPEED_KEYS = ["v1", "vr", "v2", "vapp"] as const;
const FILE_FORMAT = "astools-game-tested-numbers";
const FILE_VERSION = 1;

export const OVERRIDE_LABELS: Record<OverrideKey, string> = {
  v1: "V1", vr: "VR", v2: "V2", vapp: "VAPP",
  takeoffFlaps: "Take-off flaps", landingFlaps: "Landing flaps", autobrake: "Autobrake",
};

export function overrideOptions(aircraft: AircraftId, key: OverrideKey): string[] {
  const a = AIRCRAFT[aircraft];
  if (key === "takeoffFlaps") return a.takeoffFlapOptions;
  if (key === "landingFlaps") return a.landingFlapOptions;
  if (key === "autobrake") return a.autobrakeOptions;
  return [];
}

export const validSpeed = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= SPEED_MIN && v <= SPEED_MAX;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Returns an error in plain words, or null when the set is good. */
function checkAircraft(id: AircraftId, raw: unknown): string | null {
  const name = AIRCRAFT[id].name;
  if (!isObject(raw)) return `the ${name} part is missing or broken`;
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(OVERRIDE_LABELS, key)) return `the ${name} part has an unknown entry "${key.slice(0, 30)}"`;
    const k = key as OverrideKey;
    if ((SPEED_KEYS as readonly string[]).includes(k)) {
      if (!validSpeed(value)) {
        return `${name} ${OVERRIDE_LABELS[k]} must be a whole number from ${SPEED_MIN} to ${SPEED_MAX} kt`;
      }
    } else if (typeof value !== "string" || !overrideOptions(id, k).includes(value)) {
      return `${name} ${OVERRIDE_LABELS[k]} must be one of: ${overrideOptions(id, k).join(", ")}`;
    }
  }
  return speedOrderError(raw as AircraftOverrides, name);
}

/** V1, VR and V2 must not go down. Only speeds that are present are compared. */
export function speedOrderError(s: { v1?: number; vr?: number; v2?: number }, name: string): string | null {
  const { v1, vr, v2 } = s;
  if (v1 !== undefined && vr !== undefined && v1 > vr) return `${name} V1 (${v1}) is higher than VR (${vr})`;
  if (vr !== undefined && v2 !== undefined && vr > v2) return `${name} VR (${vr}) is higher than V2 (${v2})`;
  if (v1 !== undefined && v2 !== undefined && v1 > v2) return `${name} V1 (${v1}) is higher than V2 (${v2})`;
  return null;
}

export type ParseResult = { ok: true; overrides: Overrides } | { ok: false; error: string };

const refuse = (why: string): ParseResult => ({ ok: false, error: `File refused: ${why}. Nothing was changed.` });

export function parseOverrides(raw: unknown): ParseResult {
  if (!isObject(raw)) return refuse("the numbers are missing");
  for (const key of Object.keys(raw)) {
    if (!Object.hasOwn(AIRCRAFT, key)) return refuse(`unknown aircraft "${key.slice(0, 30)}"`);
  }
  for (const id of Object.keys(AIRCRAFT) as AircraftId[]) {
    const error = checkAircraft(id, raw[id]);
    if (error) return refuse(error);
  }
  return { ok: true, overrides: { A320: { ...(raw.A320 as object) }, ATR72: { ...(raw.ATR72 as object) } } };
}

export function exportFile(overrides: Overrides): string {
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, aircraft: overrides }, null, 2) + "\n";
}

export function importFile(text: string): ParseResult {
  if (text.length > 65536) return refuse("it is too large to be an ASTools file");
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return refuse("it is damaged or is not an ASTools file");
  }
  if (!isObject(raw) || raw.format !== FILE_FORMAT) return refuse("it is not an ASTools game-tested numbers file");
  if (raw.version !== FILE_VERSION) return refuse("it was made by a different version of ASTools");
  return parseOverrides(raw.aircraft);
}

export const hasOverrides = (o: Overrides): boolean =>
  Object.values(o).some((a) => Object.keys(a).length > 0);
