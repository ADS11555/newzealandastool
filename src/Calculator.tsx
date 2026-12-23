import {
  AIRCRAFT, AIRPORTS, calculateLanding, calculateTakeoff, findAirport, parseNumber, runwayName,
  type AircraftId, type AirportId, type Blocked, type LandingResult, type RunwayNames, type TakeoffResult,
} from "./calc";
import { cleanFlightNumber, landingSummary, takeoffSummary } from "./calc/discord";
import { Segmented, Select, TextField } from "./controls";
import { Card, Cautions, LandingView, Problems, TakeoffView } from "./results";
import { changeAircraft, changeAirport, forTab, type CalcTab, type Inputs, type Settings, type TabInputs } from "./state";

export type Computed =
  | { tab: "takeoff"; r: TakeoffResult | Blocked }
  | { tab: "landing"; r: LandingResult | Blocked };

export function compute(tab: CalcTab, inputs: Inputs, settings: Settings): Computed {
  const input = forTab(inputs, tab);
  return tab === "takeoff"
    ? { tab, r: calculateTakeoff(input, settings) }
    : { tab, r: calculateLanding(input, settings) };
}

/** null when there is no result to copy. */
export function summary(c: Computed, inputs: Inputs, names: RunwayNames): string | null {
  const input = forTab(inputs, c.tab);
  if (!c.r.ok) return null;
  return c.tab === "takeoff"
    ? takeoffSummary(input, c.r as TakeoffResult, inputs.flight, names)
    : landingSummary(input, c.r as LandingResult, inputs.flight, names);
}

export function Calculator({ tab, inputs, setInputs, settings }: {
  tab: CalcTab; inputs: Inputs; setInputs: (change: (i: Inputs) => Inputs) => void; settings: Settings;
}) {
  const t = inputs[tab];
  const airport = findAirport(t.airport);
  const ac = AIRCRAFT[inputs.aircraft];
  const names = settings.runwayNames;
  const set = (p: Partial<Inputs>) => setInputs((i) => ({ ...i, ...p }));
  const setTab = (p: Partial<TabInputs>) => setInputs((i) => ({ ...i, [tab]: { ...i[tab], ...p } }));
  const c = compute(tab, inputs, settings);

  const bad = (text: string, min: number, max: number) => {
    const n = parseNumber(text);
    return n === null || Number.isNaN(n) || n < min || n > max;
  };
  const speedIsZero = parseNumber(inputs.windSpeed) === 0;

  return (
    <div className="calculator">
      <form className="inputs" onSubmit={(e) => e.preventDefault()} aria-label={tab === "takeoff" ? "Take-off inputs" : "Landing inputs"}>
        <Card title="Flight">
          <div className="fields">
            <div className="wide">
              <Segmented<AircraftId>
                label="Aircraft" value={inputs.aircraft}
                options={[{ value: "A320", label: "A320" }, { value: "ATR72", label: "ATR 72" }]}
                onChange={(a) => setInputs((i) => changeAircraft(i, a))}
              />
            </div>
            <div className="wide">
              <Select
                label="Airport" value={t.airport ?? ""}
                onChange={(v) => setInputs((i) => ({ ...i, [tab]: changeAirport(i[tab], (v || null) as AirportId | null) }))}
              >
                <option value="">Choose an airport</option>
                {AIRPORTS.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.iata} / {a.icao})</option>)}
              </Select>
            </div>
            <div className="wide">
              <Segmented
                label="Runway" value={t.runway} disabled={airport ? undefined : "Choose an airport first"}
                options={airport?.runways.map((r) => ({ value: r.id, label: runwayName(names, airport.id, r.id) })) ?? []}
                onChange={(runway) => setTab({ runway })}
              />
            </div>
            <TextField label="Weight" unit="t" value={t.weight} onChange={(weight) => setTab({ weight })} invalid={bad(t.weight, ac.minWeight, ac.maxWeight)} />
            <TextField label="Temperature" unit="C" value={t.temperature} onChange={(temperature) => setTab({ temperature })} invalid={airport !== null && bad(t.temperature, -50, 60)} />
            <p className="note wide">0 passengers and 0 cargo: use empty weight plus fuel.</p>
            <TextField
              label="Wind from" unit="deg" placeholder={speedIsZero ? "Calm" : ""} value={inputs.windDirection}
              onChange={(windDirection) => set({ windDirection })}
              invalid={speedIsZero && inputs.windDirection.trim() === "" ? false : bad(inputs.windDirection, 0, 360)}
            />
            <TextField label="Wind speed" unit="kt" value={inputs.windSpeed} onChange={(windSpeed) => set({ windSpeed })} invalid={bad(inputs.windSpeed, 0, 99)} />
            <Segmented
              label="Surface" value={inputs.surface} onChange={(surface) => set({ surface })}
              options={[{ value: "dry", label: "Dry" }, { value: "wet", label: "Wet" }]}
            />
            {tab === "landing" && (
              <Segmented
                label="Approach" value={inputs.approach} onChange={(approach) => set({ approach })}
                options={[{ value: "ils", label: "ILS" }, { value: "visual", label: "Visual" }]}
              />
            )}
            <TextField
              label="Flight number" placeholder="Optional" numeric={false} maxLength={10} value={inputs.flight}
              onChange={(v) => set({ flight: cleanFlightNumber(v) })}
            />
            {tab === "landing" && inputs.aircraft === "ATR72" && (
              <Segmented
                label="Flap problem" value={inputs.flapProblem ? "yes" : "no"} onChange={(v) => set({ flapProblem: v === "yes" })}
                options={[{ value: "no", label: "No" }, { value: "yes", label: "Yes" }]}
              />
            )}
          </div>
        </Card>
      </form>
      <div className="results" aria-live="polite">
        {c.r.ok ? (
          <>
            <Cautions items={c.r.cautions} names={names} airport={c.r.airport.id} onSwitch={(runway) => setTab({ runway })} />
            {c.tab === "takeoff" ? <TakeoffView r={c.r as TakeoffResult} /> : <LandingView r={c.r as LandingResult} names={names} />}
          </>
        ) : (
          <Card title={tab === "takeoff" ? "Take-off" : "Landing"} className="grow"><Problems blocked={c.r} /></Card>
        )}
      </div>
    </div>
  );
}
