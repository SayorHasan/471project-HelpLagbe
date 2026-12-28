import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import RealtimeProvider from "./context/RealtimeProvider";

import "./styles/theme.css";
import "./index.css";
import "./styles/features.css";

import { loadCatalogue } from "./services/catalogue";
loadCatalogue();
window.addEventListener("focus", loadCatalogue);
setInterval(() => { if (!document.hidden) loadCatalogue(); }, 60000);
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch(() => console.warn("Installation unavailable"));
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      <RealtimeProvider>
        <App />
      </RealtimeProvider>
    </AuthProvider>
  </React.StrictMode>
);