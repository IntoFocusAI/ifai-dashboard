"use client";

import type { ComponentPropsWithoutRef } from "react";
import { useThemePreference } from "@/lib/theme/use-theme-preference";

/**
 * A page's `<main>` in the viewer's remembered theme. Server pages use this instead of reading
 * `?theme=` themselves. Hidden until the choice is read so the page never flashes the wrong theme.
 */
export function ThemedMain({
  className = "",
  lightClass = "light-theme",
  style,
  ...rest
}: ComponentPropsWithoutRef<"main"> & { lightClass?: string }) {
  const { light, ready } = useThemePreference();
  return (
    <main
      {...rest}
      className={`${className}${light ? ` ${lightClass}` : ""}`.trim()}
      style={ready ? style : { ...style, visibility: "hidden" }}
    />
  );
}
