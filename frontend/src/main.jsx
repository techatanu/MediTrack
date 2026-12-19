import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext.jsx";
import { FamilyProvider } from "./contexts/FamilyContext.jsx";
import { ToastProvider } from "./contexts/ToastContext.jsx";
import App from "./App.jsx";
import "./index.css";

// Lets the installed app appear in the phone's share menu; see public/sw.js.
if (import.meta.env.PROD) navigator.serviceWorker?.register("/sw.js").catch(() => {});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <FamilyProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </FamilyProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
