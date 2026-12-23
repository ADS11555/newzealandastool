/** All ASTools calculations. No UI code belongs in this folder. */
import {
  A320_DISTANCE, A320_LOWEST_SPEED, AIRCRAFT, AIRPORTS, ATR_FLAP_PROBLEM_FLAPS, ATR_VAPP_FLAPS_15,
  ATR_VAPP_FLAPS_30, BRAKE_BY_HAND, BRAKES,
  type AircraftId, type Airport, type AirportId, type Approach, type Brake, type Runway, type Surface, type Table,
} from "./data";
import { NO_OVERRIDES, speedOrderError, type Overrides } from "./overrides";

export * from "./data";
export * from "./overrides";

/** Raw inputs, as typed. Number fields stay text so that an empty box is "missing", not zero. */
export interface FlightInputs {
  aircraft: AircraftId;
  airport: AirportId | null;
  runway: string | null;
  weight: string;
  temperature: string;
  windDirection: string;
  windSpeed: string;
  surface: Surface;
}
export interface LandingInputs extends FlightInputs {
  approach: Approach;
  flapProblem: boolean;
}

export type RunwayNames = Record<string, string>;
export interface CalcOptions { overrides?: Overrides; runwayNames?: RunwayNames }

export interface Value<T> { value: T; gameTested: boolean }
export interface Caution { text: string; switchTo?: string; severe?: boolean }

export interface Wind { kind: "HEADWIND" | "TAILWIND" | "NONE"; knots: number }

export interface Blocked { ok: false; problems: string[] }

export interface TakeoffResult {
  ok: true;
  airport: Airport;
  runway: Runway;
  weight: number;
  flaps: Value<string>;
  v1: Value<number>;
  vr: Value<number>;
  v2: Value<number>;
  runwayLength: number;
  wind: Wind;
  cautions: Caution[];
}

export interface BrakeStop { brake: Brake; distance: number; fits: boolean }

export interface LandingResult {
  ok: true;
  airport: Airport;
  runway: Runway;
  weight: number;
  vapp: Value<number>;
  flaps: Value<string>;
  /** null means no setting is safe or there is no data: see `autobrakeText`. */
  autobrake: Value<string> | null;
  autobrakeText: string;
  runwayAvailable: number;
  /** null when there is no distance data. */
  distance: { needed: number; spare: number; chosen: Brake; stops: BrakeStop[] } | null;
  noDistanceReason: string | null;
  doNotLand: boolean;
  gate: { feet: number; approach: Approach };
  wind: Wind;
  notes: string[];
  cautions: Caution[];
}

const EPS = 1e-6;
const ceil = (n: number) => Math.ceil(n - EPS);

/** Linear between rows; flat below the first row and above the last. */
export function interpolate(table: Table, weight: number): number {
  if (weight <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [w1, v1] = table[i];
    if (weight <= w1) {
      const [w0, v0] = table[i - 1];
      return v0 + ((v1 - v0) * (weight - w0)) / (w1 - w0);
    }
  }
  return table[table.length - 1][1];
}

/** Accepts "50", "50.5" and "50,5". Returns null when empty and NaN when it is not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".").replace("\u2212", "-");
  if (t === "") return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

/** Positive = headwind, negative = tailwind, in kt. */
export function headwindComponent(direction: number, speed: number, heading: number): number {
  const c = speed * Math.cos(((direction - heading) * Math.PI) / 180);
  return Math.abs(c) < EPS ? 0 : c;
}

/** Headwind is rounded down and tailwind up, so the number on screen is never flattering. */
export function describeWind(component: number): Wind {
  if (component < 0) return { kind: "TAILWIND", knots: ceil(-component) };
  const knots = Math.floor(component + EPS);
  return knots > 0 ? { kind: "HEADWIND", knots } : { kind: "NONE", knots: 0 };
}

export const isaTemperature = (elevation: number) => 15 - 0.0019812 * elevation;

export const findAirport = (id: AirportId | null) => AIRPORTS.find((a) => a.id === id) ?? null;
export const runwayKey = (airport: AirportId, runway: string) => `${airport}-${runway}`;
export const runwayName = (names: RunwayNames | undefined, airport: AirportId, runway: string) =>
  names?.[runwayKey(airport, runway)] ?? runway;

/** Returns an error in plain words, or null when the name can be used. */
export function runwayNameError(name: string, otherName: string): string | null {
  if (!/^[A-Z0-9]{1,4}$/.test(name)) return "Use 1 to 4 letters or numbers.";
  if (name === otherName) return "Both runways cannot have the same name.";
  return null;
}

export function a320Distance(p: {
  brake: Brake; surface: Surface; weight: number; vapp: number; lowestSpeed: number;
  elevation: number; tailwind: number; temperature: number;
}): number {
  const d = A320_DISTANCE[p.surface][p.brake];
  // A slower speed than the lowest speed never earns a shorter distance.
  const extraSpeed = Math.max(0, p.vapp - p.lowestSpeed);
  return 1.15 * (
    d.base
    - 10 * (68 - p.weight)
    + (d.speed * extraSpeed) / 5
    + (d.alt * p.elevation) / 1000
    + (d.tail * Math.max(0, p.tailwind)) / 5
    + (d.temp * Math.max(0, p.temperature - isaTemperature(p.elevation))) / 10
  );
}

