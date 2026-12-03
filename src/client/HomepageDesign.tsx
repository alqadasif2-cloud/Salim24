import React, { useEffect, useMemo, useRef, useState } from "./samiReactShim.ts";
import "./homepage-design.css";

/**
 * Design-only homepage component matching the reference visual design & layout
 * while binding exclusively to real user data, texts, and callbacks from the app.
 */

const HERO_GLOBE_SRC = "/assets/hero-globe-3d.png";
const BALANCE_COINS_SRC = "/assets/balance-card-bg.png";

type DecodedAssetStatus = "pending" | "ready" | "error";

const decodedAssetStatus = new Map<string, DecodedAssetStatus>();
const decodedAssetPromises = new Map<string, Promise<DecodedAssetStatus>>();

function readHeadPredecoded(src: string): DecodedAssetStatus | undefined {
  try {
    const map = (window as any).__salimPredecodedStatus;
    const val = map && map[src];
    if (val === "ready" || val === "error") return val;
  } catch {}
  return undefined;
}

function ensureDecodedAsset(src: string): Promise<DecodedAssetStatus> {
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return Promise.resolve("ready");
  }
  const headState = readHeadPredecoded(src);
  if (headState) {
    decodedAssetStatus.set(src, headState);
    return Promise.resolve(headState);
  }
  const existing = decodedAssetStatus.get(src);
  if (existing === "ready" || existing === "error") {
    return Promise.resolve(existing);
  }
  const pending = decodedAssetPromises.get(src);
  if (pending) return pending;

  decodedAssetStatus.set(src, "pending");
  const promise = new Promise<DecodedAssetStatus>((resolve) => {
    const img = new Image();
    try {
      (img as any).fetchPriority = "high";
    } catch {}
    img.decoding = "sync";
    img.referrerPolicy = "no-referrer";

    let settled = false;
    const finish = (nextStatus: DecodedAssetStatus) => {
      if (settled) return;
      settled = true;
      decodedAssetStatus.set(src, nextStatus);
      resolve(nextStatus);
    };

    const finalizeLoad = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        finish("error");
        return;
      }
      if (typeof img.decode === "function") {
        img
          .decode()
          .then(() => finish("ready"))
          .catch(() => {
            finish(img.complete && img.naturalWidth > 0 ? "ready" : "error");
          });
      } else {
        finish("ready");
      }
    };

    img.onload = finalizeLoad;
    img.onerror = () => finish("error");
    img.src = src;

    if (img.complete) {
      finalizeLoad();
    }
  });

  decodedAssetPromises.set(src, promise);
  return promise;
}

// Kick off eager fetch + decode immediately at module evaluation time
if (typeof window !== "undefined") {
  ensureDecodedAsset(HERO_GLOBE_SRC);
  ensureDecodedAsset(BALANCE_COINS_SRC);
}

function useDecodedAsset(src: string): DecodedAssetStatus {
  const [status, setStatus] = useState<DecodedAssetStatus>(
    () => decodedAssetStatus.get(src) || "pending",
  );

  useEffect(() => {
    const current = decodedAssetStatus.get(src);
    if (current === "ready" || current === "error") {
      setStatus(current);
      return;
    }
    let activeFlag = true;
    ensureDecodedAsset(src).then((resolved) => {
      if (activeFlag) setStatus(resolved);
    });
    return () => {
      activeFlag = false;
    };
  }, [src]);

  return status;
}

export interface HomepageDesignData {
  displayName: string;
  username?: string;
  avatarUrl?: string;
  balance: number;
  target: number;
  startingCapital: number;
  tradeCount: number;
  maxTrades: number;
  balanceSubtitle?: string;
  addTradeLabel?: string;
  announcement?: string;
  currency?: string;
}

export interface HomepageDesignProps {
  data: HomepageDesignData;
  onAddTrade: () => void;
  onOpenSettings?: () => void;
  onOpenProfile?: () => void;
  onChangeAvatar?: () => void;
  onOpenTradeCount?: () => void;
  onOpenStartingCapital?: () => void;
  onOpenTarget?: () => void;
  onOpenBalance?: () => void;
  onAnnouncementClick?: () => void;
  /** Set false when this page is not the active screen to pause decorative motion. */
  active?: boolean;
}

type IconName =
  | "settings"
  | "wallet"
  | "trend"
  | "flag"
  | "layers"
  | "plus"
  | "rocket"
  | "camera"
  | "chevron";

function Icon({ name, size = 26 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.2" strokeWidth="2" />
          <path
            strokeWidth="1.9"
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
          />
        </svg>
      );
    case "wallet":
      return (
        <svg {...common}>
          <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1.5 1.5 0 0 1 1.5 1.5V9" />
          <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H19a1.5 1.5 0 0 1 1.5 1.5v9A2.5 2.5 0 0 1 18 19H6.5A2.5 2.5 0 0 1 4 16.5Z" />
          <path d="M15.5 11.5h5v3h-5a1.5 1.5 0 0 1 0-3Z" />
          <circle cx="16" cy="13" r="0.6" fill="currentColor" />
        </svg>
      );
    case "trend":
      return (
        <svg {...common}>
          <rect x="3.5" y="15.5" width="3" height="5" rx="0.8" fill="currentColor" stroke="none" />
          <rect x="8.2" y="12.5" width="3" height="8" rx="0.8" fill="currentColor" stroke="none" />
          <rect x="12.9" y="10" width="3" height="10.5" rx="0.8" fill="currentColor" stroke="none" />
          <rect x="17.6" y="7" width="3" height="13.5" rx="0.8" fill="currentColor" stroke="none" />
          <path d="M3.2 12.2c4.8-.6 9.6-3.2 14.5-8.2" strokeWidth="2.1" />
          <path d="M13.6 3.6h4.6v4.6" strokeWidth="2.1" />
        </svg>
      );
    case "flag":
      return (
        <svg {...common}>
          <path d="M5.5 21V4.5" strokeWidth="2.2" />
          <path
            d="M5.5 5.2c4-2.5 7.2 2.4 13-0.4v9.4c-5.8 2.8-9-2-13 .4Z"
            strokeWidth="2.1"
            fill="currentColor"
            fillOpacity="0.16"
          />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          <path d="m12 3.5 8.5 4.4L12 12.3 3.5 7.9 12 3.5Z" fill="currentColor" fillOpacity="0.18" />
          <path d="m3.5 12 8.5 4.4 8.5-4.4" />
          <path d="m3.5 16.1 8.5 4.4 8.5-4.4" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common} strokeWidth="2.7">
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "rocket":
      return (
        <svg {...common}>
          <path d="M14.2 4.8c2.6-2 5.3-1.8 5.3-1.8s.2 2.7-1.8 5.3l-5.6 5.6-3.5-3.5Z" />
          <path d="m8.6 10.4-3.7.7-.8 3.6 4.1-.6" />
          <path d="m13.6 15.4-.6 4.1 3.6-.8.7-3.7" />
          <path d="M7.8 16.2c-1.7 0-2.9 1.2-3.3 3.3 2.1-.4 3.3-1.6 3.3-3.3Z" />
          <circle cx="15.3" cy="7.7" r="1" fill="currentColor" />
        </svg>
      );
    case "camera":
      return (
        <svg {...common} strokeWidth="2">
          <path d="M4 7.5h3l1.3-2h7.4l1.3 2h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" />
          <circle cx="12" cy="13" r="3" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...common} strokeWidth="2.5">
          <path d="m9 5 7 7-7 7" />
        </svg>
      );
  }
}

