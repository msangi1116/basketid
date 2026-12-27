// English / Kiswahili. The choice is kept in the browser (like the light/dark switch) and applies at once
// to every piece of text written with <T> or t(). Text is written next to where it is shown, as a pair
// (English, Kiswahili), so a page that is not translated yet simply stays in English.

export type Lang = "en" | "sw";

export const LANG_KEY = "basketid-lang";
const EVENT = "basketid-lang-change";

// A piece of text in both languages
export type Bi = { en: string; sw: string };
export const pick = (lang: Lang, text: Bi) => (lang === "sw" ? text.sw : text.en);

export function subscribeLang(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// The saved choice; otherwise Kiswahili when the browser is set to it, else English
export function currentLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "sw" || saved === "en") return saved;
  } catch {
    // Private browsing may refuse storage
  }
  return (navigator.language || "").toLowerCase().startsWith("sw") ? "sw" : "en";
}

export function chooseLang(lang: Lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // The choice then lasts until the page is closed
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new Event(EVENT));
}
