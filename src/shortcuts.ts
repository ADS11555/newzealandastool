import { useEffect, useRef } from "react";
import { isMac } from "./platform";
import type { Tab } from "./state";

export type Command = Tab | "mini" | "copy" | "reset";

const PLAIN: Record<string, Command> = { Digit1: "takeoff", Digit2: "landing", Digit3: "settings", Numpad1: "takeoff", Numpad2: "landing", Numpad3: "settings" };
const SHIFTED: Record<string, Command> = { m: "mini", c: "copy", r: "reset" };

/** Page shortcuts, so they work only while an ASTools window is active. */
export function useShortcuts(run: (c: Command) => void) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      // Reloading the page would throw away the pilot's inputs.
      if (e.key === "F5" || (mod && e.key.toLowerCase() === "r")) e.preventDefault();
      if (!mod || e.altKey) return;
      const command = e.shiftKey ? SHIFTED[e.key.toLowerCase()] : PLAIN[e.code];
      if (!command) return;
      e.preventDefault();
      if (!e.repeat) latest.current(command);
    };
    const onMenu = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("contextmenu", onMenu);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("contextmenu", onMenu);
    };
  }, []);
}