function formatMoney(value: number, currency = "USD") {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeValue);
  } catch {
    return `$${safeValue.toFixed(2)}`;
  }
}

function BackgroundSilkSwirls() {
  return <div className="hp-background-glow" aria-hidden="true" />;
}

/**
 * Modern architectural top backdrop: crisp dark-gold horizon hairline,
 * subtle prism facets, and a sleek horizontal specular sweep.
 */
function TopGoldenNebula() {
  return (
    <div className="hp-hero-modern" aria-hidden="true">
      <div className="hp-hero-modern-ambient" />
      <svg
        viewBox="0 0 430 145"
        preserveAspectRatio="none"
        className="hp-hero-modern-svg"
      >
        <defs>
          <linearGradient id="hpTopLineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
            <stop offset="22%" stopColor="#f59e0b" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#fef08a" stopOpacity="0.72" />
            <stop offset="78%" stopColor="#f59e0b" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hpTopFacetGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.16" />
            <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#040302" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle geometric glass facets */}
        <polygon points="0,0 165,0 92,142 0,142" fill="url(#hpTopFacetGrad)" opacity="0.48" />
        <line x1="92" y1="0" x2="178" y2="142" stroke="#fde68a" strokeOpacity="0.08" strokeWidth="1" />
        <line x1="158" y1="0" x2="238" y2="142" stroke="#f59e0b" strokeOpacity="0.06" strokeWidth="1" />

        {/* Architectural horizon rail */}
        <line x1="12" y1="141.5" x2="418" y2="141.5" stroke="url(#hpTopLineGrad)" strokeWidth="1.2" />
        <line x1="118" y1="141.5" x2="218" y2="141.5" stroke="#fffbeb" strokeOpacity="0.45" strokeWidth="1.6" />

        {/* Minimal precision coordinate ticks */}
        <g stroke="#fde68a" strokeOpacity="0.24" strokeWidth="1">
          <line x1="64" y1="138" x2="64" y2="142" />
          <line x1="128" y1="137" x2="128" y2="142" />
          <line x1="192" y1="138" x2="192" y2="142" />
          <line x1="256" y1="137" x2="256" y2="142" />
          <line x1="320" y1="138" x2="320" y2="142" />
          <line x1="384" y1="138" x2="384" y2="142" />
        </g>
      </svg>
      <span className="hp-hero-modern-rail">
        <span className="hp-hero-modern-sweep" />
      </span>
    </div>
  );
}

function GlobeFallbackSvg() {
  return (
    <svg viewBox="0 0 120 120" className="hp-globe-fallback-svg" aria-hidden="true">
      <defs>
        <radialGradient id="hpGlobeSphereGrad" cx="34%" cy="28%" r="72%">
          <stop offset="0" stopColor="#fff4b8" stopOpacity="0.45" />
          <stop offset="0.38" stopColor="#ffb71c" stopOpacity="0.28" />
          <stop offset="0.82" stopColor="#3a2002" stopOpacity="0.92" />
          <stop offset="1" stopColor="#080400" stopOpacity="0.98" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="56" fill="url(#hpGlobeSphereGrad)" stroke="#ffd662" strokeWidth="1.4" strokeOpacity="0.72" />
      <ellipse cx="60" cy="60" rx="34" ry="56" fill="none" stroke="#ffd258" strokeWidth="0.9" strokeOpacity="0.48" />
      <ellipse cx="60" cy="60" rx="16" ry="56" fill="none" stroke="#ffe48d" strokeWidth="0.8" strokeOpacity="0.38" />
      <ellipse cx="60" cy="60" rx="56" ry="18" fill="none" stroke="#ffd258" strokeWidth="0.9" strokeOpacity="0.48" />
      <path d="M12 40 Q 60 52 108 40" fill="none" stroke="#ffe48d" strokeWidth="0.8" strokeOpacity="0.36" />
      <path d="M12 80 Q 60 68 108 80" fill="none" stroke="#ffe48d" strokeWidth="0.8" strokeOpacity="0.36" />
    </svg>
  );
}

