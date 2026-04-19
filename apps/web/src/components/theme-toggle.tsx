"use client";

import { useTheme } from "@/components/theme-provider";

function optionClass(active: boolean) {
  return active ? "app-theme-option is-active" : "app-theme-option";
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="app-theme-toggle" aria-label="Theme switcher">
      <button
        type="button"
        onClick={() => setTheme("light")}
        className={optionClass(theme === "light")}
        aria-pressed={theme === "light"}
      >
        Light
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        className={optionClass(theme === "dark")}
        aria-pressed={theme === "dark"}
      >
        Dark
      </button>
    </div>
  );
}
