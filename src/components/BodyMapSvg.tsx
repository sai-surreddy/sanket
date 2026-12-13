"use client";

import React from "react";
import { Activity, Bone, Brain, HeartPulse, Sparkles } from "lucide-react";
import type { BodyZone } from "@/lib/types";

interface BodyMapSvgProps {
  selectedZone: BodyZone;
  onSelectZone: (zone: BodyZone) => void;
  zoneLabels: Record<BodyZone, string>;
}

const ZONE_ICONS: Record<BodyZone, React.ReactNode> = {
  head: <Brain className="h-4 w-4" />,
  chest: <HeartPulse className="h-4 w-4" />,
  stomach: <Activity className="h-4 w-4" />,
  joints: <Bone className="h-4 w-4" />,
  general: <Sparkles className="h-4 w-4" />,
};

export function BodyMapSvg({
  selectedZone,
  onSelectZone,
  zoneLabels,
}: BodyMapSvgProps) {
  const isSelected = (zone: BodyZone) => selectedZone === zone;

  return (
    <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-[#E4DCCF] bg-gradient-to-br from-[#FFFFFF] via-[#FCF9F4] to-[#F4ECE0] p-4 shadow-xs sm:grid-cols-12">
      {/* Sculptural Anatomical SVG */}
      <div className="relative flex items-center justify-center sm:col-span-7">
        <div className="pointer-events-none absolute inset-4 rounded-full bg-radial from-[#D95D39]/8 via-transparent to-transparent" />
        <svg
          viewBox="0 0 260 355"
          className="relative z-10 h-[215px] w-auto select-none sm:h-[235px]"
          role="img"
          aria-label="Interactive Anatomical Body Map"
        >
          <defs>
            <radialGradient id="activeGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#D95D39" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#D95D39" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bodyFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F1EAE0" />
              <stop offset="100%" stopColor="#E4D9C8" />
            </linearGradient>
          </defs>

          {/* Calm Anatomical Silhouette */}
          <g
            fill="url(#bodyFill)"
            stroke="#C2B49F"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {/* Neck */}
            <path d="M118 70 L118 90 C118 94 142 94 142 90 L142 70 Z" />
            {/* Torso with natural shoulders and waist */}
            <path d="M78 98 C86 88 174 88 182 98 L190 148 C191 158 182 172 178 188 L175 218 C173 226 87 226 85 218 L82 188 C78 172 69 158 70 148 Z" />
            {/* Left Arm */}
            <path d="M77 98 C61 104 51 128 43 176 C41 190 54 195 60 181 L73 136" />
            {/* Right Arm */}
            <path d="M183 98 C199 104 209 128 217 176 C219 190 206 195 200 181 L187 136" />
            {/* Left Leg */}
            <path d="M89 221 L82 325 C81 339 103 341 105 326 L121 236" />
            {/* Right Leg */}
            <path d="M171 221 L178 325 C179 339 157 341 155 326 L139 236" />
          </g>

          {/* Subtle anatomical ribcage & midline detail */}
          <g stroke="#CBBFA9" strokeWidth="1" fill="none" opacity="0.75">
            <line x1="130" y1="95" x2="130" y2="215" strokeDasharray="3 3" />
            <path d="M104 112 Q130 105 156 112" />
            <path d="M100 128 Q130 120 160 128" />
            <path d="M102 144 Q130 137 158 144" />
          </g>

          {/* HEAD HOTSPOT */}
          <g
            onClick={() => onSelectZone("head")}
            className="cursor-pointer transition-transform duration-200 hover:scale-[1.03]"
            style={{ transformOrigin: "130px 46px" }}
          >
            {isSelected("head") && (
              <circle cx="130" cy="46" r="44" fill="url(#activeGlow)" />
            )}
            <circle
              cx="130"
              cy="46"
              r="28"
              fill={isSelected("head") ? "#D95D39" : "#FAF7F2"}
              stroke={isSelected("head") ? "#9C3719" : "#8B8070"}
              strokeWidth={isSelected("head") ? 2.5 : 1.6}
            />
            {isSelected("head") && (
              <circle
                cx="130"
                cy="46"
                r="34"
                fill="none"
                stroke="#D95D39"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}
            <text
              x="130"
              y="50"
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              letterSpacing="0.06em"
              fill={isSelected("head") ? "#FFFFFF" : "#2D3C36"}
            >
              HEAD
            </text>
          </g>

          {/* CHEST HOTSPOT */}
          <g
            onClick={() => onSelectZone("chest")}
            className="cursor-pointer transition-transform duration-200 hover:scale-[1.03]"
            style={{ transformOrigin: "130px 124px" }}
          >
            {isSelected("chest") && (
              <circle cx="130" cy="124" r="54" fill="url(#activeGlow)" />
            )}
            <rect
              x="90"
              y="98"
              width="80"
              height="50"
              rx="17"
              fill={isSelected("chest") ? "#D95D39" : "#FAF7F2"}
              fillOpacity={isSelected("chest") ? 0.94 : 0.9}
              stroke={isSelected("chest") ? "#9C3719" : "#8B8070"}
              strokeWidth={isSelected("chest") ? 2.5 : 1.6}
            />
            {isSelected("chest") && (
              <rect
                x="84"
                y="92"
                width="92"
                height="62"
                rx="21"
                fill="none"
                stroke="#D95D39"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}
            <text
              x="130"
              y="127"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              letterSpacing="0.06em"
              fill={isSelected("chest") ? "#FFFFFF" : "#2D3C36"}
            >
              CHEST
            </text>
          </g>

          {/* STOMACH HOTSPOT */}
          <g
            onClick={() => onSelectZone("stomach")}
            className="cursor-pointer transition-transform duration-200 hover:scale-[1.03]"
            style={{ transformOrigin: "130px 182px" }}
          >
            {isSelected("stomach") && (
              <circle cx="130" cy="182" r="52" fill="url(#activeGlow)" />
            )}
            <rect
              x="93"
              y="156"
              width="74"
              height="50"
              rx="17"
              fill={isSelected("stomach") ? "#D95D39" : "#FAF7F2"}
              fillOpacity={isSelected("stomach") ? 0.94 : 0.9}
              stroke={isSelected("stomach") ? "#9C3719" : "#8B8070"}
              strokeWidth={isSelected("stomach") ? 2.5 : 1.6}
            />
            {isSelected("stomach") && (
              <rect
                x="87"
                y="150"
                width="86"
                height="62"
                rx="21"
                fill="none"
                stroke="#D95D39"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}
            <text
              x="130"
              y="185"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              letterSpacing="0.05em"
              fill={isSelected("stomach") ? "#FFFFFF" : "#2D3C36"}
            >
              STOMACH
            </text>
          </g>

          {/* JOINTS HOTSPOTS */}
          <g
            onClick={() => onSelectZone("joints")}
            className="cursor-pointer"
          >
            {[
              { cx: 52, cy: 175 },
              { cx: 208, cy: 175 },
              { cx: 95, cy: 274 },
              { cx: 165, cy: 274 },
            ].map((pt, idx) => (
              <g key={idx}>
                {isSelected("joints") && (
                  <circle cx={pt.cx} cy={pt.cy} r="22" fill="url(#activeGlow)" />
                )}
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r="13"
                  fill={isSelected("joints") ? "#D95D39" : "#FAF7F2"}
                  stroke={isSelected("joints") ? "#9C3719" : "#8B8070"}
                  strokeWidth={isSelected("joints") ? 2.4 : 1.6}
                />
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r="4"
                  fill={isSelected("joints") ? "#FFFFFF" : "#D95D39"}
                />
              </g>
            ))}
          </g>
        </svg>
      </div>

      {/* Tactile Zone Selector Cards */}
      <div className="flex flex-col gap-2 sm:col-span-5">
        <span className="font-clinical-mono text-[10px] font-semibold tracking-wider text-[#5A6560] uppercase">
          Tap Symptom Region
        </span>
        {(["head", "chest", "stomach", "joints", "general"] as BodyZone[]).map(
          (zone) => {
            const active = selectedZone === zone;
            return (
              <button
                key={zone}
                type="button"
                onClick={() => onSelectZone(zone)}
                className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                  active
                    ? "border-[#D95D39] bg-[#D95D39] text-white shadow-sm"
                    : "border-[#E4DCCF] bg-white text-[#14241F] hover:border-[#C9B9A3] hover:bg-[#FAF7F2]"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#FAF7F2] text-[#D95D39] group-hover:bg-[#F2EAE0]"
                  }`}
                >
                  {ZONE_ICONS[zone]}
                </span>
                <span className="truncate">{zoneLabels[zone]}</span>
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}