function GoldenGlobe3D({
  status,
  onError,
}: {
  status: DecodedAssetStatus;
  onError: () => void;
}) {
  const showFallback = status === "error";
  const isDecodedReady = status === "ready";

  return (
    <div className="hp-hero-globe" aria-hidden="true">
      <span className="hp-globe-aura" />
      <svg className="hp-globe-orbits hp-globe-orbits-back" viewBox="0 0 160 160" aria-hidden="true">
        <defs>
          <linearGradient id="hpGlobeRingBack" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffcf4f" stopOpacity="0.12" />
            <stop offset="0.5" stopColor="#ffe58e" stopOpacity="0.55" />
            <stop offset="1" stopColor="#d98700" stopOpacity="0.14" />
          </linearGradient>
        </defs>
        <ellipse
          cx="80"
          cy="80"
          rx="72"
          ry="24"
          transform="rotate(-22 80 80)"
          fill="none"
          stroke="url(#hpGlobeRingBack)"
          strokeWidth="1.2"
        />
      </svg>

      <div className="hp-globe-sphere">
        {!showFallback ? (
          <img
            src={HERO_GLOBE_SRC}
            alt=""
            width={304}
            height={304}
            loading="eager"
            decoding="sync"
            fetchPriority="high"
            draggable={false}
            className="hp-globe-img"
            style={{ visibility: isDecodedReady ? "visible" : "hidden" }}
            referrerPolicy="no-referrer"
            onError={onError}
          />
        ) : (
          <GlobeFallbackSvg />
        )}
        <span className="hp-globe-sheen" />
      </div>

      <svg className="hp-globe-orbits hp-globe-orbits-front" viewBox="0 0 160 160" aria-hidden="true">
        <defs>
          <linearGradient id="hpGlobeRingFront" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0" stopColor="#ffa914" stopOpacity="0.06" />
            <stop offset="0.32" stopColor="#ffe798" stopOpacity="0.85" />
            <stop offset="0.55" stopColor="#fff9d6" stopOpacity="0.98" />
            <stop offset="0.78" stopColor="#ffc12e" stopOpacity="0.7" />
            <stop offset="1" stopColor="#8a4b00" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <path
          d="M 13 94 A 72 24 -22 0 0 147 66"
          fill="none"
          stroke="url(#hpGlobeRingFront)"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <path
          d="M 16 58 A 68 20 18 0 0 144 102"
          fill="none"
          stroke="url(#hpGlobeRingFront)"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.72"
        />
        <circle cx="118" cy="108" r="2.2" fill="#fff7c8" />
        <circle cx="38" cy="48" r="1.7" fill="#ffd966" />
      </svg>
    </div>
  );
}

function CoinsStackSvg() {
  const stackLevels = [132, 117, 102, 87, 72, 57];
  const tickAngles = [-36, -26, -16, -6, 4, 14, 24, 34];

  return (
    <svg viewBox="0 0 220 165" className="hp-coins-svg" aria-hidden="true">
      <defs>
        <radialGradient id="hpCoinPedestal" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffb91e" stopOpacity="0.45" />
          <stop offset="0.6" stopColor="#b86b00" stopOpacity="0.16" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hpCoinEdge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7a4300" />
          <stop offset="0.18" stopColor="#f3ab18" />
          <stop offset="0.42" stopColor="#fff4b5" />
          <stop offset="0.62" stopColor="#ffd149" />
          <stop offset="0.86" stopColor="#b96700" />
          <stop offset="1" stopColor="#5a2f00" />
        </linearGradient>
        <linearGradient id="hpCoinTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6c2" />
          <stop offset="0.45" stopColor="#ffd146" />
          <stop offset="1" stopColor="#d17b00" />
        </linearGradient>
        <radialGradient id="hpFrontCoinFace" cx="34%" cy="28%" r="72%">
          <stop offset="0" stopColor="#fff6bc" />
          <stop offset="0.48" stopColor="#ffd34a" />
          <stop offset="0.85" stopColor="#df8b08" />
          <stop offset="1" stopColor="#9c5500" />
        </radialGradient>
        <linearGradient id="hpFrontCoinRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff8cc" />
          <stop offset="0.35" stopColor="#ffc831" />
          <stop offset="0.7" stopColor="#8d4d00" />
          <stop offset="1" stopColor="#ffe586" />
        </linearGradient>
        <linearGradient id="hpDollarBevel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff9d6" />
          <stop offset="0.5" stopColor="#f6b21b" />
          <stop offset="1" stopColor="#995200" />
        </linearGradient>
      </defs>

      <ellipse cx="110" cy="145" rx="95" ry="18" fill="url(#hpCoinPedestal)" />
      <ellipse
        cx="110"
        cy="142"
        rx="82"
        ry="13"
        fill="none"
        stroke="#ffcf4f"
        strokeOpacity="0.48"
        strokeWidth="1.2"
      />
      <ellipse
        cx="110"
        cy="144"
        rx="92"
        ry="15.5"
        fill="none"
        stroke="#e89a14"
        strokeOpacity="0.28"
        strokeWidth="0.9"
      />

      {stackLevels.map((y, idx) => {
        const xShift = idx === 2 ? -2.2 : idx === 4 ? 1.8 : 0;
        const cx = 84 + xShift;
        return (
          <g key={y}>
            <path
              d={`M ${cx - 46} ${y} v 11 a 46 12.5 0 0 0 92 0 v -11 z`}
              fill="url(#hpCoinEdge)"
              stroke="#6d3a00"
              strokeWidth="0.8"
            />
            {tickAngles.map((dx) => (
              <line
                key={dx}
                x1={cx + dx}
                y1={y + 8.5 - Math.abs(dx) * 0.08}
                x2={cx + dx}
                y2={y + 16.5 - Math.abs(dx) * 0.08}
                stroke={dx < 0 ? "rgba(255,244,180,0.45)" : "rgba(95,48,0,0.48)"}
                strokeWidth="1.05"
              />
            ))}
            <ellipse
              cx={cx}
              cy={y}
              rx="46"
              ry="12.5"
              fill="url(#hpCoinTop)"
              stroke="#fff3b4"
              strokeWidth="0.9"
            />
            <ellipse
              cx={cx}
              cy={y}
              rx="40"
              ry="9.6"
              fill="none"
              stroke="#b76600"
              strokeOpacity="0.55"
              strokeWidth="0.9"
            />
          </g>
        );
      })}

      <g transform="translate(84, 57) scale(1, 0.32)">
        <text
          x="0"
          y="9"
          textAnchor="middle"
          fontSize="28"
          fontWeight="900"
          fontFamily="Georgia, serif"
          fill="#9d5600"
          opacity="0.72"
        >
          $
        </text>
      </g>

      <ellipse cx="143" cy="112" rx="22" ry="30" fill="rgba(0,0,0,0.42)" transform="rotate(-10 143 112)" />

      <g transform="translate(148, 107) rotate(-8)">
        <ellipse cx="-3.5" cy="1.2" rx="35" ry="36" fill="#703b00" />
        <ellipse
          cx="0"
          cy="0"
          rx="35"
          ry="36"
          fill="url(#hpFrontCoinRim)"
          stroke="#fff6c7"
          strokeWidth="1.2"
        />
        <ellipse
          cx="0"
          cy="0"
          rx="29"
          ry="30"
          fill="url(#hpFrontCoinFace)"
          stroke="#9e5600"
          strokeWidth="1.2"
        />
        <path
          d="M -20 -16 A 26 27 0 0 1 16 -20"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.65"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <text
          x="1.5"
          y="15.5"
          textAnchor="middle"
          fontSize="41"
          fontWeight="900"
          fontFamily="Arial, sans-serif"
          fill="#6e3800"
          opacity="0.6"
        >
          $
        </text>
        <text
          x="0"
          y="14"
          textAnchor="middle"
          fontSize="41"
          fontWeight="900"
          fontFamily="Arial, sans-serif"
          fill="url(#hpDollarBevel)"
          stroke="#fff5be"
          strokeWidth="0.6"
        >
          $
        </text>
      </g>
    </svg>
  );
}

