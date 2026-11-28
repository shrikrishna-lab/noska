import React from "react";
import { createRoot } from "react-dom/client";
import "./widget-tokens.css";
import WidgetShell from "./WidgetShell";

// Apply saved theme immediately so widget windows never flash the wrong theme
try {
  const saved = localStorage.getItem("theme");
  const isDark = saved === "dark" || (saved === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle("light", !isDark);
} catch {
  // ignore
}

createRoot(document.getElementById("widget-root")!).render(
  <React.StrictMode>
    <WidgetShell />
  </React.StrictMode>,
);
