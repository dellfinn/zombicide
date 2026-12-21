import React, { useId } from "react";

export type PortraitVariant = "clovis" | "nelly" | "samson" | "ann" | "baldric" | "silas";

const tones = {
  clovis: {
    sky: "#453236",
    light: "#cbb09a",
    dark: "#21181c",
    cloth: "#763945",
    trim: "#e2aa75",
    skin: "#cc9475",
    shadow: "#875547",
    hair: "#533127",
    steel: "#8d9a9d",
  },
  nelly: {
    sky: "#554638",
    light: "#c4a881",
    dark: "#231b19",
    cloth: "#603b2d",
    trim: "#f1d7ae",
    skin: "#d9a281",
    shadow: "#9e6550",
    hair: "#a74c2e",
    steel: "#cebea1",
  },
  samson: {
    sky: "#4d473c",
    light: "#c6b485",
    dark: "#1f201d",
    cloth: "#544632",
    trim: "#d2b277",
    skin: "#bf8970",
    shadow: "#845346",
    hair: "#bdb3a5",
    steel: "#838c88",
  },
  ann: {
    sky: "#36424e",
    light: "#b7bbaf",
    dark: "#171c26",
    cloth: "#36404e",
    trim: "#e9d7aa",
    skin: "#bd8c77",
    shadow: "#79544c",
    hair: "#332d2c",
    steel: "#8e989c",
  },
  baldric: {
    sky: "#49524c",
    light: "#bebaa1",
    dark: "#202521",
    cloth: "#3c4947",
    trim: "#c9c1a9",
    skin: "#c3977c",
    shadow: "#825d4e",
    hair: "#d4c9b2",
    steel: "#788683",
  },
  silas: {
    sky: "#5c4c32",
    light: "#d1b888",
    dark: "#261e19",
    cloth: "#6e572f",
    trim: "#e4c695",
    skin: "#d7a380",
    shadow: "#946046",
    hair: "#a65b39",
    steel: "#a68c62",
  },
} as const;

/** Original illustrated busts: costumes and palettes nod to the team's
 * character references; no artwork is embedded or traced. */