function BalanceSmokeBackdrop() {
  return (
    <svg
      className="hp-balance-smoke"
      viewBox="0 0 900 460"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="hpBalGlowLeft" cx="0.2" cy="0.26" r="0.52">
          <stop offset="0" stopColor="#ffcf54" stopOpacity="0.32" />
          <stop offset="0.42" stopColor="#a86206" stopOpacity="0.18" />
          <stop offset="0.78" stopColor="#3b1e02" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hpBalGlowEdge" cx="0.94" cy="0.46" r="0.38">
          <stop offset="0" stopColor="#ffa81a" stopOpacity="0.24" />
          <stop offset="0.55" stopColor="#7a4204" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hpBalSmokeRibbon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe794" stopOpacity="0.06" />
          <stop offset="0.38" stopColor="#f5a616" stopOpacity="0.22" />
          <stop offset="0.68" stopColor="#ffd363" stopOpacity="0.24" />
          <stop offset="1" stopColor="#4f2a02" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="900" height="460" fill="url(#hpBalGlowLeft)" />
      <rect width="900" height="460" fill="url(#hpBalGlowEdge)" />
      <g>
        <path
          className="hp-balance-smoke-stream"
          d="M-40 228 C125 148 290 258 455 174 C625 90 760 198 940 112 L940 252 C740 302 560 198 390 272 C235 340 110 248 -40 304 Z"
          fill="url(#hpBalSmokeRibbon)"
        />
        <path
          className="hp-balance-smoke-stream hp-balance-smoke-stream-alt"
          d="M-20 38 C165 112 315 24 515 92 C695 154 815 44 930 78 L930 144 C770 122 650 212 470 148 C300 88 150 182 -20 112 Z"
          fill="url(#hpBalSmokeRibbon)"
          opacity="0.72"
        />
        <path
          className="hp-balance-smoke-stream"
          d="M210 245 C370 215 540 315 735 270 C835 248 890 295 940 355 L940 435 C785 405 630 345 450 370 C315 388 220 330 145 280 Z"
          fill="url(#hpBalSmokeRibbon)"
          opacity="0.32"
        />
      </g>
    </svg>
  );
}

function AvatarMonogramFallback({ letter }: { letter: string }) {
  return (
    <span className="hp-avatar-fallback" aria-hidden="true">
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <defs>
          <linearGradient id="hpCrestGold" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#fff7c4" />
            <stop offset="0.45" stopColor="#ffd146" />
            <stop offset="1" stopColor="#b76600" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill="#080604" />
        <circle cx="50" cy="50" r="42" fill="none" stroke="url(#hpCrestGold)" strokeWidth="1.6" strokeOpacity="0.7" />
        <path d="M36 25 L41 16 L50 22 L59 16 L64 25 Z" fill="url(#hpCrestGold)" />
        <text
          x="50"
          y="69"
          textAnchor="middle"
          fontSize="50"
          fontWeight="900"
          fontFamily="Georgia, serif"
          fill="url(#hpCrestGold)"
        >
          {letter}
        </text>
      </svg>
    </span>
  );
}

function MetricCard({
  area,
  icon,
  title,
  value,
  subtitle,
  green = false,
  pressed = false,
  onPressStart,
  onPressEnd,
  onClick,
}: {
  area: string;
  icon: IconName;
  title: string;
  value: string;
  subtitle: string;
  green?: boolean;
  pressed?: boolean;
  onPressStart?: () => void;
  onPressEnd?: () => void;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`hp-metric${green ? " hp-metric-green" : ""}${pressed ? " is-pressed" : ""}`}
      style={{ gridArea: area }}
      onTouchStart={onPressStart}
      onTouchEnd={onPressEnd}
      onTouchCancel={onPressEnd}
      onPointerDown={onPressStart}
      onPointerUp={onPressEnd}
      onPointerCancel={onPressEnd}
      onPointerLeave={onPressEnd}
      onClick={() => {
        onPressEnd?.();
        onClick?.();
      }}
      aria-label={`${title}: ${value}`}
    >
      <span className="hp-metric-left">
        <span className="hp-metric-icon">
          <Icon name={icon} size={32} />
        </span>
        <span className="hp-metric-chevron">
          <Icon name="chevron" size={16} />
        </span>
      </span>
      <span className="hp-metric-copy">
        <span className="hp-metric-title">{title}</span>
        <strong className="hp-metric-value" dir="ltr">
          {value}
        </strong>
        <span className="hp-metric-subtitle">{subtitle}</span>
      </span>
    </button>
  );
}

/**
 * Modern luxury-fintech bottom horizon: sleek golden equity spline,
 * subtle architectural grid frame, and crisp traveling horizon light beam.
 */
