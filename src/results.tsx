import type { ReactNode } from "react";
import type { Blocked, Caution, LandingResult, TakeoffResult, Value, Wind } from "./calc";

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

export const heroOf = (label: string, v: Value<string | number>, unit?: string) => (
  <Hero label={label} value={v.value} unit={unit} tested={v.gameTested} />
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

export function Cautions({ items, onSwitch }: {
  items: Caution[]; onSwitch?: (runway: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className={`cautions${items.length > 2 ? " many" : ""}`}>
      {items.map((c) => (
        <div key={c.text} className={`caution${c.severe ? " severe" : ""}`}>
          <span>{c.text}</span>
          {c.switchTo && onSwitch && (
            <button type="button" className="caution-button" onClick={() => onSwitch(c.switchTo!)}>
              Switch to {c.switchTo}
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
      </Card>
    </>
  );
}

export function LandingView({ r }: { r: LandingResult }) {
  return (
    <>
      <Card title="Landing" className="grow">
        <div className="heroes heroes-landing">
          {heroOf("Landing speed (VAPP)", r.vapp, "kt")}
          {heroOf("Flaps", r.flaps)}
          <div className="brake">{heroOf("Autobrake", r.autobrake)}</div>
        </div>
        {r.notes.map((n) => <p key={n} className="note">{n}</p>)}
      </Card>
      <Card title="Runway">
        <div className="heroes heroes-2">
          <Hero label="Runway length" value={r.runwayAvailable.toLocaleString("en-US")} unit="m" small />
          {windHero(r.wind)}
        </div>
        <div className="gate">
          <strong>Stable by {r.gate.feet.toLocaleString("en-US")} ft</strong>
          <span>({r.gate.approach === "ils" ? "ILS" : "visual"})</span>
          <strong>Not stable = go around</strong>
        </div>
      </Card>
    </>
  );
}