interface Checked { airport: Airport; runway: Runway; weight: number; temperature: number; component: number }

function check(input: FlightInputs): Checked | Blocked {
  const problems: string[] = [];
  const ac = AIRCRAFT[input.aircraft];
  const airport = findAirport(input.airport);
  const runway = airport?.runways.find((r) => r.id === input.runway) ?? null;
  if (!airport) problems.push("Airport is missing. Choose an airport.");
  else if (!runway) problems.push("Runway is missing. Choose a runway.");

  const number = (text: string, name: string, min: number, max: number, unit: string): number => {
    const n = parseNumber(text);
    if (n === null) problems.push(`${name} is missing. Type it in.`);
    else if (Number.isNaN(n)) problems.push(`${name} is not a number. Type it again.`);
    else if (n < min || n > max) problems.push(`${name} must be from ${min} to ${max} ${unit}.`);
    else return n;
    return NaN;
  };

  const weight = parseNumber(input.weight);
  if (weight === null) problems.push("Weight is missing. Type it in.");
  else if (Number.isNaN(weight)) problems.push("Weight is not a number. Type it again.");
  else if (weight < ac.minWeight) {
    problems.push(`${weight} t is too light for the ${ac.name}. Allowed: ${ac.minWeight} to ${ac.maxWeight} t. Check the weight.`);
  } else if (weight > ac.maxWeight) {
    problems.push(`${weight} t is too heavy for the ${ac.name}. Allowed: ${ac.minWeight} to ${ac.maxWeight} t. Take less fuel.`);
  }

  const speed = number(input.windSpeed, "Wind speed", 0, 99, "kt");
  let direction = 0;
  if (speed > 0 || input.windDirection.trim() !== "") {
    direction = number(input.windDirection, "Wind direction", 0, 360, "degrees");
  }
  let temperature = NaN;
  if (!airport && parseNumber(input.temperature) === null) {
    problems.push("Temperature is missing. Choosing an airport fills it in.");
  } else {
    temperature = number(input.temperature, "Temperature", -50, 60, "C");
  }

  if (problems.length || !airport || !runway || weight === null) return { ok: false, problems };
  return { airport, runway, weight, temperature, component: headwindComponent(direction, speed, runway.heading) };
}

const isBlocked = (c: Checked | Blocked): c is Blocked => "ok" in c;

function windCautions(c: Checked, names: RunwayNames | undefined): Caution[] {
  const wind = describeWind(c.component);
  if (wind.kind !== "TAILWIND") return [];
  const other = c.airport.runways.find((r) => r.id !== c.runway.id)!;
  if (-c.component > 10 + EPS) {
    return [{ text: "Tailwind too strong. Use the other runway.", switchTo: other.id, severe: true }];
  }
  return [{
    text: `Tailwind ${wind.knots} kt. Runway ${runwayName(names, c.airport.id, other.id)} is better: it has a headwind.`,
    switchTo: other.id,
  }];
}

const pick = <T>(calculated: T, replacement: T | undefined): Value<T> =>
  replacement === undefined ? { value: calculated, gameTested: false } : { value: replacement, gameTested: true };

export function calculateTakeoff(input: FlightInputs, options: CalcOptions = {}): TakeoffResult | Blocked {
  const c = check(input);
  if (isBlocked(c)) return c;
  const ac = AIRCRAFT[input.aircraft];
  const o = (options.overrides ?? NO_OVERRIDES)[input.aircraft];
  const v1 = pick(ceil(interpolate(ac.v1, c.weight)), o.v1);
  const vr = pick(ceil(interpolate(ac.vr, c.weight)), o.vr);
  const v2 = pick(ceil(interpolate(ac.v2, c.weight)), o.v2);
  const flaps = pick(ac.takeoffFlaps, o.takeoffFlaps);

  const cautions = windCautions(c, options.runwayNames);
  const order = speedOrderError({ v1: v1.value, vr: vr.value, v2: v2.value }, ac.name);
  if (order) {
    cautions.push({ text: `${order}. Do not use these speeds. Fix the game-tested numbers in Settings.`, severe: true });
  }
  if (flaps.value !== ac.takeoffFlaps && !(v1.gameTested && vr.gameTested && v2.gameTested)) {
    cautions.push({ text: `Calculated speeds are for flaps ${ac.takeoffFlaps}. Ask an instructor for flaps ${flaps.value} speeds.` });
  }
  return {
    ok: true, airport: c.airport, runway: c.runway, weight: c.weight, flaps, v1, vr, v2,
    runwayLength: c.runway.takeoffLength, wind: describeWind(c.component), cautions,
  };
}