function GoldWaves() {
  return (
    <div className="hp-waves hp-bottom-modern" aria-hidden="true">
      <div className="hp-bottom-modern-frame">
        <svg viewBox="0 0 600 96" preserveAspectRatio="none" className="hp-bottom-modern-svg">
          <defs>
            <linearGradient id="hpEquityArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.18" />
              <stop offset="55%" stopColor="#d97706" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#040302" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hpEquityLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
              <stop offset="18%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#fef08a" stopOpacity="0.88" />
              <stop offset="82%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hpBottomRailGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0" />
              <stop offset="25%" stopColor="#fbbf24" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#fef08a" stopOpacity="0.62" />
              <stop offset="75%" stopColor="#fbbf24" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal architectural reference lines */}
          <line x1="24" y1="28" x2="576" y2="28" stroke="#fde68a" strokeOpacity="0.06" strokeWidth="1" />
          <line x1="24" y1="54" x2="576" y2="54" stroke="#fde68a" strokeOpacity="0.07" strokeWidth="1" />

          {/* Vertical tick markers */}
          <g stroke="#fde68a" strokeOpacity="0.14" strokeWidth="1">
            <line x1="90" y1="74" x2="90" y2="80" />
            <line x1="180" y1="72" x2="180" y2="80" />
            <line x1="270" y1="74" x2="270" y2="80" />
            <line x1="330" y1="74" x2="330" y2="80" />
            <line x1="420" y1="72" x2="420" y2="80" />
            <line x1="510" y1="74" x2="510" y2="80" />
          </g>

          {/* Clean upward golden equity curve */}
          <path
            d="M 16 74 L 96 66 L 164 69 L 236 53 L 308 57 L 384 37 L 456 41 L 534 22 L 584 18 L 584 96 L 16 96 Z"
            fill="url(#hpEquityArea)"
          />
          <polyline
            points="16,74 96,66 164,69 236,53 308,57 384,37 456,41 534,22 584,18"
            fill="none"
            stroke="url(#hpEquityLine)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Subtle milestone nodes along the equity trajectory */}
          <circle cx="236" cy="53" r="2.2" fill="#fde68a" fillOpacity="0.72" />
          <circle cx="384" cy="37" r="2.4" fill="#fef08a" fillOpacity="0.88" />
          <circle cx="534" cy="22" r="2.8" fill="#fffbeb" fillOpacity="0.96" />

          {/* Bottom horizon hairline */}
          <line x1="16" y1="80" x2="584" y2="80" stroke="url(#hpBottomRailGrad)" strokeWidth="1" />
        </svg>
        <span className="hp-bottom-modern-sweep" />
      </div>
    </div>
  );
}