export default function Portrait({
  ranger = false,
  variant,
}: {
  ranger?: boolean;
  variant?: PortraitVariant;
}) {
  const id = useId();
  const hero = variant ?? (ranger ? "nelly" : "clovis");
  const p = tones[hero];
  const knight = hero === "clovis",
    scout = hero === "nelly",
    smith = hero === "samson",
    hood = hero === "ann";
  const wizard = hero === "baldric",
    elf = hero === "silas";
  return (
    <svg viewBox="0 0 160 160" aria-hidden="true" className={`portrait portrait-${hero}`}>
      <defs>
        <radialGradient id={`${id}sky`} cx=".42" cy=".24" r=".83">
          <stop stopColor={p.light} stopOpacity=".88" />
          <stop offset=".54" stopColor={p.sky} />
          <stop offset="1" stopColor={p.dark} />
        </radialGradient>
        <linearGradient id={`${id}skin`} x2=".8" y2="1">
          <stop stopColor={p.trim} />
          <stop offset=".53" stopColor={p.skin} />
          <stop offset="1" stopColor={p.shadow} />
        </linearGradient>
        <linearGradient id={`${id}plate`} x2=".7" y2="1">
          <stop stopColor="#d4d4c8" />
          <stop offset=".26" stopColor={p.steel} />
          <stop offset=".8" stopColor="#293035" />
          <stop offset="1" stopColor="#161a1e" />
        </linearGradient>
        <clipPath id={`${id}medallion`}>
          <circle cx="80" cy="80" r="77" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}medallion)`}>
        <circle cx="80" cy="80" r="78" fill={`url(#${id}sky)`} />
        <path
          d="M-8 115Q34 98 37 40Q48 16 74 9M164 112Q126 95 124 44Q120 18 98 9M24 127Q38 85 35 64M137 129Q120 101 125 66"
          fill="none"
          stroke="#ffebc8"
          strokeWidth=".8"
          opacity=".2"
        />
        {(scout || hood || elf) && (
          <path
            d={
              hood
                ? "M42 102Q44 80 40 67Q40 34 58 23Q76 14 96 21Q119 32 119 73L126 112 110 133H48Z"
                : "M45 122Q54 105 48 93Q34 101 36 116Q23 106 32 81Q31 67 40 51Q36 29 62 23Q83 15 102 27Q114 35 114 54Q121 73 113 83Q127 94 117 120L101 129Z"
            }
            fill={hood ? p.cloth : p.hair}
            stroke={p.dark}
            strokeWidth="2"
          />
        )}
        <path
          d="M5 161Q12 132 32 118L54 106 65 103 95 101 110 106 129 115Q146 124 157 160Z"
          fill={p.cloth}
          stroke={p.dark}
          strokeWidth="2"
        />
        <path
          d="M12 158Q24 125 55 112L64 121 58 157ZM146 156Q137 131 107 112L96 123 112 157Z"
          fill={p.trim}
          opacity={scout ? 0.8 : 0.18}
        />
        <path d="M66 86L64 108 51 116Q76 135 107 113L94 103 93 87Z" fill={p.shadow} />
        <path d="M68 96L69 107Q81 117 93 105L90 90Z" fill={p.skin} />
        {(smith || wizard) && (
          <path
            d="M48 61Q40 54 48 41Q43 36 52 28L57 38Q64 24 72 23L70 30Q92 23 106 35Q111 39 110 53L115 66L109 90 61 99 48 80Z"
            fill={p.hair}
          />
        )}
        <path
          d="M52 62Q52 47 59 38Q68 29 85 31Q104 35 107 54L104 70Q104 85 94 96L84 101Q75 104 63 94Q53 86 52 73Z"
          fill={`url(#${id}skin)`}
          stroke={p.shadow}
          strokeWidth="1.2"
        />
        <path
          d="M53 65Q43 61 46 72Q47 79 54 79M104 65Q113 61 110 72Q109 78 103 79"
          fill={p.skin}
          stroke={p.shadow}
          strokeWidth="1"
        />
        {knight && (
          <path
            d="M50 70Q40 59 46 46Q43 34 56 28Q61 18 77 23Q93 16 106 34Q114 43 110 64L102 59Q100 47 96 40Q86 46 75 40Q65 46 57 48L55 66Z"
            fill={p.hair}
            stroke={p.dark}
            strokeWidth="1.4"
          />
        )}
        {(scout || elf) && (
          <path
            d="M47 82Q41 70 44 52Q45 36 58 29Q79 19 99 32Q109 39 112 60L104 61Q91 53 87 40Q77 52 59 51Q48 68 47 82Z"
            fill={p.hair}
          />
        )}
        {elf && (
          <>
            <path
              d="M54 66L38 56Q40 70 55 78ZM103 65L120 55Q119 68 103 76Z"
              fill={p.skin}
              stroke={p.shadow}
              strokeWidth="1.2"
            />
            <path
              d="M50 54Q66 37 89 39M51 47Q71 29 91 35"
              fill="none"
              stroke={p.trim}
              strokeWidth="1.2"
              opacity=".7"
            />
          </>
        )}
        {hood && (
          <>
            <path
              d="M51 85Q44 71 45 56Q44 30 64 22Q82 17 95 24Q111 37 111 61L107 79 103 75 102 52Q100 36 86 33Q66 31 57 44L54 73Z"
              fill={p.cloth}
              stroke="#788597"
              strokeWidth="1.3"
            />
            <path
              d="M54 72Q51 52 57 40Q69 27 84 31Q102 34 104 53L104 67 101 58 99 47Q86 36 69 42Q61 49 58 68Z"
              fill={p.trim}
              opacity=".91"
            />
          </>
        )}
        <path
          d="M58 63Q64 59 72 63M86 63Q94 58 100 62"
          fill="none"
          stroke={p.shadow}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M60 68Q66 66 72 69M87 69Q93 66 99 67"
          fill="none"
          stroke={p.dark}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="67" cy="68.5" r="1.6" fill={p.dark} />
        <circle cx="94" cy="68" r="1.6" fill={p.dark} />
        <path
          d="M80 66L77 78Q80 81 86 77M74 86Q81 83 89 86M76 89Q81 92 87 89"
          fill="none"
          stroke={p.shadow}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {knight && (
          <path
            d="M58 79Q64 87 74 91Q81 95 88 91L101 82Q98 98 87 101Q75 106 64 95Z"
            fill={p.hair}
            opacity=".56"
          />
        )}
        {(smith || wizard) && (
          <path
            d="M50 70Q58 80 77 80Q81 83 79 88Q88 79 106 74Q106 99 99 107L94 105Q94 116 85 125L81 118 77 129 68 117 63 115 63 107Q52 102 50 70Z"
            fill={p.hair}
            stroke={p.shadow}
            strokeWidth="1.2"
          />
        )}
        {(smith || wizard) && (
          <path
            d="M57 80Q57 103 73 115M96 90Q94 104 85 115M65 83Q69 88 75 90M87 88Q94 83 100 81"
            fill="none"
            stroke="#efe4ce"
            opacity=".58"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        )}
        {(knight || smith || hood) && (
          <>
            <path
              d="M18 139Q25 126 43 121L54 127 48 145 26 154ZM141 140Q133 125 116 121L105 127 111 145 132 154Z"
              fill={`url(#${id}plate)`}
              stroke={p.dark}
              strokeWidth="2"
            />
            <path
              d="M20 143Q31 132 50 131M26 149Q35 142 48 139M111 132Q129 132 138 144M113 139Q127 141 133 148"
              stroke={p.trim}
              strokeWidth="1.2"
              opacity=".7"
              fill="none"
            />
          </>
        )}
        {knight && (
          <path
            d="M31 122L54 105 68 113 56 136 36 127 26 134ZM130 122L109 105 93 114 104 134 122 127 135 135Z"
            fill={p.cloth}
            stroke="#a26061"
            strokeWidth="1.4"
          />
        )}
        {(scout || elf) && (
          <>
            <path
              d="M51 114Q66 126 72 132L66 143 51 135 40 125ZM106 114Q96 127 86 133L97 143 111 135 121 125Z"
              fill={p.trim}
              opacity=".88"
            />
            <path
              d="M54 127L65 138 108 156H93L52 138Z"
              fill="#45302a"
              stroke="#a47057"
              strokeWidth="1.3"
            />
          </>
        )}
        {wizard && (
          <path
            d="M39 123L51 108 64 112 79 127 99 111 114 110 125 126 106 119 80 142 53 125Z"
            fill="#54615a"
            stroke="#9a9d84"
            strokeWidth="1.5"
          />
        )}
        {hood && (
          <path
            d="M46 116L56 103 79 114 103 103 113 118 96 129 80 123 65 130Z"
            fill={p.trim}
            stroke="#918371"
            strokeWidth="1.3"
          />
        )}
        <path d="M80 131L86 137 80 143 74 137Z" fill={p.trim} opacity=".9" />
      </g>
      <circle cx="80" cy="80" r="77" fill="none" stroke={p.trim} strokeWidth="1.6" opacity=".86" />
      <circle cx="80" cy="80" r="79" fill="none" stroke={p.dark} strokeWidth="2" />
    </svg>
  );
}
