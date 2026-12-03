import "@/components/v3/live/loading-mark.css";

/**
 * The map's "Loading" figure: the same ring as `LoadingMark`, drawn in SVG so it sits where the
 * word sat. The ring is centered on x = 0 and on the middle of the figure's digit height, and the
 * layout is still sized for the word, so nothing moves when the real figure arrives. The word stays
 * as the accessible label. No tooltip (decision 87).
 */
export function HeroLoadingMark({
  baseline,
  fontSize,
  label = "Loading",
  minDiameter = 20,
}: {
  /** Text baseline of the row the word would have drawn on. */
  baseline: number;
  /** Font size of that row. */
  fontSize: number;
  label?: string;
  /** Smallest ring size, so a figure drawn at label size still shows a ring that reads. */
  minDiameter?: number;
}) {
  const diameter = Math.max(minDiameter, fontSize * 0.72);
  const stroke = Math.max(2, diameter * 0.16);
  const radius = (diameter - stroke) / 2;
  const cy = baseline - fontSize * 0.41;
  return (
    <g className="hero-loading-mark" role="status" aria-label={label} data-loading-mark="">
      <circle className="hero-loading-track" cx={0} cy={cy} r={radius} strokeWidth={stroke} fill="none" />
      <circle
        className="hero-loading-arc"
        cx={0}
        cy={cy}
        r={radius}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${radius * 1.6} ${radius * 6.2}`}
      />
    </g>
  );
}