export default function HomepageDesign({
  data,
  onAddTrade,
  onOpenSettings,
  onOpenProfile,
  onChangeAvatar,
  onOpenTradeCount,
  onOpenStartingCapital,
  onOpenTarget,
  onOpenBalance,
  onAnnouncementClick,
}: HomepageDesignProps) {
  const [pageVisible, setPageVisible] = useState(
    typeof document === "undefined" ? true : !document.hidden,
  );
  const [pressedControl, setPressedControl] = useState<string | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [coinsImgFailed, setCoinsImgFailed] = useState(false);
  const [globeImgFailed, setGlobeImgFailed] = useState(false);
  const globeDecodeStatus = useDecodedAsset(HERO_GLOBE_SRC);
  const coinsDecodeStatus = useDecodedAsset(BALANCE_COINS_SRC);
  const effectiveGlobeStatus: DecodedAssetStatus = globeImgFailed ? "error" : globeDecodeStatus;
  const effectiveCoinsStatus: DecodedAssetStatus = coinsImgFailed ? "error" : coinsDecodeStatus;

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    };
  }, []);

  const triggerPress = (id: string) => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    setPressedControl(id);
  };

  const releasePress = (immediate = false) => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (immediate) {
      setPressedControl(null);
      return;
    }
    pressTimerRef.current = window.setTimeout(() => {
      setPressedControl(null);
    }, 110);
  };

  useEffect(() => setAvatarFailed(false), [data.avatarUrl]);

  const currency = data.currency || "USD";
  const balanceText = useMemo(() => formatMoney(data.balance, currency), [data.balance, currency]);
  const targetText = useMemo(() => formatMoney(data.target, currency), [data.target, currency]);
  const capitalText = useMemo(
    () => formatMoney(data.startingCapital, currency),
    [data.startingCapital, currency],
  );
  const safeMaxTrades = Math.max(0, Number.isFinite(data.maxTrades) ? data.maxTrades : 0);
  const safeTradeCount = Math.max(0, Number.isFinite(data.tradeCount) ? data.tradeCount : 0);
  const remainingTrades = Math.max(0, safeMaxTrades - safeTradeCount);
  const progress =
    data.target > 0 ? Math.min(100, Math.max(0, (data.balance / data.target) * 100)) : 0;
  const motionEnabled = pageVisible;
  const announcementText = data.announcement || "ابدأ رحلة جديدة (سوف يتم تجديد 150 محطة تداول)";
  const monogramLetter = useMemo(() => {
    const src = (data.username || data.displayName || "S").trim();
    return src ? src.charAt(0).toUpperCase() : "S";
  }, [data.username, data.displayName]);

  return (
    <main
      className="hp-design"
      dir="rtl"
      data-motion={motionEnabled ? "running" : "paused"}
      aria-label="الصفحة الرئيسية"
    >
      <BackgroundSilkSwirls />

      <header className="hp-hero">
        <TopGoldenNebula />
        <GoldenGlobe3D
          status={effectiveGlobeStatus}
          onError={() => {
            decodedAssetStatus.set(HERO_GLOBE_SRC, "error");
            setGlobeImgFailed(true);
          }}
        />
        <button
          type="button"
          className={`hp-settings-button${pressedControl === "settings" ? " is-pressed" : ""}`}
          onTouchStart={() => triggerPress("settings")}
          onTouchEnd={() => releasePress(false)}
          onTouchCancel={() => releasePress(true)}
          onPointerDown={() => triggerPress("settings")}
          onPointerUp={() => releasePress(false)}
          onPointerCancel={() => releasePress(true)}
          onClick={() => {
            releasePress(true);
            onOpenSettings?.();
          }}
          aria-label="الإعدادات"
        >
          <Icon name="settings" size={26} />
        </button>

        <div className={`hp-profile${pressedControl === "profile" ? " is-pressed" : ""}`}>
          <button
            type="button"
            className="hp-profile-main"
            onTouchStart={() => triggerPress("profile")}
            onTouchEnd={() => releasePress(false)}
            onTouchCancel={() => releasePress(true)}
            onPointerDown={() => triggerPress("profile")}
            onPointerUp={() => releasePress(false)}
            onPointerCancel={() => releasePress(true)}
            onClick={() => {
              releasePress(true);
              onOpenProfile?.();
            }}
            aria-label="الملف الشخصي"
          >
            <span className="hp-profile-name">
              <span className="hp-profile-caption">{data.username || "الحساب الشخصي"}</span>
              <strong>{data.displayName}</strong>
            </span>
            <span className="hp-avatar-wrap">
              {data.avatarUrl && !avatarFailed ? (
                <img
                  src={data.avatarUrl}
                  alt={data.displayName || "الصورة الشخصية"}
                  className="hp-avatar-image"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <AvatarMonogramFallback letter={monogramLetter} />
              )}
            </span>
          </button>
          <button
            type="button"
            className={`hp-avatar-camera${pressedControl === "camera" ? " is-pressed" : ""}`}
            onTouchStart={() => triggerPress("camera")}
            onTouchEnd={() => releasePress(false)}
            onTouchCancel={() => releasePress(true)}
            onPointerDown={() => triggerPress("camera")}
            onPointerUp={() => releasePress(false)}
            onPointerCancel={() => releasePress(true)}
            onClick={() => {
              releasePress(true);
              onChangeAvatar?.();
            }}
            aria-label="تغيير الصورة الشخصية"
          >
            <Icon name="camera" size={14} />
          </button>
        </div>
      </header>

      <section className="hp-balance-card" aria-label="الرصيد الحالي">
        <div className="hp-balance-bg" aria-hidden="true">
          {effectiveCoinsStatus !== "error" ? (
            <img
              src={BALANCE_COINS_SRC}
              alt=""
              width={882}
              height={452}
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              draggable={false}
              className="hp-balance-bg-img"
              style={{ visibility: effectiveCoinsStatus === "ready" ? "visible" : "hidden" }}
              referrerPolicy="no-referrer"
              onError={() => {
                decodedAssetStatus.set(BALANCE_COINS_SRC, "error");
                setCoinsImgFailed(true);
              }}
            />
          ) : (
            <>
              <BalanceSmokeBackdrop />
              <div className="hp-coins-art">
                <CoinsStackSvg />
              </div>
            </>
          )}
          <span className="hp-balance-scrim" aria-hidden="true" />
        </div>
        <span className="hp-pkg-fx hp-pkg-fx--balance" aria-hidden="true" />
        <div className="hp-balance-top">
          <div className="hp-balance-copy">
            <div className="hp-section-label">
              <span className="hp-wallet-mini">
                <Icon name="wallet" size={18} />
              </span>
              <span>الرصيد الحالي</span>
            </div>
            <strong
              className={`hp-balance-amount${balanceText.length > 9 ? " hp-balance-amount--compact" : ""}`}
              dir="ltr"
            >
              {balanceText}
            </strong>
          </div>
        </div>

        <div className="hp-progress-block">
          <div className="hp-progress-labels">
            <strong className="hp-progress-percent" dir="ltr">
              {progress.toFixed(2)}% <span>▲</span>
            </strong>
            <span className="hp-goal-label">
              الهدف: <b dir="ltr">{targetText}</b>
            </span>
          </div>
          <div
            className="hp-progress-track"
            role="progressbar"
            aria-label="نسبة تحقيق الهدف"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span className="hp-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="hp-progress-foot">
            <strong dir="ltr">{targetText}</strong>
            <strong dir="ltr">{capitalText}</strong>
          </div>
        </div>
      </section>

      <section className="hp-metrics" aria-label="ملخص الحساب">
        <MetricCard
          area="trades"
          icon="trend"
          green
          title="عدد الصفقات"
          value={`${safeTradeCount} / ${safeMaxTrades}`}
          subtitle={`متبقي ${remainingTrades}`}
          pressed={pressedControl === "trades"}
          onPressStart={() => triggerPress("trades")}
          onPressEnd={() => releasePress(false)}
          onClick={onOpenTradeCount}
        />
        <MetricCard
          area="capital"
          icon="wallet"
          title="رأس المال الابتدائي"
          value={capitalText}
          subtitle="نقطة الانطلاق"
          pressed={pressedControl === "capital"}
          onPressStart={() => triggerPress("capital")}
          onPressEnd={() => releasePress(false)}
          onClick={onOpenStartingCapital}
        />
        <MetricCard
          area="target"
          icon="flag"
          green
          title="الهدف النهائي"
          value={targetText}
          subtitle="خطة النهاية"
          pressed={pressedControl === "target"}
          onPressStart={() => triggerPress("target")}
          onPressEnd={() => releasePress(false)}
          onClick={onOpenTarget}
        />
        <MetricCard
          area="current"
          icon="layers"
          title="الرصيد الحالي"
          value={balanceText}
          subtitle={data.balanceSubtitle || "رصيد الحساب"}
          pressed={pressedControl === "current"}
          onPressStart={() => triggerPress("current")}
          onPressEnd={() => releasePress(false)}
          onClick={onOpenBalance}
        />
      </section>

      <button
        type="button"
        className={`hp-add-trade${pressedControl === "add" ? " is-pressed" : ""}`}
        onTouchStart={() => triggerPress("add")}
        onTouchEnd={() => releasePress(false)}
        onTouchCancel={() => releasePress(true)}
        onPointerDown={() => triggerPress("add")}
        onPointerUp={() => releasePress(false)}
        onPointerCancel={() => releasePress(true)}
        onClick={() => {
          releasePress(true);
          onAddTrade();
        }}
      >
        <span className="hp-add-arrow">
          <Icon name="chevron" size={20} />
        </span>
        <strong>{data.addTradeLabel || "إضافة صفقة جديدة"}</strong>
        <span className="hp-add-icon">
          <Icon name="plus" size={28} />
        </span>
      </button>

      {onAnnouncementClick ? (
        <button
          type="button"
          className={`hp-announcement${pressedControl === "announcement" ? " is-pressed" : ""}`}
          onTouchStart={() => triggerPress("announcement")}
          onTouchEnd={() => releasePress(false)}
          onTouchCancel={() => releasePress(true)}
          onPointerDown={() => triggerPress("announcement")}
          onPointerUp={() => releasePress(false)}
          onPointerCancel={() => releasePress(true)}
          onClick={() => {
            releasePress(true);
            onAnnouncementClick();
          }}
        >
          <span className="hp-announcement-icon">
            <Icon name="rocket" size={20} />
          </span>
          <span className="hp-announcement-text">{announcementText}</span>
        </button>
      ) : (
        <div className="hp-announcement">
          <span className="hp-announcement-icon">
            <Icon name="rocket" size={20} />
          </span>
          <span className="hp-announcement-text">{announcementText}</span>
        </div>
      )}

      <GoldWaves />
    </main>
  );
}

