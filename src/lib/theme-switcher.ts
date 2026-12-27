export type ThemeOptionValue = "light" | "system" | "dark";

export const THEME_OPTION_VALUES: readonly ThemeOptionValue[] = [
  "light",
  "system",
  "dark",
];

const DEFAULT_INDEX = THEME_OPTION_VALUES.indexOf("system");

/** Returns the index of the active theme option, falling back to "system". */
export function resolveActiveThemeIndex(theme: string | undefined): number {
  const index = THEME_OPTION_VALUES.indexOf(theme as ThemeOptionValue);
  return index === -1 ? DEFAULT_INDEX : index;
}

/**
 * Computes the next radio index for arrow-key navigation in the theme radio
 * group, wrapping at both ends. Returns null for unhandled keys.
 */
export function getNextThemeIndex(
  currentIndex: number,
  key: string,
  count: number = THEME_OPTION_VALUES.length,
): number | null {
  if (count <= 0) return null;
  if (key === "ArrowRight" || key === "ArrowDown") {
    return (currentIndex + 1) % count;
  }
  if (key === "ArrowLeft" || key === "ArrowUp") {
    return (currentIndex - 1 + count) % count;
  }
  return null;
}
