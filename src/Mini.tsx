import { useEffect, useState } from "react";
import { AIRCRAFT, runwayName, type LandingResult, type TakeoffResult } from "./calc";
import { compute } from "./Calculator";
import { receive, send } from "./platform";
import { Cautions, Hero, Problems } from "./results";
import { useShortcuts } from "./shortcuts";
import type { Shared } from "./state";

export function Mini() {
  const [shared, setShared] = useState<Shared | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useShortcuts((c) => {
    send("command", c);
    if (c === "settings") send("command", "mini");
  });
  useEffect(() => {
    const stops = [receive<Shared>("state", setShared), receive<string>("message", setMessage)];
    send("mini-ready");
    // Asks again in case the first request was sent before the listener was ready.
    const again = setTimeout(() => send("mini-ready"), 300);
    return () => { clearTimeout(again); stops.forEach((stop) => stop()); };
  }, []);
  const theme = shared?.settings.theme;
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!shared) return null;
  const { inputs, settings, tab, onTop } = shared;
  const c = compute(tab, inputs, settings);
  const names = settings.runwayNames;
  return (
    <div className="mini">
      <div className="mini-title">
        <strong>{tab === "takeoff" ? "Take-off" : "Landing"}</strong>
        <span>
          {AIRCRAFT[inputs.aircraft].name}
          {c.r.ok && ` / ${c.r.airport.name} ${runwayName(names, c.r.airport.id, c.r.runway.id)} / ${c.r.weight} t`}
        </span>
      </div>
      <div className="mini-body" aria-live="polite">
        {c.r.ok ? (
          <>
            <Cautions items={c.r.cautions} names={names} airport={c.r.airport.id} />
            {c.tab === "takeoff" ? <MiniTakeoff r={c.r as TakeoffResult} /> : <MiniLanding r={c.r as LandingResult} />}
          </>
        ) : <Problems blocked={c.r} />}
      </div>
      {!onTop && <p className="note">This desktop does not let ASTools stay on top, so this is a normal small window.</p>}
      <div className="mini-foot">
        <button type="button" className="primary" onClick={() => send("command", "mini")}>Main window</button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}

function MiniTakeoff({ r }: { r: TakeoffResult }) {
  return (
    <div className="heroes heroes-2x2">
      <Hero label="Flaps" value={r.flaps.value} tested={r.flaps.gameTested} />
      <Hero label="V1" value={r.v1.value} unit="kt" tested={r.v1.gameTested} />
      <Hero label="VR" value={r.vr.value} unit="kt" tested={r.vr.gameTested} />
      <Hero label="V2" value={r.v2.value} unit="kt" tested={r.v2.gameTested} />
    </div>
  );
}

function MiniLanding({ r }: { r: LandingResult }) {
  return (
    <div className="heroes heroes-2x2 mini-landing">
      <Hero label="VAPP" value={r.vapp.value} unit="kt" tested={r.vapp.gameTested} />
      <Hero label="Flaps" value={r.flaps.value} tested={r.flaps.gameTested} />
      <div className="brake"><Hero label="Autobrake" value={r.autobrakeText} tested={r.autobrake?.gameTested} /></div>
      <p className="mini-line">
        {r.distance
          ? r.distance.spare >= 0
            ? `${r.distance.spare.toLocaleString("en-US")} m spare`
            : `Too short by ${(-r.distance.spare).toLocaleString("en-US")} m`
          : r.noDistanceReason}
        <br />Stable by {r.gate.feet.toLocaleString("en-US")} ft. Not stable = go around
      </p>
    </div>
  );
}