export interface SalimChallengeState {
  id?: string;
  userName?: string;
  initialCapitalCents: number;
  currentBalanceCents: number;
  targetBalanceCents: number;
  tradeCount: number;
  challengeStarted?: boolean;
}

export interface SalimUserState {
  id: number;
  username?: string;
  displayName?: string;
  role?: string;
  avatarUrl?: string | null;
  isGuest?: boolean;
  isRestrictedAdmin?: boolean;
}

export interface SalimTradeItem {
  id?: string;
  type?: string;
  [key: string]: any;
}

export interface SalimDashboardViewProps {
  challenge: SalimChallengeState;
  currentUser: SalimUserState | null;
  trades: SalimTradeItem[];
  notificationMessage?: string | null;
  isMainOwner?: boolean;
  onOpenSettings?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenPrivateChat?: () => void;
  onOpenAddTrade?: () => void;
  onStartChallengeClick?: () => void;
  onNewChallengeClick?: () => void;
  onAvatarUpdated?: (url: string) => void;
  onNavigate?: (tab: string) => void;
  resolveMediaSync?: (url?: string | null) => string | null;
  resolveMediaAsync?: (url?: string | null) => Promise<string | null>;
  uploadAvatarFn?: (userId: number, file: File) => Promise<string>;
}

/**
 * Adapter bridging the existing Salim Trading Challenge Tracker state & callbacks
 * to HomepageDesign without altering Firebase, Express, or trade calculations.
 */
