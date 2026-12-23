import { Fragment, type ReactNode } from "react";
import { metres } from "./calc/discord";
import type { Blocked, Caution, LandingResult, RunwayNames, TakeoffResult, Value, Wind } from "./calc";
import { runwayName } from "./calc";

export function Hero({ label, value, unit, tested, small }: {
  label: string; value: string | number; unit?: string; tested?: boolean; small?: boolean;
}) {
  const text = String(value);
  const kind = small || /^\d/.test(text) ? "" : text.includes(" ") ? " phrase" : " word";
  return (
    <div className={`hero${small ? " hero-small" : ""}`}>
      <div className="label">{label}</div>
      <div className={`hero-value${kind}`}>
        {/* The key restarts the short fade when the result changes. */}
        <span key={text} className="fade">{value}</span>
        {unit && <span className="unit">{unit}</span>}
      </div>
      {tested && <div className="tested">GAME-TESTED</div>}
    </div>
  );
}

const heroOf = (label: string, v: Value<string | number>, unit?: string, small?: boolean) => (
  <Hero label={label} value={v.value} unit={unit} tested={v.gameTested} small={small} />
);

export function Card({ title, children, className = "", aside }: {
  title: string; children: ReactNode; className?: string; aside?: ReactNode;
}) {
  return (
    <section className={`card ${className}`} aria-label={title}>
      <h2><span>{title}</span>{aside}</h2>
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Cautions({ items, names, airport, onSwitch }: {
  items: Caution[]; names: RunwayNames; airport: string; onSwitch?: (runway: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className={`cautions${items.length > 2 ? " many" : ""}`}>
      {items.map((c) => (
        <div key={c.text} className={`caution${c.severe ? " severe" : ""}`}>
          <span>{c.text}</span>
          {c.switchTo && onSwitch && (
            <button type="button" className="caution-button" onClick={() => onSwitch(c.switchTo!)}>
              Switch to {names[`${airport}-${c.switchTo}`] ?? c.switchTo}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function Problems({ blocked }: { blocked: Blocked }) {
  return (
    <div className="problems">
      <div className="problems-title">No result</div>
      <ul>{blocked.problems.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}

const windHero = (w: Wind) =>
  w.kind === "NONE"
    ? <Hero label="Head / tailwind" value="NONE" small />
    : <Hero label={w.kind === "HEADWIND" ? "Headwind" : "Tailwind"} value={w.knots} unit="kt" small />;

export function TakeoffView({ r }: { r: TakeoffResult }) {
  return (
    <>
      <Card title="Take-off speeds" className="grow">
        <div className="heroes heroes-2x2">
          {heroOf("Flaps", r.flaps)}
          {heroOf("V1", r.v1, "kt")}
          {heroOf("VR", r.vr, "kt")}
          {heroOf("V2", r.v2, "kt")}
        </div>
      </Card>
      <Card title="Runway">
        <div className="heroes heroes-2">
          <Hero label="Runway length" value={r.runwayLength.toLocaleString("en-US")} unit="m" small />
          {windHero(r.wind)}
        </div>
        <p className="note">There is no take-off distance data. Temperature and surface do not change these numbers.</p>
      </Card>
    </>
  );
}

function RunwayDrawing({ r, name }: { r: LandingResult; name: string }) {
  const d = r.distance!;
  const scale = Math.max(r.runwayAvailable, ...d.stops.map((s) => s.distance)) * 1.004;
  const pct = (m: number) => `${(100 * m) / scale}%`;
  const stops = [...d.stops].sort((a, b) => a.distance - b.distance);
  const description = stops
    .map((s) => `${s.brake} ${s.fits ? "stops at" : "runs past the end, needing"} ${metres(s.distance)}`).join(", ");
  return (
    <div className="runway" role="img" aria-label={`Runway ${name}, ${metres(r.runwayAvailable)}. ${description}.`}>
      <div className="strip" style={{ width: pct(r.runwayAvailable) }}>
        <span className="threshold" /><span className="strip-name">{name}</span><span className="centreline" />
      </div>
      {stops.map((s, lane) => {
        const chosen = !r.doNotLand && s.brake === d.chosen;
        return (
          <Fragment key={s.brake}>
            {!s.fits && (
              <div className="overrun" style={{ left: pct(r.runwayAvailable), width: pct(s.distance - r.runwayAvailable) }} />
            )}
            <div className={`stop lane-${lane}${chosen ? " chosen" : ""}${s.fits ? "" : " past"}`} style={{ left: pct(s.distance) }}>
              <span className="stop-label">{s.brake} {metres(s.distance)}{s.fits ? "" : ", past the end"}</span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

export function LandingView({ r, names }: { r: LandingResult; names: RunwayNames }) {
  const d = r.distance;
  const name = runwayName(names, r.airport.id, r.runway.id);
  return (
    <>
      <Card title="Landing" className="grow">
        <div className="heroes heroes-landing">
          {heroOf("Landing speed (VAPP)", r.vapp, "kt")}
          {heroOf("Flaps", r.flaps)}
          <div className="brake">
            <Hero label="Autobrake" value={r.autobrakeText} tested={r.autobrake?.gameTested} />
          </div>
        </div>
        {r.notes.map((n) => <p key={n} className="note">{n}</p>)}
      </Card>
      <Card title="Stopping distance">
        <div className="heroes heroes-4">
          <Hero label={r.doNotLand ? "Needed (MAX)" : "Distance needed"} value={d ? d.needed.toLocaleString("en-US") : "NO DATA"} unit={d ? "m" : undefined} small />
          <Hero label="Runway available" value={r.runwayAvailable.toLocaleString("en-US")} unit="m" small />
          <Hero
            label={d && d.spare < 0 ? "Too short by" : "Distance spare"}
            value={d ? Math.abs(d.spare).toLocaleString("en-US") : "NO DATA"} unit={d ? "m" : undefined} small
          />
          {windHero(r.wind)}
        </div>
        {d ? <RunwayDrawing r={r} name={name} /> : <p className="no-data">{r.noDistanceReason}</p>}
        <div className="gate">
          <strong>Stable by {r.gate.feet.toLocaleString("en-US")} ft</strong>
          <span>({r.gate.approach === "ils" ? "ILS" : "visual"})</span>
          <strong>Not stable = go around</strong>
        </div>
      </Card>
    </>
  );
}
