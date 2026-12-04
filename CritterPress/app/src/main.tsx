import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Capacitor } from "@capacitor/core";
import { ModelHome } from "@/components/model-home";
import { loadColorPal } from "@/lib/palette";
import "./styles.css";

void loadColorPal().catch(() => {});

if (Capacitor.isNativePlatform()) {
  void StatusBar.hide().catch(() => {});
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ModelHome />
  </StrictMode>,
);
