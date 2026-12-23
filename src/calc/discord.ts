/** Plain-text summaries for "Copy for Discord". */
import {
  AIRCRAFT, runwayName, type FlightInputs, type LandingInputs, type LandingResult, type RunwayNames,
  type TakeoffResult, type Value, type Wind,
} from "./index";

export const metres = (n: number) => `${n.toLocaleString("en-US")} m`;
export const windText = (w: Wind) => (w.kind === "NONE" ? "No headwind or tailwind" : `${w.kind === "HEADWIND" ? "Headwind" : "Tailwind"} ${w.knots} kt`);

/** Letters, numbers, spaces and dashes only, so a flight number cannot break the Discord message. */
export const cleanFlightNumber = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 10);

const show = (v: Value<string | number>, unit = "") => `${v.value}${unit}${v.gameTested ? " (GAME-TESTED)" : ""}`;

function head(title: string, input: FlightInputs, r: TakeoffResult | LandingResult, flight: string, names: RunwayNames) {
  const f = cleanFlightNumber(flight).trim();
  const wind = Number(input.windSpeed.replace(",", ".")) === 0
    ? "calm" : `${input.windDirection.trim().padStart(3, "0")} / ${input.windSpeed.trim()} kt`;
  return [
    `**NEW ZEALAND AS | ${title}**`,
    ...(f ? [`Flight: ${f}`] : []),
    `Aircraft: ${AIRCRAFT[input.aircraft].name}`,
    `Airport: ${r.airport.name} (${r.airport.iata} / ${r.airport.icao})`,
    `Runway: ${runwayName(names, r.airport.id, r.runway.id)}`,
    `Weight: ${r.weight} t`,
    `Wind: ${wind}, surface ${input.surface}, ${input.temperature.trim()} C`,
    "",
  ];
}

const tail = (r: TakeoffResult | LandingResult) =>
  r.cautions.length ? ["", ...r.cautions.map((c) => `CAUTION: ${c.text}`)] : [];

export function takeoffSummary(input: FlightInputs, r: TakeoffResult, flight: string, names: RunwayNames = {}): string {
  return [
    ...head("TAKE-OFF", input, r, flight, names),
    `Flaps: **${show(r.flaps)}**`,
    `V1: **${show(r.v1, " kt")}**`,
    `VR: **${show(r.vr, " kt")}**`,
    `V2: **${show(r.v2, " kt")}**`,
    `Runway length: ${metres(r.runwayLength)}`,
    windText(r.wind),
    ...tail(r),
  ].join("\n");
}

export function landingSummary(input: LandingInputs, r: LandingResult, flight: string, names: RunwayNames = {}): string {
  return [
    ...head("LANDING", input, r, flight, names),
    `Approach: ${input.approach === "ils" ? "ILS" : "Visual"}`,
    ...(input.aircraft === "ATR72" && input.flapProblem ? ["Flap problem: yes"] : []),
    `Landing speed (VAPP): **${show(r.vapp, " kt")}**`,
    `Flaps: **${show(r.flaps)}**`,
    `Autobrake: **${r.autobrake ? show(r.autobrake) : r.autobrakeText}**`,
    ...(r.distance
      ? [
          `Distance needed: ${metres(r.distance.needed)}${r.doNotLand ? " (MAX)" : ""}`,
          `Runway available: ${metres(r.runwayAvailable)}`,
          r.distance.spare >= 0 ? `Distance spare: ${metres(r.distance.spare)}` : `Too short by: ${metres(-r.distance.spare)}`,
        ]
      : [`Runway available: ${metres(r.runwayAvailable)}`, r.noDistanceReason ?? "No distance data."]),
    windText(r.wind),
    `Stable by ${metres(r.gate.feet).replace(" m", " ft")}. Not stable = go around.`,
    ...tail(r),
  ].join("\n");
}
