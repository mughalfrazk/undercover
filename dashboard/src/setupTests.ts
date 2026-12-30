import { afterEach } from "vitest";

// jsdom has no matchMedia; the dashboard asks it for the system's color scheme
let prefersDark = false;

export function preferDark(dark: boolean) {
  prefersDark = dark;
}

Object.defineProperty(window, "matchMedia", {
  value: (query: string) => ({
    matches: prefersDark && query === "(prefers-color-scheme: dark)",
  }),
});

afterEach(() => {
  prefersDark = false;
  localStorage.clear();
});
