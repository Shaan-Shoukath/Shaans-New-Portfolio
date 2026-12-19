import { MiniShaan } from "@/components/mini-shaan/MiniShaan";
import { GameLauncher } from "./GameLauncher";
import { LiveScreen } from "./LiveScreen";

/**
 * A little handheld sitting on the bench (an original drawing in CSS + SVG).
 * The screen is a static attract frame; once the page is idle, capable devices
 * swap in a live 3D flyby (LiveScreen). The PLAY button is client code and the
 * games themselves load on demand.
 */
export function Handheld() {
  return (
    <div className="handheld">
      <div className="handheld__screen">
        <svg className="handheld__attract" viewBox="0 0 320 200" aria-hidden="true" focusable="false">
          <rect width="320" height="200" fill="#101827" />
          <rect y="70" width="320" height="130" fill="#1a2740" />
          <circle cx="232" cy="104" r="20" fill="#f47a3c" />
          {/* skyline */}
          <path
            fill="#243656"
            d="M0 166V128h22v38h4V112h30v54h6V136h18v-14h8v44h10V100h26v66h8V124h34v42h6V116h20v50h12V132h26v34h8V108h28v58h10V126h30v40z"
          />
          {/* metro viaduct + train */}
          <rect y="114" width="320" height="5" fill="#31425f" />
          {[14, 84, 154, 224, 294].map((x) => (
            <rect key={x} x={x} y="119" width="5" height="47" fill="#31425f" />
          ))}
          <g fill="#e8e4d8">
            <rect x="40" y="106" width="28" height="7" />
            <rect x="71" y="106" width="28" height="7" />
          </g>
          {/* water */}
          <rect y="166" width="320" height="34" fill="#0d1422" />
          <g fill="#4a5f86">
            <rect x="12" y="174" width="16" height="1.5" />
            <rect x="74" y="182" width="20" height="1.5" />
            <rect x="150" y="174" width="14" height="1.5" />
            <rect x="214" y="188" width="22" height="1.5" />
            <rect x="278" y="178" width="16" height="1.5" />
          </g>
          {/* Chinese fishing net + palm, in silhouette */}
          <g stroke="#0a0f1a" strokeLinecap="round" fill="none">
            <path d="M236 164l62-62M250 164l-20-52" strokeWidth="2.6" />
            <path d="M298 102l-22 50M298 102l22 50M276 152q22 14 44 0M298 102l-11 54M298 102l0 56M298 102l11 54" strokeWidth="1" />
            <path d="M30 166q4-30 -2-54" strokeWidth="3" />
            <path d="M28 112q-12-6-20 4M28 112q-4-10-16-10M28 112q8-10 20-6M28 112q12-2 18 8M28 112q2-12 10-14" strokeWidth="2.2" />
          </g>
          {/* crow */}
          <g fill="#050605">
            <ellipse cx="190" cy="58" rx="8" ry="4.5" />
            <circle cx="183" cy="56" r="3.6" />
            <path d="M188 56l6-10 3 12z" />
          </g>
          <path d="M180 55l-5 2 5 1z" fill="#f47a3c" />
          {/* parcel */}
          <path d="M150 46a7 7 0 0 1 14 0z" fill="#f3efe4" />
          <rect x="152" y="52" width="10" height="9" fill="#c99b5c" />
          {/* drone */}
          <g transform="translate(92 92)">
            <rect x="-15" y="-2" width="30" height="2.5" fill="#f3efe4" />
            <rect x="-7" y="-4" width="14" height="7" fill="#f3efe4" />
            <rect x="5" y="-2" width="2" height="2" fill="#f47a3c" />
            <ellipse cx="-14" cy="-6.5" rx="8" ry="1.4" fill="#f3efe4" opacity=".6" />
            <ellipse cx="14" cy="-6.5" rx="8" ry="1.4" fill="#f3efe4" opacity=".6" />
          </g>
          <text x="160" y="30" textAnchor="middle" className="handheld__title">
            DRONE RUN
          </text>
        </svg>
        <MiniShaan state="idle" size={26} className="handheld__pilot" />
        <LiveScreen />
      </div>

      <div className="handheld__controls">
        <span className="handheld__dpad" aria-hidden="true" />
        <GameLauncher />
        <span className="handheld__grille" aria-hidden="true" />
      </div>
    </div>
  );
}
