import type { StageId } from "@/lib/rehearsal";

export function Orbit({ stage }: { stage: StageId }) {
  return (
    <figure className="orbit" data-stage={stage} aria-labelledby="orbit-caption">
      <header className="orbit-header">
        <span>QV / POLICY ROUTE</span>
        <span><i aria-hidden="true"/> SCENARIO MAP</span>
      </header>
      <svg className="orbit-art" viewBox="0 0 520 232" role="img" aria-label="Treasury policy route from Grace through the deadline to Strict.">
        <defs>
          <pattern id="grid-dots" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".75" fill="#445d51"/>
          </pattern>
          <clipPath id="schematic-window"><rect x="9" y="8" width="502" height="216"/></clipPath>
        </defs>
        <g clipPath="url(#schematic-window)">
          <rect x="9" y="8" width="502" height="216" fill="url(#grid-dots)" opacity=".55"/>
          <path d="M33 118h454M260 8v216" className="orbit-axis"/>
          <circle cx="260" cy="118" r="151" className="orbit-grid"/>
          <circle cx="260" cy="118" r="120" className="orbit-grid"/>
          <circle cx="260" cy="118" r="93" className="orbit-grid"/>
          <ellipse cx="260" cy="118" rx="142" ry="48" transform="rotate(-20 260 118)" className="orbit-route"/>
          <ellipse cx="260" cy="118" rx="142" ry="48" transform="rotate(-20 260 118)" pathLength="100" className="orbit-route-accent"/>
          <path d="M241 57h38l19 13v43l-19 13h-38l-19-13V70l19-13Z" className="orbit-vault-back"/>
          <path d="M241 78h38l19 13v43l-19 13h-38l-19-13V91l19-13Z" className="orbit-vault-frame"/>
          <path d="m260 88 22 13v25l-22 13-22-13v-25l22-13Z" className="orbit-vault-mark"/>
          <path d="m260 104 8 9-8 9-8-9 8-9Z" className="orbit-vault-key"/>
          <path d="M260 28v14m0 151v14M154 118h16m180 0h16" className="orbit-cross"/>
          <path d="M129 161v13l15 13h41m132-127V48l10-10h39m25 42v20l13 13h51" className="orbit-guide"/>
        </g>
        <circle cx="129" cy="160" r="13" className="orbit-halo grace"/>
        <circle cx="129" cy="160" r="4.8" className="orbit-stop grace"/>
        <path d="m317 52 8 8-8 8-8-8 8-8Z" className="orbit-stop cutover"/>
        <circle cx="391" cy="79" r="13" className="orbit-halo recover"/>
        <circle cx="391" cy="79" r="4.8" className="orbit-stop recover"/>
        <text x="145" y="202" className="orbit-label">01 GRACE</text>
        <text x="329" y="28" className="orbit-label">02 DEADLINE</text>
        <text x="408" y="129" className="orbit-label">03 STRICT</text>
      </svg>
      <figcaption id="orbit-caption">
        <span>Classical <b aria-hidden="true">→</b> post-quantum</span>
        <span>STELLAR / PROTOCOL 30</span>
      </figcaption>
    </figure>
  );
}
