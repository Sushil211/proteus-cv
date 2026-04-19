"use client";

import { useTheme } from "@/components/theme-provider";

function optionClass(active: boolean) {
  return active ? "app-theme-option is-active" : "app-theme-option";
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M16.9 14.9a7.2 7.2 0 0 1-7.8-9.8A8.7 8.7 0 1 0 19 14a7.4 7.4 0 0 1-2.1.9Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
        <SunIcon />
        Light
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        className={optionClass(theme === "dark")}
        aria-pressed={theme === "dark"}
      >
        <MoonIcon />
        Dark
      </button>
    </div>
  );
}
