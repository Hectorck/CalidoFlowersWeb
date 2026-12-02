"use client";

import React from "react";

const PETALS = Array.from({ length: 8 }, (_, i) => i * 45);
const INNER_PETALS = Array.from({ length: 6 }, (_, i) => i * 60 + 30);

const FALLING = [
  { left: "8%", delay: "0s", dur: "5.5s", color: "#f4b6c2", size: 10 },
  { left: "24%", delay: "1.4s", dur: "6.5s", color: "#f7dc8a", size: 8 },
  { left: "46%", delay: "0.6s", dur: "6s", color: "#f4b6c2", size: 12 },
  { left: "68%", delay: "2.2s", dur: "5.8s", color: "#b9d1b0", size: 9 },
  { left: "86%", delay: "0.9s", dur: "6.8s", color: "#f7dc8a", size: 10 },
];

export function Loading3DIcon() {
  return (
    <div className="relative flex flex-col items-center justify-center py-12 select-none overflow-hidden">
      <style>{`
        @keyframes cf-bloom {
          0%   { transform: rotate(var(--a)) scale(0); opacity: 0; }
          35%  { transform: rotate(var(--a)) scale(1); opacity: 1; }
          75%  { transform: rotate(var(--a)) scale(1); opacity: 1; }
          100% { transform: rotate(calc(var(--a) + 14deg)) scale(0.2); opacity: 0; }
        }
        @keyframes cf-spin-slow {
          to { transform: rotate(360deg); }
        }
        @keyframes cf-center {
          0%, 100% { transform: scale(0.9); }
          50%      { transform: scale(1.12); }
        }
        @keyframes cf-sway-l {
          0%, 100% { transform: rotate(-6deg); }
          50%      { transform: rotate(6deg); }
        }
        @keyframes cf-sway-r {
          0%, 100% { transform: rotate(6deg); }
          50%      { transform: rotate(-6deg); }
        }
        @keyframes cf-blob {
          0%, 100% { transform: translate(0, 0) scale(1); border-radius: 58% 42% 55% 45% / 50% 55% 45% 50%; }
          50%      { transform: translate(6px, -8px) scale(1.12); border-radius: 45% 55% 42% 58% / 55% 45% 55% 45%; }
        }
        @keyframes cf-fall {
          0%   { transform: translateY(-30px) translateX(0) rotate(0deg); opacity: 0; }
          15%  { opacity: 0.9; }
          50%  { transform: translateY(110px) translateX(14px) rotate(160deg); }
          100% { transform: translateY(240px) translateX(-10px) rotate(320deg); opacity: 0; }
        }
        @keyframes cf-dot {
          0%, 80%, 100% { transform: translateY(0) scale(0.7); opacity: 0.5; }
          40%           { transform: translateY(-6px) scale(1.15); opacity: 1; }
        }
        @keyframes cf-shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .cf-petal {
          transform-origin: 100px 100px;
          transform-box: view-box;
          animation: cf-bloom 4.2s ease-in-out infinite;
        }
        .cf-name {
          background: linear-gradient(90deg, #3a332e 0%, #3a332e 40%, #d9899b 50%, #3a332e 60%, #3a332e 100%);
          background-size: 200% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: cf-shimmer 4s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cf-anim, .cf-petal, .cf-name { animation: none !important; }
          .cf-petal { transform: rotate(var(--a)); opacity: 1; }
        }
      `}</style>

      {/* Pétalos cayendo de fondo */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-full" aria-hidden>
        {FALLING.map((f, i) => (
          <span
            key={i}
            className="cf-anim absolute top-0 block"
            style={{
              left: f.left,
              width: f.size,
              height: f.size * 1.5,
              background: f.color,
              borderRadius: "70% 30% 70% 30% / 60% 40% 60% 40%",
              opacity: 0,
              animation: `cf-fall ${f.dur} ease-in-out ${f.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* CONTENEDOR */}
      <div className="relative w-44 h-44 flex items-center justify-center">
        {/* Manchas de acuarela */}
        <div
          className="cf-anim absolute -left-3 top-2 w-24 h-24 blur-2xl"
          style={{
            background: "#f4b6c2",
            opacity: 0.55,
            animation: "cf-blob 7s ease-in-out infinite",
          }}
        />
        <div
          className="cf-anim absolute -right-3 top-6 w-24 h-24 blur-2xl"
          style={{
            background: "#f7dc8a",
            opacity: 0.55,
            animation: "cf-blob 8s ease-in-out -2s infinite",
          }}
        />
        <div
          className="cf-anim absolute left-8 -bottom-3 w-28 h-24 blur-2xl"
          style={{
            background: "#b9d1b0",
            opacity: 0.6,
            animation: "cf-blob 9s ease-in-out -4s infinite",
          }}
        />

        {/* Hojas */}
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full"
          aria-hidden
        >
          <g
            className="cf-anim"
            style={{
              transformOrigin: "100px 190px",
              transformBox: "view-box",
              animation: "cf-sway-l 3.6s ease-in-out infinite",
            }}
          >
            <path
              d="M100 190 C70 170 52 150 46 122 C74 128 94 148 100 190Z"
              fill="#a8c3a0"
              opacity="0.9"
            />
          </g>
          <g
            className="cf-anim"
            style={{
              transformOrigin: "100px 190px",
              transformBox: "view-box",
              animation: "cf-sway-r 3.6s ease-in-out infinite",
            }}
          >
            <path
              d="M100 190 C130 170 148 150 154 122 C126 128 106 148 100 190Z"
              fill="#b9d1b0"
              opacity="0.9"
            />
          </g>
        </svg>

        {/* Flor */}
        <svg
          viewBox="0 0 200 200"
          className="cf-anim relative w-36 h-36 drop-shadow-[0_6px_14px_rgba(217,137,155,0.35)]"
          style={{
            transformOrigin: "50% 50%",
            animation: "cf-spin-slow 24s linear infinite",
          }}
          aria-hidden
        >
          <defs>
            <radialGradient id="cf-petal-outer" cx="50%" cy="85%" r="90%">
              <stop offset="0%" stopColor="#f9cfd8" />
              <stop offset="60%" stopColor="#f4b6c2" />
              <stop offset="100%" stopColor="#e99fb0" />
            </radialGradient>
            <radialGradient id="cf-petal-inner" cx="50%" cy="85%" r="90%">
              <stop offset="0%" stopColor="#fff1d0" />
              <stop offset="100%" stopColor="#f7dc8a" />
            </radialGradient>
            <radialGradient id="cf-core" cx="40%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#fff3b8" />
              <stop offset="100%" stopColor="#f2c94c" />
            </radialGradient>
          </defs>

          {/* Pétalos exteriores (rosa) */}
          {PETALS.map((a, i) => (
            <g
              key={`o-${a}`}
              className="cf-petal"
              style={
                {
                  "--a": `${a}deg`,
                  animationDelay: `${i * 0.18}s`,
                } as React.CSSProperties
              }
            >
              <ellipse
                cx="100"
                cy="56"
                rx="17"
                ry="36"
                fill="url(#cf-petal-outer)"
                opacity="0.92"
              />
              <path
                d="M100 24 Q100 56 100 86"
                stroke="#e99fb0"
                strokeWidth="1"
                strokeLinecap="round"
                opacity="0.5"
                fill="none"
              />
            </g>
          ))}

          {/* Pétalos interiores (amarillo) */}
          {INNER_PETALS.map((a, i) => (
            <g
              key={`i-${a}`}
              className="cf-petal"
              style={
                {
                  "--a": `${a}deg`,
                  animationDelay: `${0.7 + i * 0.18}s`,
                } as React.CSSProperties
              }
            >
              <ellipse
                cx="100"
                cy="72"
                rx="11"
                ry="22"
                fill="url(#cf-petal-inner)"
                opacity="0.95"
              />
            </g>
          ))}

          {/* Centro */}
          <g
            className="cf-anim"
            style={{
              transformOrigin: "100px 100px",
              transformBox: "view-box",
              animation: "cf-center 2.1s ease-in-out infinite",
            }}
          >
            <circle cx="100" cy="100" r="13" fill="url(#cf-core)" />
            <circle cx="96" cy="96" r="3" fill="#fff8d6" opacity="0.8" />
            <circle cx="104" cy="104" r="1.6" fill="#e0a92e" opacity="0.7" />
            <circle cx="105" cy="95" r="1.4" fill="#e0a92e" opacity="0.7" />
            <circle cx="95" cy="105" r="1.4" fill="#e0a92e" opacity="0.7" />
          </g>
        </svg>
      </div>

      {/* Texto */}
      <div className="mt-7 flex flex-col items-center">
        <span
          className="cf-name text-2xl sm:text-3xl italic"
          style={{
            fontFamily: "var(--font-display, 'Playfair Display', Georgia, serif)",
            letterSpacing: "0.02em",
          }}
        >
          Cálido Flowers
        </span>

        <span
          className="mt-1 text-[10px] font-semibold uppercase"
          style={{
            letterSpacing: "0.38em",
            color: "var(--text, #3a332e)",
            opacity: 0.6,
          }}
        >
          Floral &amp; Gift Studio
        </span>

        {/* Puntos: rosa, amarillo, salvia */}
        <div className="flex gap-2 mt-4 items-center" aria-label="Cargando">
          {["#f4b6c2", "#f2c94c", "#a8c3a0"].map((c, i) => (
            <span
              key={c}
              className="cf-anim block w-2 h-2 rounded-full"
              style={{
                background: c,
                animation: `cf-dot 1.3s ease-in-out ${i * 0.18}s infinite`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}