"use client";

import { LoadingMark } from "@/components/v3/live/LoadingMark";

export function CanvasLoadingShell() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg-primary, #070b14)",
        color: "var(--text-muted, #aeb8c7)",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <p style={{ fontSize: 14, margin: 0 }}>
        <LoadingMark label="Loading live canvas metrics…" />
      </p>
    </div>
  );
}
