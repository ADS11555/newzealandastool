import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/poppins/latin-700-italic.css";
import "./styles.css";
import { App } from "./App";
import { Mini } from "./Mini";
import { isMini, loadSettingsText } from "./platform";
import { readSettings } from "./state";

const root = createRoot(document.getElementById("root")!);
if (isMini) {
  root.render(<StrictMode><Mini /></StrictMode>);
} else {
  const { settings, lost } = readSettings(await loadSettingsText().catch(() => null));
  document.documentElement.dataset.theme = settings.theme;
  root.render(<StrictMode><App initial={settings} lost={lost} /></StrictMode>);
}
