import { useId, useState } from "react";
import {
  AIRCRAFT, AIRPORTS, OVERRIDE_LABELS, SPEED_KEYS, SPEED_MAX, SPEED_MIN, exportFile, hasOverrides, importFile,
  overrideOptions, runwayKey, runwayName, runwayNameError, speedOrderError, validSpeed,
  type AircraftId, type Airport, type OverrideKey,
} from "./calc";
import { Segmented } from "./controls";
import { exportFileDialog, importFileDialog, isMac } from "./platform";
import { Card } from "./results";
import type { Settings, Theme } from "./state";
import { version } from "../package.json";

type Change = (change: (s: Settings) => Settings) => void;

const CMD = isMac ? "Cmd" : "Ctrl";
export const SHORTCUTS: [string, string][] = [
  [`${CMD} + 1`, "Take-off"],
  [`${CMD} + 2`, "Landing"],
  [`${CMD} + 3`, "Settings"],
  [`${CMD} + Shift + M`, "Mini window on or off"],
  [`${CMD} + Shift + C`, "Copy for Discord"],
  [`${CMD} + Shift + R`, "Reset"],
];

/** Keeps what was typed until it is valid, and says what is wrong in the meantime. */
function SpeedCell({ aircraft, name, value, onChange }: {
  aircraft: AircraftId; name: (typeof SPEED_KEYS)[number]; value?: number; onChange: (v: number | undefined) => string | null;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const commit = (text: string) => {
    if (text.trim() === "") {
      const refused = onChange(undefined);
      setError(refused);
      return;
    }
    const n = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
    setError(validSpeed(n) ? onChange(n) : `Use a whole number from ${SPEED_MIN} to ${SPEED_MAX}.`);
  };
  return (
    <td>
      <div className={`box${error ? " invalid" : ""}`}>
        <input
          type="text" inputMode="numeric" maxLength={3} placeholder="Auto" value={draft ?? value ?? ""}
          aria-label={`${AIRCRAFT[aircraft].name} ${OVERRIDE_LABELS[name]}`} aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => { setDraft(e.target.value); setError(null); }}
          onBlur={() => { if (draft !== null) { commit(draft); } }}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => { if (e.key === "Enter" && draft !== null) commit(draft); }}
        />
        <span className="box-unit">kt</span>
      </div>
      {error && <div id={errorId} role="alert" className="cell-error">Not saved. {error}</div>}
    </td>
  );
}

