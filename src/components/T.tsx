"use client";

import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { currentLang, subscribeLang, type Lang } from "@/lib/lang";

// The server (and the first paint) always uses English; the browser then switches to the saved language
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, currentLang, () => "en" as Lang);
}

// For text inside attributes and strings: const t = useT(); t("Sign in", "Ingia")
export function useT() {
  const lang = useLang();
  return useCallback((en: string, sw: string) => (lang === "sw" ? sw : en), [lang]);
}

// For text in the page, also usable from server components: <T en="Sign in" sw="Ingia" />
export default function T({ en, sw }: { en: ReactNode; sw: ReactNode }) {
  const lang = useLang();
  return <>{lang === "sw" ? sw : en}</>;
}

// Keeps <html lang> in step with the language, for screen readers and translation tools
export function LangSync() {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
