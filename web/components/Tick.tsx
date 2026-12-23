/**
 * Check mark shown when a line of work is Done. The stroke draws in with a CSS
 * animation (see `.qv-tick` in app/app/qv.css); with reduced motion it is
 * simply drawn.
 */
export default function Tick() {
  return (
    <svg className="qv-tick" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" focusable="false">
      <circle className="qv-tick-ring" cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.5" opacity=".35" />
      <path
        className="qv-tick-mark"
        d="M8.5 14.5l3.8 3.8 7.2-8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
      />
    </svg>
  );
}
