import { useEffect } from "react";

/**
 * Marks <html> with `panel-theme` while a logged-in panel (user / admin / distributor)
 * is mounted, so the logo-colour theme only applies inside the panels and never
 * to the public website.
 */
export function usePanelTheme() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("panel-theme");
    return () => root.classList.remove("panel-theme");
  }, []);
}
