import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./styles.css";
import App from "./App";
import { applyWaxTheme, installSystemThemeBridge } from "./lib/theme";

installSystemThemeBridge();

// Apply the saved palette before React boots: either the phone's Material You
// colors or one of Wax's preset themes. On the web the system mode falls back
// to the Wax mint until a palette bridge is available.
applyWaxTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
