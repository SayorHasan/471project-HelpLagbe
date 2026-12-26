import { useSyncExternalStore } from "react";
import bn from "./bn.json";

let language = localStorage.getItem("helplagbe-language") === "bn" ? "bn" : "en";
document.documentElement.lang = language;
const listeners = new Set();
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const snapshot = () => language;
function useBangla() {
  return useSyncExternalStore(subscribe, snapshot) === "bn";
}

// Translate only interface copy. Identifiers, form values and user text stay intact.
export function T({ children }) {
  return useBangla() && Object.hasOwn(bn, children) ? bn[children] : children;
}

export function LanguageSwitch() {
  const bangla = useBangla();
  return <button className="language-switch" type="button" lang={bangla ? "en" : "bn"}
    onClick={() => {
      language = bangla ? "en" : "bn";
      document.documentElement.lang = language;
      localStorage.setItem("helplagbe-language", language);
      listeners.forEach(listener => listener());
    }}>{bangla ? "English" : "বাংলা"}</button>;
}
