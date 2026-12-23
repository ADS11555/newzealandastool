/** Everything that talks to the desktop shell. In a plain browser (design work only) it falls back quietly. */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export const desktop = isTauri();
export const isMac = /Mac/.test(navigator.userAgent);
export const isMini = desktop
  ? getCurrentWindow().label === "mini"
  : new URLSearchParams(location.search).get("view") === "mini";

const KEY = "astools-settings";
const channel = desktop ? null : new BroadcastChannel("astools");

export const pageReady = () => { if (desktop) void invoke("page_ready"); };
export const loadSettingsText = async (): Promise<string | null> =>
  desktop ? invoke<string | null>("load_settings") : localStorage.getItem(KEY);
export const saveSettingsText = async (contents: string): Promise<void> => {
  if (desktop) await invoke("save_settings", { contents });
  else localStorage.setItem(KEY, contents);
};
export const setDark = (dark: boolean) => { if (desktop) void invoke("set_dark", { dark }); };
export const copyText = async (contents: string): Promise<void> => {
  if (desktop) await invoke("copy_text", { contents });
  else await navigator.clipboard.writeText(contents);
};
export const setMini = async (open: boolean, percent: number): Promise<boolean> =>
  desktop ? invoke<boolean>("set_mini", { open, percent }) : true;
export const setOpacity = (percent: number) => { if (desktop) void invoke("set_opacity", { percent }); };
export const exportFileDialog = async (contents: string): Promise<boolean> =>
  desktop ? invoke<boolean>("export_file", { contents }) : false;
export const importFileDialog = async (): Promise<string | null> =>
  desktop ? invoke<string | null>("import_file") : null;

export const send = (name: string, payload: unknown = null): void => {
  if (desktop) void emit(name, payload);
  else channel!.postMessage({ name, payload });
};
export function receive<T>(name: string, handler: (payload: T) => void): () => void {
  if (desktop) {
    const stop = listen<T>(name, (e) => handler(e.payload));
    return () => void stop.then((f) => f());
  }
  const on = (e: MessageEvent) => { if (e.data.name === name) handler(e.data.payload as T); };
  channel!.addEventListener("message", on);
  return () => channel!.removeEventListener("message", on);
}
