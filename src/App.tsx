import { useCallback, useEffect, useRef, useState } from "react";
import logoBlack from "./assets/logo_black.png";
import logoWhite from "./assets/logo_white.png";
import { Calculator, compute, summary } from "./Calculator";
import { copyText, pageReady, receive, saveSettingsText, send, setDark, setMini, setOpacity } from "./platform";
import { SettingsTab } from "./SettingsTab";
import { useShortcuts, type Command } from "./shortcuts";
import { defaultInputs, type CalcTab, type Inputs, type Settings, type Shared, type Tab } from "./state";

const TABS: { id: Tab; label: string }[] = [
  { id: "takeoff", label: "Take-off" }, { id: "landing", label: "Landing" }, { id: "settings", label: "Settings" },
];

export function App({ initial, lost }: { initial: Settings; lost: boolean }) {
  const [settings, setSettings] = useState(initial);
  const [inputs, setInputs] = useState<Inputs>(defaultInputs);
  const [lastCalc, setLastCalc] = useState<CalcTab>(initial.tab === "landing" ? "landing" : "takeoff");
  const [mini, setMiniOpen] = useState(false);
  const [onTop, setOnTop] = useState(true);
  const [message, setMessage] = useState<string | null>(
    lost ? "Saved game-tested numbers were damaged and were not loaded. Import them again." : null,
  );
  const tab = settings.tab;
  const calcTab = tab === "settings" ? lastCalc : tab;

  const say = useCallback((text: string) => setMessage(text), []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(pageReady, []);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    setDark(settings.theme === "dark");
  }, [settings.theme]);
  useEffect(() => setOpacity(settings.opacity), [settings.opacity]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const timer = setTimeout(() => {
      saveSettingsText(JSON.stringify(settings, null, 2)).catch((e) => say(`Settings could not be saved: ${String(e)}`));
    }, 150);
    return () => clearTimeout(timer);
  }, [settings, say]);

  const goTo = (next: Tab) => {
    if (next !== "settings") setLastCalc(next);
    setSettings((s) => ({ ...s, tab: next }));
  };
  const toggleMini = async (open: boolean) => {
    try {
      const top = await setMini(open, settings.opacity);
      if (open) setOnTop(top);
      setMiniOpen(open);
    } catch (e) {
      say(`The mini window could not open: ${String(e)}`);
    }
  };
  const copy = async () => {
    const text = summary(compute(calcTab, inputs, settings), inputs, settings.runwayNames);
    if (text === null) return say("Nothing copied: there is no result yet.");
    try {
      await copyText(text);
      say("Copied for Discord.");
    } catch (e) {
      say(`Copy failed: ${String(e)}`);
    }
  };
  const reset = () => { setInputs(defaultInputs()); say("Inputs reset."); };

  const run = (command: Command) => {
    if (command === "mini") void toggleMini(!mini);
    else if (command === "copy") void copy();
    else if (command === "reset") { if (tab !== "settings") reset(); }
    else goTo(command);
  };
  useShortcuts(run);

  // The mini window holds no state of its own: it shows this and sends back commands.
  const shared: Shared = { inputs, settings, tab: calcTab, onTop };
  const latest = useRef({ shared, run, message });
  latest.current = { shared, run, message };
  useEffect(() => send("state", latest.current.shared), [inputs, settings, calcTab, onTop]);
  useEffect(() => { if (message) send("message", message); }, [message]);
  useEffect(() => {
    const stops = [
      receive("mini-ready", () => send("state", latest.current.shared)),
      receive<Command>("command", (c) => latest.current.run(c)),
      receive("mini-closed", () => setMiniOpen(false)),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  return (
    <div className="app">
      <header>
        <img className="logo logo-white" src={logoWhite} alt="New Zealand AS logo" />
        <img className="logo logo-black" src={logoBlack} alt="New Zealand AS logo" />
        <h1><span className="wordmark">New Zealand</span> <em>AS*</em> <span className="product">ASTools</span></h1>
        <svg className="stripes" viewBox="0 0 220 60" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
          <polygon className="stripe-thick" points="96,60 156,0 184,0 124,60" />
          <polygon className="stripe-thin" points="138,60 198,0 206,0 146,60" />
        </svg>
      </header>
      <div className="toolbar">
        <nav aria-label="Screens">
          {TABS.map((t) => (
            <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? "page" : undefined} onClick={() => goTo(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="status" role="status">{message}</div>
        {tab !== "settings" && (
          <div className="actions">
            <button type="button" className="primary" onClick={() => void copy()}>Copy for Discord</button>
            <button type="button" onClick={() => void toggleMini(true)}>Mini window</button>
            <button type="button" onClick={reset}>Reset</button>
          </div>
        )}
      </div>
      <main>
        {tab === "settings"
          ? <SettingsTab settings={settings} change={setSettings} />
          : <Calculator key={tab} tab={tab} inputs={inputs} setInputs={setInputs} settings={settings} />}
      </main>
      <footer>* Not Affiliated with Air New Zealand | Virtual Airline in Airport Simulator on Roblox</footer>
    </div>
  );
}
