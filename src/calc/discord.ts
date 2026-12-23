/** Plain-text summaries for "Copy for Discord". */
import {
  AIRCRAFT, type FlightInputs, type LandingInputs, type LandingResult, type TakeoffResult, type Value, type Wind,
} from "./index";

export const metres = (n: number) => `${n.toLocaleString("en-US")} m`;
export const windText = (w: Wind) => (w.kind === "NONE" ? "No headwind or tailwind" : `${w.kind === "HEADWIND" ? "Headwind" : "Tailwind"} ${w.knots} kt`);

const show = (v: Value<string | number>, unit = "") => `${v.value}${unit}${v.gameTested ? " (GAME-TESTED)" : ""}`;

function head(title: string, input: FlightInputs, r: TakeoffResult | LandingResult) {
  const wind = Number(input.windSpeed.replace(",", ".")) === 0
    ? "calm" : `${input.windDirection.trim().padStart(3, "0")} / ${input.windSpeed.trim()} kt`;
  return [
    `**AIR NEW ZEALAND AS | ${title}**`,
    `Aircraft: ${AIRCRAFT[input.aircraft].name}`,
    `Airport: ${r.airport.name} (${r.airport.iata} / ${r.airport.icao})`,
    `Runway: ${r.runway.id}`,
    `Weight: ${r.weight} t`,
    `Wind: ${wind}, surface ${input.surface}, ${input.temperature.trim()} C`,
    "",
  ];
}

const tail = (r: TakeoffResult | LandingResult) =>
  r.cautions.length ? ["", ...r.cautions.map((c) => `CAUTION: ${c.text}`)] : [];

export function takeoffSummary(input: FlightInputs, r: TakeoffResult): string {
  return [
    ...head("TAKE-OFF", input, r),
    `Flaps: **${show(r.flaps)}**`,
    `V1: **${show(r.v1, " kt")}**`,
    `VR: **${show(r.vr, " kt")}**`,
    `V2: **${show(r.v2, " kt")}**`,
    `Runway length: ${metres(r.runwayLength)}`,
    windText(r.wind),
    ...tail(r),
  ].join("\n");
}

export function landingSummary(input: LandingInputs, r: LandingResult): string {
  return [
    ...head("LANDING", input, r),
    `Approach: ${input.approach === "ils" ? "ILS" : "Visual"}`,
    ...(input.aircraft === "ATR72" && input.flapProblem ? ["Flap problem: yes"] : []),
    `Landing speed (VAPP): **${show(r.vapp, " kt")}**`,
    `Flaps: **${show(r.flaps)}**`,
    `Autobrake: **${show(r.autobrake)}**`,
    `Runway length: ${metres(r.runwayAvailable)}`,
    windText(r.wind),
    `Stable by ${metres(r.gate.feet).replace(" m", " ft")}. Not stable = go around.`,
    ...tail(r),
  ].join("\n");
}