function GameTested({ settings, change }: { settings: Settings; change: Change }) {
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // A new number restarts the boxes after an import or a reset, so no old draft stays behind.
  const [generation, setGeneration] = useState(0);
  const o = settings.overrides;
  const ids = Object.keys(AIRCRAFT) as AircraftId[];

  const put = (id: AircraftId, key: OverrideKey, value: string | number | undefined): string | null => {
    const next = { ...o[id], [key]: value };
    if (value === undefined) delete next[key];
    const wrong = speedOrderError(next, AIRCRAFT[id].name);
    if (wrong) return `${wrong}.`;
    change((s) => ({ ...s, overrides: { ...s.overrides, [id]: next } }));
    setMessage(null);
    return null;
  };

  const doExport = async () => {
    try {
      if (await exportFileDialog(exportFile(o))) setMessage({ text: "Exported. Share the file with the team." });
    } catch (e) {
      setMessage({ text: `The file could not be saved: ${String(e)}`, bad: true });
    }
  };
  const doImport = async () => {
    try {
      const text = await importFileDialog();
      if (text === null) return;
      const parsed = importFile(text);
      if (!parsed.ok) return setMessage({ text: parsed.error, bad: true });
      change((s) => ({ ...s, overrides: parsed.overrides }));
      setGeneration((g) => g + 1);
      setMessage({ text: "Imported. The file replaced all game-tested numbers." });
    } catch (e) {
      setMessage({ text: `The file could not be opened: ${String(e)}`, bad: true });
    }
  };

  return (
    <Card title="Game-tested numbers" className="span-2">
      <p className="note">
        For instructors. A number here replaces the calculated one at every weight and in any wind, and shows the label
        GAME-TESTED. Leave a box empty to use the calculated number.
      </p>
      <table key={generation} className="overrides">
        <thead>
          <tr><th scope="col">Result</th>{ids.map((id) => <th key={id} scope="col">{AIRCRAFT[id].name}</th>)}</tr>
        </thead>
        <tbody>
          {SPEED_KEYS.map((k) => (
            <tr key={k}>
              <th scope="row">{OVERRIDE_LABELS[k]}</th>
              {ids.map((id) => <SpeedCell key={id} aircraft={id} name={k} value={o[id][k]} onChange={(v) => put(id, k, v)} />)}
            </tr>
          ))}
          {(["takeoffFlaps", "landingFlaps", "autobrake"] as const).map((k) => (
            <tr key={k}>
              <th scope="row">{OVERRIDE_LABELS[k]}</th>
              {ids.map((id) => (
                <td key={id}>
                  <select
                    aria-label={`${AIRCRAFT[id].name} ${OVERRIDE_LABELS[k]}`} value={o[id][k] ?? ""}
                    onChange={(e) => put(id, k, e.target.value || undefined)}
                  >
                    <option value="">Auto</option>
                    {overrideOptions(id, k).map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <button type="button" onClick={() => void doExport()}>Export file</button>
        <button type="button" onClick={() => void doImport()}>Import file</button>
        {confirmReset ? (
          <>
            <button
              type="button" className="primary"
              onClick={() => {
                change((s) => ({ ...s, overrides: { A320: {}, ATR72: {} } }));
                setGeneration((g) => g + 1);
                setConfirmReset(false);
                setMessage({ text: "All game-tested numbers were removed." });
              }}
            >Yes, remove all</button>
            <button type="button" onClick={() => setConfirmReset(false)}>Keep them</button>
          </>
        ) : (
          <button type="button" disabled={!hasOverrides(o)} onClick={() => setConfirmReset(true)}>Reset game-tested numbers</button>
        )}
      </div>
      <div role="status">{message && <p className={message.bad ? "caution" : "note"}>{message.text}</p>}</div>
    </Card>
  );
}

function RunwayNameField({ airport, id, settings, change }: { airport: Airport; id: string; settings: Settings; change: Change }) {
  const saved = runwayName(settings.runwayNames, airport.id, id);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const commit = () => {
    if (draft === null) return;
    const name = draft.trim() === "" ? id : draft.trim();
    const other = airport.runways.find((r) => r.id !== id)!;
    const wrong = runwayNameError(name, runwayName(settings.runwayNames, airport.id, other.id));
    setError(wrong);
    if (wrong) return;
    change((s) => {
      const runwayNames = { ...s.runwayNames, [runwayKey(airport.id, id)]: name };
      if (name === id) delete runwayNames[runwayKey(airport.id, id)];
      return { ...s, runwayNames };
    });
    setDraft(null);
  };
  return (
    <div className="field">
      <label className="label" htmlFor={inputId}>Real runway {id}</label>
      <div className={`box${error ? " invalid" : ""}`}>
        <input
          id={inputId} type="text" maxLength={4} value={draft ?? saved} spellCheck={false} aria-invalid={error ? true : undefined}
          onChange={(e) => { setDraft(e.target.value.toUpperCase()); setError(null); }}
          onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} onFocus={(e) => e.target.select()}
        />
      </div>
      {error && <div role="alert" className="cell-error">Not saved. {error}</div>}
    </div>
  );
}

export function SettingsTab({ settings, change }: { settings: Settings; change: Change }) {
  const opacityId = useId();
  return (
    <div className="settings">
      <Card title="Display">
        <Segmented<Theme>
          label="Colour mode" value={settings.theme} onChange={(theme) => change((s) => ({ ...s, theme }))}
          options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]}
        />
        <div className="field">
          <label className="label" htmlFor={opacityId}>Mini window opacity: {settings.opacity}%</label>
          <input
            id={opacityId} type="range" min={60} max={100} step={5} value={settings.opacity}
            onChange={(e) => change((s) => ({ ...s, opacity: Number(e.target.value) }))}
          />
        </div>
      </Card>
      <Card title="Shortcuts">
        <dl className="shortcuts">
          {SHORTCUTS.map(([keys, what]) => <div key={keys}><dt>{keys}</dt><dd>{what}</dd></div>)}
        </dl>
        <p className="note">They work only while ASTools is the active window.</p>
      </Card>
      <GameTested settings={settings} change={change} />
      <Card title="Runway names">
        <p className="note">Change a name if the game uses a different one. Lengths and headings stay the same.</p>
        {AIRPORTS.map((a) => (
          <div key={a.id} className="runway-names">
            <div className="airport-name">{a.name}</div>
            {a.runways.map((r) => <RunwayNameField key={r.id} airport={a} id={r.id} settings={settings} change={change} />)}
          </div>
        ))}
      </Card>
      <Card title="About the numbers">
        <p className="note">
          Real-aircraft figures for a game, not for real flying. A320 figures come from the FlyByWire A320neo simulator
          calculator, ATR 72 figures from a pilot's table on the AVSIM forum. Test them in the game with an instructor.
        </p>
        <p className="note">ASTools version {version}</p>
      </Card>
    </div>
  );
}
