import type { CSSProperties } from "react";

type styleColors = {
  // Surfaces
  background: CSSProperties["color"];
  surface: CSSProperties["color"];
  surfaceInput: CSSProperties["color"];
  surfaceDisabled: CSSProperties["color"];
  surfaceError: CSSProperties["color"];
  // Light tint of accent (as surface is of primary)
  surfaceAccent: CSSProperties["color"];
  // Content
  text: CSSProperties["color"];
  textMuted: CSSProperties["color"];
  // Muted icon color, between textMuted light and dark
  iconSubtle: CSSProperties["color"];
  // Content on top of primary-colored surfaces
  onPrimary: CSSProperties["color"];
  // Content on top of surfaceError
  onError: CSSProperties["color"];
  // Brand
  primary: CSSProperties["color"];
  primaryMuted: CSSProperties["color"];
  // Link text, readable on background and surface
  linkText: CSSProperties["color"];
  accent: CSSProperties["color"];
  // Accent as text/outline, readable on background and surface
  accentText: CSSProperties["color"];
  // Outlines: accent-tinted, and the resting edge of form controls (3:1)
  borderAccent: CSSProperties["color"];
  borderControl: CSSProperties["color"];
  // Prüfpunkt fact-check sub-brand
  pruefpunkt: CSSProperties["color"];
  // Feedback colors, readable as text/border on background and surface
  error: CSSProperties["color"];
  warning: CSSProperties["color"];
  success: CSSProperties["color"];
};

export type colorSchemeType = {
  light: styleColors;
  dark: styleColors;
};
