import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

(window as unknown as { __WMD_BUILD__?: string }).__WMD_BUILD__ = "2026-11-18-inv-series";
createRoot(document.getElementById("root")!).render(<App />);