export function calculateLanding(input: LandingInputs, options: CalcOptions = {}): LandingResult | Blocked {
  const c = check(input);
  if (isBlocked(c)) return c;
  const ac = AIRCRAFT[input.aircraft];
  const all = (options.overrides ?? NO_OVERRIDES)[input.aircraft];
  const isAtr = input.aircraft === "ATR72";
  const flapProblem = isAtr && input.flapProblem;
  // Game-tested speed and flaps are for a normal landing, so a flap problem ignores them.
  const o = flapProblem ? { ...all, vapp: undefined, landingFlaps: undefined } : all;

  const lowestSpeed = interpolate(A320_LOWEST_SPEED, c.weight);
  const baseVapp = isAtr
    ? interpolate(flapProblem ? ATR_VAPP_FLAPS_15 : ATR_VAPP_FLAPS_30, c.weight)
    : lowestSpeed + 5;
  const vapp = pick(ceil(baseVapp) + (c.component >= 20 - EPS ? 5 : 0), o.vapp);
  const standardFlaps = flapProblem ? ATR_FLAP_PROBLEM_FLAPS : ac.landingFlaps;
  const flaps = pick(standardFlaps, o.landingFlaps);

  const cautions = windCautions(c, options.runwayNames);
  const notes: string[] = [];
  if (input.approach === "ils" && !c.runway.ils) {
    cautions.push({ text: "No ILS at the real airport. Use it only if the game offers one, or fly a visual approach." });
  }
  if (flaps.value !== standardFlaps && !vapp.gameTested) {
    cautions.push({ text: `The calculated speed is for flaps ${standardFlaps}. Ask an instructor for the flaps ${flaps.value} speed.` });
  }
  if (flapProblem && (all.vapp !== undefined || all.landingFlaps !== undefined)) {
    notes.push("Flap problem: game-tested speed and flaps are not used.");
  }

  const available = c.runway.landingLength;
  let autobrake: Value<string> | null;
  let autobrakeText: string;
  let distance: LandingResult["distance"] = null;
  let noDistanceReason: string | null = null;
  let doNotLand = false;

  if (isAtr) {
    autobrake = pick(BRAKE_BY_HAND, o.autobrake);
    autobrakeText = autobrake.value;
    noDistanceReason = "No distance data for the ATR 72 yet.";
    if (!autobrake.gameTested) notes.push("If the game offers autobrake on the ATR 72, use the lowest setting.");
  } else if (flaps.value !== ac.landingFlaps) {
    noDistanceReason = `No distance data for flaps ${flaps.value}. The table is for flaps ${ac.landingFlaps} only.`;
    autobrake = o.autobrake === undefined ? null : pick("", o.autobrake);
    autobrakeText = autobrake?.value ?? "NO DATA";
  } else {
    const stops: BrakeStop[] = BRAKES.map((brake) => {
      const distance = a320Distance({
        brake, surface: input.surface, weight: c.weight, vapp: vapp.value, lowestSpeed,
        elevation: c.airport.elevation, tailwind: -c.component, temperature: c.temperature,
      });
      return { brake, distance: ceil(distance), fits: distance <= available };
    });
    const stop = (b: Brake) => stops.find((s) => s.brake === b)!;
    const comfortable = (s: BrakeStop) => s.distance <= 0.95 * available;
    let chosen: Brake = comfortable(stop("LOW")) ? "LOW" : comfortable(stop("MEDIUM")) ? "MEDIUM" : "MAX";
    let gameTested = false;
    let refused: Brake | null = null;
    const wanted = o.autobrake as Brake | undefined;
    if (wanted) {
      // A replacement is one setting for every runway, so it is used only where it fits.
      if (comfortable(stop(wanted)) || (wanted === "MAX" && stop("MAX").fits)) {
        chosen = wanted;
        gameTested = true;
      } else {
        refused = wanted;
      }
    }
    doNotLand = !stop("MAX").fits;
    if (doNotLand) {
      cautions.unshift({ text: "DO NOT LAND ON THIS RUNWAY", severe: true });
      autobrake = null;
      autobrakeText = "NONE FITS";
    } else {
      if (chosen === "MAX" && !gameTested) {
        cautions.push({ text: `Only MAX autobrake fits${refused ? `, not game-tested ${refused}` : ""}. Touch down at the start.` });
      } else if (refused) {
        cautions.push({ text: `Game-tested autobrake ${refused} does not fit here. Use ${chosen}.` });
      }
      autobrake = { value: chosen, gameTested };
      autobrakeText = chosen;
    }
    distance = { needed: stop(chosen).distance, spare: available - stop(chosen).distance, chosen, stops };
  }

  return {
    ok: true, airport: c.airport, runway: c.runway, weight: c.weight, vapp, flaps, autobrake, autobrakeText,
    runwayAvailable: available, distance, noDistanceReason, doNotLand,
    gate: { feet: input.approach === "ils" ? 1000 : 500, approach: input.approach },
    wind: describeWind(c.component), notes, cautions,
  };
}
