/** All source data. Change numbers here and nowhere else. */

export type AircraftId = "A320" | "ATR72";
export type AirportId = "SPC" | "ILO" | "PLQ";
export type Surface = "dry" | "wet";
export type Approach = "ils" | "visual";
export type Brake = "LOW" | "MEDIUM" | "MAX";

export interface Runway {
  id: string;
  heading: number;
  takeoffLength: number;
  landingLength: number;
  ils: boolean;
}

export interface Airport {
  id: AirportId;
  name: string;
  iata: string;
  icao: string;
  elevation: number;
  defaultTemp: number;
  runways: [Runway, Runway];
}

export const AIRPORTS: Airport[] = [
  {
    id: "SPC", name: "La Palma", iata: "SPC", icao: "GCLA", elevation: 107, defaultTemp: 27,
    runways: [
      { id: "18", heading: 183, takeoffLength: 2110, landingLength: 2058, ils: false },
      { id: "36", heading: 3, takeoffLength: 2200, landingLength: 2058, ils: false },
    ],
  },
  {
    id: "ILO", name: "Iloilo", iata: "ILO", icao: "RPVI", elevation: 153, defaultTemp: 32,
    runways: [
      { id: "02", heading: 24, takeoffLength: 2500, landingLength: 2500, ils: false },
      { id: "20", heading: 204, takeoffLength: 2500, landingLength: 2500, ils: true },
    ],
  },
  {
    id: "PLQ", name: "Palanga", iata: "PLQ", icao: "EYPA", elevation: 33, defaultTemp: 20,
    runways: [
      { id: "01", heading: 7, takeoffLength: 2280, landingLength: 2130, ils: false },
      { id: "19", heading: 187, takeoffLength: 2280, landingLength: 2130, ils: true },
    ],
  },
];

/** Rows of [weight in t, value]. Below the first row the first value applies. */
export type Table = [number, number][];

export interface Aircraft {
  id: AircraftId;
  name: string;
  minWeight: number;
  maxWeight: number;
  defaultWeight: number;
  takeoffFlaps: string;
  landingFlaps: string;
  v1: Table;
  vr: Table;
  v2: Table;
  /** Flap settings an instructor may choose as a game-tested replacement. */
  takeoffFlapOptions: string[];
  landingFlapOptions: string[];
  autobrakeOptions: string[];
}

export const BRAKE_BY_HAND = "BRAKE BY HAND";

const ATR_V1_VR: Table = [[17, 104], [18, 104], [19, 104], [20, 105], [21, 106], [22, 111]];

export const AIRCRAFT: Record<AircraftId, Aircraft> = {
  A320: {
    id: "A320", name: "A320", minWeight: 42.5, maxWeight: 60, defaultWeight: 50,
    takeoffFlaps: "1", landingFlaps: "FULL",
    v1: [[50, 122], [55, 124], [60, 125]],
    vr: [[50, 122], [55, 124], [60, 125]],
    v2: [[50, 126], [55, 127], [60, 132]],
    takeoffFlapOptions: ["1", "2", "3"],
    landingFlapOptions: ["3", "FULL"],
    autobrakeOptions: ["LOW", "MEDIUM", "MAX"],
  },
  ATR72: {
    id: "ATR72", name: "ATR 72", minWeight: 13, maxWeight: 22, defaultWeight: 17,
    takeoffFlaps: "15", landingFlaps: "30",
    v1: ATR_V1_VR,
    vr: ATR_V1_VR,
    v2: [[17, 110], [18, 110], [19, 110], [20, 110], [21, 111], [22, 114]],
    takeoffFlapOptions: ["0", "15", "30"],
    landingFlapOptions: ["0", "15", "30"],
    autobrakeOptions: ["LOW", "MEDIUM", "MAX", BRAKE_BY_HAND],
  },
};

export const A320_LOWEST_SPEED: Table = [[50, 116], [55, 120], [60, 125]];

export const ATR_VAPP_FLAPS_30: Table = [[17, 96], [18, 99], [19, 102], [20, 105], [21, 108], [22, 111]];
export const ATR_VAPP_FLAPS_15: Table = [[17, 107], [18, 111], [19, 114], [20, 117], [21, 120], [22, 124]];
export const ATR_FLAP_PROBLEM_FLAPS = "15";

export interface DistanceRow { base: number; speed: number; alt: number; tail: number; temp: number }

export const A320_DISTANCE: Record<Surface, Record<Brake, DistanceRow>> = {
  dry: {
    LOW: { base: 1860, speed: 130, alt: 70, tail: 200, temp: 70 },
    MEDIUM: { base: 1330, speed: 90, alt: 50, tail: 140, temp: 40 },
    MAX: { base: 1060, speed: 70, alt: 40, tail: 130, temp: 30 },
  },
  wet: {
    LOW: { base: 1860, speed: 130, alt: 70, tail: 200, temp: 70 },
    MEDIUM: { base: 1380, speed: 110, alt: 70, tail: 200, temp: 60 },
    MAX: { base: 1320, speed: 110, alt: 70, tail: 200, temp: 60 },
  },
};

export const BRAKES: Brake[] = ["LOW", "MEDIUM", "MAX"];