export function SalimDashboardView({
  challenge,
  currentUser,
  trades,
  notificationMessage,
  isMainOwner = false,
  onOpenSettings,
  onOpenAdminPanel,
  onOpenPrivateChat,
  onOpenAddTrade,
  onStartChallengeClick,
  onNewChallengeClick,
  onAvatarUpdated,
  onNavigate,
  resolveMediaSync,
  resolveMediaAsync,
  uploadAvatarFn,
}: SalimDashboardViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const rawAvatar = currentUser?.avatarUrl || null;
  const [resolvedAvatarUrl, setResolvedAvatarUrl] = useState<string | undefined>(() => {
    if (!rawAvatar) return undefined;
    const sync = resolveMediaSync ? resolveMediaSync(rawAvatar) : rawAvatar;
    return sync || undefined;
  });

  useEffect(() => {
    let alive = true;
    if (!rawAvatar) {
      setResolvedAvatarUrl(undefined);
      return;
    }
    const sync = resolveMediaSync ? resolveMediaSync(rawAvatar) : rawAvatar;
    if (sync) {
      setResolvedAvatarUrl(sync);
      return;
    }
    if (resolveMediaAsync) {
      resolveMediaAsync(rawAvatar)
        .then((url) => {
          if (alive) setResolvedAvatarUrl(url || undefined);
        })
        .catch(() => {
          if (alive) setResolvedAvatarUrl(undefined);
        });
    } else {
      setResolvedAvatarUrl(rawAvatar);
    }
    return () => {
      alive = false;
    };
  }, [rawAvatar, resolveMediaSync, resolveMediaAsync]);

  const isGuest = Boolean(
    currentUser?.isGuest ||
      currentUser?.role === "guest" ||
      (currentUser?.id && currentUser.id > 9e6),
  );
  const isOwner = Boolean(currentUser?.role === "owner" || currentUser?.id === 1);

  const winTradeCount = useMemo(() => {
    if (Array.isArray(trades)) {
      return trades.filter((t) => t?.type === "WIN").length;
    }
    return Number(challenge?.tradeCount) || 0;
  }, [trades, challenge?.tradeCount]);

  const maxTrades = 150;
  const balance = (Number(challenge?.currentBalanceCents) || 0) / 100;
  const target = (Number(challenge?.targetBalanceCents) || 0) / 100;
  const startingCapital = (Number(challenge?.initialCapitalCents) || 0) / 100;
  const nextTradeNumber = (Number(challenge?.tradeCount) || winTradeCount) + 1;
  const targetReached =
    Number(challenge?.targetBalanceCents || 0) > 0 &&
    Number(challenge?.currentBalanceCents || 0) >= Number(challenge?.targetBalanceCents || 0);

  const addTradeLabel = useMemo(() => {
    if (!challenge?.challengeStarted) {
      return `بدء الرحلة برأس مال ${formatMoney(startingCapital, "USD")}`;
    }
    if (winTradeCount >= maxTrades) {
      return "🎉 تم إكمال جميع محطات الرحلة الـ 150 بنجاح!";
    }
    return `إضافة صفقة جديدة (الصفقة #${nextTradeNumber})`;
  }, [challenge?.challengeStarted, startingCapital, winTradeCount, nextTradeNumber]);

  const announcement = useMemo(() => {
    if (notificationMessage) return notificationMessage;
    if (!challenge?.challengeStarted) {
      return "الرحلة غير مفعلة حالياً. اضغط على الزر أعلاه لبدء رحلة الـ 150 صفقة!";
    }
    if (winTradeCount >= maxTrades) {
      return "ابدأ رحلة جديدة (سوف يتم تجديد 150 محطة تداول)";
    }
    if (targetReached) {
      return "🎯 تم الوصول إلى الهدف النهائي بنجاح! يمكنك الاستمرار حتى المحطة الـ150.";
    }
    return "ابدأ رحلة جديدة (سوف يتم تجديد 150 محطة تداول)";
  }, [notificationMessage, challenge?.challengeStarted, winTradeCount, targetReached]);

  const balanceSubtitle =
    Number(challenge?.tradeCount || 0) === 0 ? "قبل البدء" : "رصيد الحساب";

  const homepageData: HomepageDesignData = useMemo(
    () => ({
      displayName: challenge?.userName || currentUser?.displayName || "المتداول",
      username: currentUser?.username || (isOwner ? "Salim • القائد" : "الحساب الشخصي"),
      avatarUrl: resolvedAvatarUrl || "/app-icon.png",
      balance,
      target,
      startingCapital,
      tradeCount: winTradeCount,
      maxTrades,
      balanceSubtitle,
      addTradeLabel,
      announcement,
      currency: "USD",
    }),
    [
      challenge?.userName,
      currentUser?.displayName,
      currentUser?.username,
      isOwner,
      resolvedAvatarUrl,
      balance,
      target,
      startingCapital,
      winTradeCount,
      balanceSubtitle,
      addTradeLabel,
      announcement,
    ],
  );

  const handleAvatarFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file || !currentUser || !uploadAvatarFn || isGuest) return;
    try {
      const uploadedUrl = await uploadAvatarFn(currentUser.id, file);
      if (uploadedUrl) {
        onAvatarUpdated?.(uploadedUrl);
      }
    } catch {}
  };

  const handleAddTrade = () => {
    if (isGuest) return;
    if (!challenge?.challengeStarted) {
      onStartChallengeClick?.();
      return;
    }
    if (winTradeCount >= maxTrades) {
      onNewChallengeClick?.();
      return;
    }
    onOpenAddTrade?.();
  };

  const goToTab = (tab: string) => {
    setQuickMenuOpen(false);
    if (isGuest) return;
    onNavigate?.(tab);
  };

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarFileChange}
        accept="image/*"
        className="hidden"
      />

      <HomepageDesign
        data={homepageData}
        onAddTrade={handleAddTrade}
        onOpenSettings={() => onOpenSettings?.()}
        onOpenProfile={() => {
          if (!isGuest) setQuickMenuOpen(true);
        }}
        onChangeAvatar={() => {
          if (!isGuest) fileInputRef.current?.click();
        }}
        onOpenTradeCount={() => goToTab("history")}
        onOpenStartingCapital={() => {
          if (isGuest) return;
          if (challenge?.challengeStarted) {
            onNewChallengeClick?.();
          } else {
            onOpenSettings?.();
          }
        }}
        onOpenTarget={() => goToTab("roadmap")}
        onOpenBalance={() => goToTab("roadmap")}
        onAnnouncementClick={
          !isGuest && challenge?.challengeStarted && onNewChallengeClick
            ? () => onNewChallengeClick()
            : !isGuest && !challenge?.challengeStarted && onStartChallengeClick
              ? () => onStartChallengeClick()
              : undefined
        }
        active={!isGuest && !quickMenuOpen}
      />

      {quickMenuOpen && !isGuest && (
        <div
          className="hp-quick-menu-backdrop"
          onClick={() => setQuickMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="التنقل السريع"
        >
          <div className="hp-quick-menu-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="hp-quick-menu-header">
              <div>
                <div className="hp-quick-menu-title">{homepageData.displayName}</div>
                <div className="hp-quick-menu-sub">
                  @{currentUser?.username || "user"} {isOwner ? "• 👑 القائد" : ""}
                </div>
              </div>
              <button
                type="button"
                className="hp-quick-menu-close"
                onClick={() => setQuickMenuOpen(false)}
                aria-label="إغلاق"
              >
                ✕
              </button>
            </div>

            <div className="hp-quick-menu-grid">
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => goToTab("channels")}
              >
                القنوات
              </button>
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => goToTab("roadmap")}
              >
                المحطات
              </button>
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => goToTab("history")}
              >
                سجل الصفقات
              </button>
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => {
                  setQuickMenuOpen(false);
                  onOpenPrivateChat?.();
                }}
              >
                محادثة خاصة
              </button>
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => {
                  setQuickMenuOpen(false);
                  onOpenSettings?.();
                }}
              >
                الإعدادات
              </button>
              <button
                type="button"
                className="hp-quick-menu-btn"
                onClick={() => {
                  setQuickMenuOpen(false);
                  fileInputRef.current?.click();
                }}
              >
                تغيير الصورة الشخصية
              </button>
              {isOwner && onOpenAdminPanel && (
                <button
                  type="button"
                  className="hp-quick-menu-btn"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    onOpenAdminPanel();
                  }}
                >
                  لوحة التحكم
                </button>
              )}
              {isMainOwner && (
                <button
                  type="button"
                  className="hp-quick-menu-btn"
                  onClick={() => goToTab("ai_assistant")}
                >
                  المساعد الذكي
                </button>
              )}
              {challenge?.challengeStarted && onNewChallengeClick && (
                <button
                  type="button"
                  className="hp-quick-menu-btn hp-quick-menu-btn--accent"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    onNewChallengeClick();
                  }}
                >
                  ابدأ رحلة جديدة (سوف يتم تجديد 150 محطة تداول)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

if (typeof window !== "undefined") {
  (window as any).SalimHomepageDesign = HomepageDesign;
  (window as any).SalimDashboardView = SalimDashboardView;
  try {
    window.dispatchEvent(new CustomEvent("salim_homepage_ready"));
  } catch {}
}
