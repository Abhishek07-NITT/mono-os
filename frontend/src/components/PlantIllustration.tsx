import { memo } from 'react';
import { getSpeciesById } from '../data/forests';

interface PlantIllustrationProps {
  type: string;
  size?: number;
  /** 0 = seed, 1 = fully grown tree */
  growth?: number;
  /** Focus duration in minutes (1..90): scales visual size and botanical ornamentation */
  durationMinutes?: number;
  showGround?: boolean;
}

/**
 * Editorial monochrome botanical SVG illustrations for all MONO Forest species.
 * Both size and ornamental beauty scale proportionally with focus duration (1m..90m).
 */
export const PlantIllustration = memo(function PlantIllustration({
  type,
  size = 64,
  growth = 1,
  durationMinutes = 45,
  showGround = true,
}: PlantIllustrationProps) {
  const species = getSpeciesById(type);
  const g = Math.max(0, Math.min(1, growth));
  const clampedMins = Math.max(1, Math.min(90, durationMinutes));
  // Size scales smoothly from 0.56 (1m) up to 1.08 (90m)
  const durationScale = 0.56 + ((clampedMins - 1) / 89) * 0.52;
  const scale = (0.42 + g * 0.58) * durationScale;
  const tier =
    clampedMins <= 15
      ? 1
      : clampedMins <= 30
        ? 2
        : clampedMins <= 55
          ? 3
          : clampedMins <= 75
            ? 4
            : 5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {showGround && (
        <g>
          <ellipse
            cx="48"
            cy="84"
            rx={14 + tier * 2.4}
            ry={2.8 + tier * 0.45}
            fill="currentColor"
            fillOpacity={0.1 + tier * 0.025}
          />
          {tier >= 4 && g > 0.6 && (
            <ellipse
              cx="48"
              cy="84"
              rx={20 + tier * 2.2}
              ry={4.2 + tier * 0.5}
              fill="none"
              stroke="currentColor"
              strokeWidth="0.8"
              strokeOpacity="0.22"
              strokeDasharray="2 3"
            />
          )}
        </g>
      )}

      {/* Subtle botanical aura & floating motes for deep-focus trees (56m–90m) */}
      {tier >= 4 && g > 0.7 && (
        <g fill="currentColor" stroke="currentColor">
          <circle cx="20" cy="26" r={tier === 5 ? 1.6 : 1.1} fillOpacity="0.55" stroke="none" />
          <circle cx="76" cy="22" r={tier === 5 ? 1.8 : 1.2} fillOpacity="0.5" stroke="none" />
          <circle cx="79" cy="46" r="1.1" fillOpacity="0.4" stroke="none" />
          {tier === 5 && (
            <>
              {/* 1:30 hr deep-work crown halo & delicate botanical sparkles */}
              <circle
                cx="48"
                cy="36"
                r="30"
                fill="none"
                strokeOpacity="0.14"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              <path
                d="M17 42 L19 42 M18 41 L18 43 M77 34 L79 34 M78 33 L78 35 M48 6 L48 9 M46.5 7.5 L49.5 7.5"
                strokeWidth="1.2"
                strokeOpacity="0.65"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      )}

      {g < 0.1 ? (
        <g>
          <ellipse cx="48" cy="81" rx="4.5" ry="2.8" fill="currentColor" />
          <path
            d="M48 79 Q49 74 52 72"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g
          transform={`translate(48 84) scale(${scale}) translate(-48 -84)`}
          style={{ transition: 'transform 350ms ease' }}
        >
          {species.family === 'sprout' && (
            <>
              <path d="M48 84 C48 72 48 62 48 52" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M48 62 C36 62 29 52 32 43 C41 43 48 51 48 62 Z" fill="currentColor" />
              <path d="M35 48 C40 52 44 56 47 61" stroke="var(--bg)" strokeWidth="1.1" strokeOpacity="0.65" />
              <path d="M48 55 C60 55 67 45 64 36 C55 36 48 44 48 55 Z" fill="var(--bg)" stroke="currentColor" strokeWidth="2.1" />
              <path d="M60 41 C56 45 52 49 49 54" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.65" />
            </>
          )}

          {species.family === 'pine' && (
            <>
              <path d="M45 84 L46.5 64 H49.5 L51 84 Z" fill="currentColor" />
              {/* 4-tier mountain conifer with crisp ink/paper contrast */}
              <polygon points="48,12 34,34 62,34" fill="currentColor" />
              <polygon points="48,23 28,48 68,48" fill="currentColor" fillOpacity="0.92" />
              <polygon points="48,36 22,61 74,61" fill="var(--bg)" stroke="currentColor" strokeWidth="2" />
              <polygon points="48,48 18,72 78,72" fill="currentColor" />
              {/* Fine needle highlight lines */}
              <path d="M48 16 V70" stroke="var(--bg)" strokeWidth="1" strokeOpacity="0.35" />
              {species.variant >= 1 && (
                <>
                  <path d="M33 44 L48 34 L63 44" stroke="var(--bg)" strokeWidth="1.2" strokeOpacity="0.55" />
                  <path d="M27 68 L48 56 L69 68" stroke="var(--bg)" strokeWidth="1.2" strokeOpacity="0.45" />
                </>
              )}
              {species.variant === 2 && (
                <path d="M48 12 L42 22 M48 12 L54 22" stroke="var(--bg)" strokeWidth="1.4" strokeOpacity="0.7" />
              )}
            </>
          )}

          {species.family === 'bamboo' && (
            <>
              {(species.variant === 1 ? [32, 41, 49, 57, 65] : [38, 48, 59]).map(
                (x, i) => (
                  <g key={x}>
                    <path
                      d={`M${x} 84 L${x + (i % 2 === 0 ? -2 : 2)} ${18 + (i % 3) * 6}`}
                      stroke="currentColor"
                      strokeWidth={i === 1 ? '3.4' : '2.5'}
                      strokeLinecap="round"
                    />
                    {[34, 48, 62, 74].map((y) => (
                      <line
                        key={y}
                        x1={x - 3}
                        y1={y}
                        x2={x + 3}
                        y2={y}
                        stroke="var(--bg)"
                        strokeWidth="1.4"
                      />
                    ))}
                    <path
                      d={`M${x} ${30 + (i % 2) * 8} Q${x + 12} ${22 + (i % 2) * 8} ${x + 15} ${29 + (i % 2) * 8} Q${x + 7} ${32 + (i % 2) * 8} ${x} ${30 + (i % 2) * 8} Z`}
                      fill="currentColor"
                    />
                    <path
                      d={`M${x} ${42 + (i % 2) * 6} Q${x - 12} ${36 + (i % 2) * 6} ${x - 14} ${42 + (i % 2) * 6} Q${x - 7} ${45 + (i % 2) * 6} ${x} ${42 + (i % 2) * 6} Z`}
                      fill="var(--bg)"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  </g>
                )
              )}
            </>
          )}

          {species.family === 'sakura' && (
            <>
              <path
                d="M46 84 C45 68 42 58 46 46 C49 38 56 32 62 28 M45 54 C37 48 31 44 26 38 M48 44 C46 34 42 26 38 20"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Layered ink-wash blossom clouds */}
              <circle cx="48" cy="26" r="15" fill={species.variant === 1 ? 'currentColor' : 'var(--bg)'} stroke="currentColor" strokeWidth="2" />
              <circle cx="30" cy="36" r="12" fill="var(--bg)" stroke="currentColor" strokeWidth="2" />
              <circle cx="64" cy="34" r="13" fill="currentColor" />
              <circle cx="50" cy="40" r="11" fill="var(--bg)" stroke="currentColor" strokeWidth="1.6" />
              {/* Falling petals */}
              <ellipse cx="22" cy="56" rx="2.5" ry="1.3" transform="rotate(-25 22 56)" fill="currentColor" />
              <ellipse cx="73" cy="52" rx="2.5" ry="1.3" transform="rotate(20 73 52)" fill="currentColor" />
              <ellipse cx="64" cy="64" rx="2" ry="1.1" transform="rotate(-15 64 64)" fill="currentColor" />
            </>
          )}

          {species.family === 'willow' && (
            <>
              <path
                d="M45 84 C45 68 44 54 47 40 C49 32 52 28 56 24 M46 48 C40 40 34 34 28 32"
                stroke="currentColor"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <ellipse cx="48" cy="28" rx="24" ry="12" fill="currentColor" />
              {/* Graceful weeping curtain strands */}
              {[24, 31, 38, 45, 52, 59, 66, 72].map((x, idx) => (
                <path
                  key={x}
                  d={`M${x} ${29 + Math.abs(48 - x) * 0.12} Q${x - 2} ${52 + (idx % 3) * 4} ${x + (idx % 2 === 0 ? -3 : 2)} ${68 + (idx % 3) * 4}`}
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray={species.variant === 1 ? '3 2' : undefined}
                />
              ))}
            </>
          )}

          {species.family === 'bonsai' && (
            <>
              {/* Ceramic pot */}
              <path d="M32 74 H64 L60 83 H36 Z" fill="var(--bg)" stroke="currentColor" strokeWidth="2" />
              <line x1="30" y1="74" x2="66" y2="74" stroke="currentColor" strokeWidth="2.4" />
              {/* Gnarled trunk */}
              <path
                d={
                  species.variant === 1
                    ? 'M48 74 C44 62 32 56 36 44 C40 34 58 34 62 24'
                    : 'M48 74 C46 64 38 58 40 48 C42 40 54 38 55 28'
                }
                stroke="currentColor"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path d="M41 52 C33 50 28 48 24 44" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              {/* Cloud pads */}
              <ellipse cx="56" cy="24" rx="18" ry="7.5" fill="currentColor" />
              <ellipse cx="26" cy="41" rx="13" ry="5.5" fill="var(--bg)" stroke="currentColor" strokeWidth="2" />
              <ellipse cx="66" cy="39" rx="11" ry="5" fill="currentColor" fillOpacity="0.82" />
            </>
          )}

          {species.family === 'cypress' && (
            <>
              <rect x="45.5" y="66" width="5" height="18" fill="currentColor" />
              <path d="M48 10 C59 26 62 50 56 68 H40 C34 50 37 26 48 10 Z" fill="currentColor" />
              <path d="M48 18 V66 M41 36 L48 28 L55 36 M39 50 L48 41 L57 50" stroke="var(--bg)" strokeWidth="1.4" strokeOpacity="0.55" />
              {species.variant === 1 && (
                <path d="M67 28 C73 38 74 54 70 68 H61 C59 54 61 38 67 28 Z" fill="var(--bg)" stroke="currentColor" strokeWidth="1.8" />
              )}
            </>
          )}

          {species.family === 'oak' && (
            <>
              {/* Massive roots & trunk */}
              <path
                d="M41 84 C43 74 43 60 43 48 H53 C53 60 53 74 55 84 Z"
                fill="currentColor"
              />
              <path d="M44 52 L32 42 M52 52 L64 42" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
              {/* Grand multi-lobed crown */}
              <circle cx="48" cy="29" r="18" fill="currentColor" />
              <circle cx="30" cy="38" r="13" fill="currentColor" />
              <circle cx="66" cy="38" r="13" fill="currentColor" />
              <circle cx="48" cy="36" r="12" fill="none" stroke="var(--bg)" strokeWidth="1.6" strokeOpacity="0.5" />
              {species.variant === 1 && (
                <circle cx="48" cy="29" r="6" fill="var(--bg)" fillOpacity="0.28" />
              )}
            </>
          )}

          {species.family === 'redwood' && (
            <>
              <path d="M43 84 L45 18 H51 L53 84 Z" fill="currentColor" />
              <line x1="47" y1="24" x2="47" y2="82" stroke="var(--bg)" strokeWidth="1" strokeOpacity="0.45" />
              {[18, 28, 38, 48].map((y, idx) => (
                <path
                  key={y}
                  d={`M48 ${y - 8} L${36 - idx * 3} ${y + 4} H${60 + idx * 3} Z`}
                  fill={idx % 2 === 0 ? 'currentColor' : 'var(--bg)'}
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
              ))}
              {species.variant === 1 && (
                <>
                  <circle cx="28" cy="18" r="1.5" fill="currentColor" />
                  <circle cx="68" cy="14" r="1.8" fill="currentColor" />
                  <circle cx="72" cy="28" r="1.2" fill="currentColor" />
                </>
              )}
            </>
          )}

          {species.family === 'ginkgo' && (
            <>
              <path d="M46 84 V44 H50 V84 Z" fill="currentColor" />
              {/* Iconic fan-shaped crown */}
              <path d="M48 48 L22 28 A30 30 0 0 1 74 28 Z" fill="var(--bg)" stroke="currentColor" strokeWidth="2.2" />
              <path d="M48 48 L30 22 M48 48 L48 16 M48 48 L66 22" stroke="currentColor" strokeWidth="1.3" />
              <path d="M48 48 L34 32 A18 18 0 0 1 62 32 Z" fill="currentColor" fillOpacity="0.85" />
            </>
          )}

          {species.family === 'birch' && (
            <>
              {(species.variant === 1 ? [36, 48, 60] : [42, 54]).map((x, idx) => (
                <g key={x}>
                  <rect
                    x={x - 2.5}
                    y={30 + idx * 4}
                    width="5"
                    height={54 - idx * 4}
                    fill="var(--bg)"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  {[42, 52, 64, 74].map((y) => (
                    <line
                      key={y}
                      x1={x - 2}
                      y1={y + (idx % 2) * 3}
                      x2={x + 1.5}
                      y2={y + (idx % 2) * 3}
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  ))}
                  <ellipse cx={x} cy={26 + idx * 4} rx="12" ry="11" fill="currentColor" fillOpacity={idx === 1 ? 0.78 : 1} />
                </g>
              ))}
            </>
          )}

          {species.family === 'maple' && (
            <>
              <path d="M45.5 84 L46.5 52 H49.5 L50.5 84 Z" fill="currentColor" />
              {/* Star-pointed maple crown */}
              <polygon
                points="48,12 56,28 73,24 62,38 75,50 56,49 48,60 40,49 21,50 34,38 23,24 40,28"
                fill={species.variant === 1 ? 'currentColor' : 'var(--bg)'}
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <path
                d="M48 18 V54 M32 34 L48 44 L64 34"
                stroke={species.variant === 1 ? 'var(--bg)' : 'currentColor'}
                strokeWidth="1.3"
                strokeOpacity="0.6"
              />
            </>
          )}

          {species.family === 'palm' && (
            <>
              <path d="M46 84 C42 66 44 48 52 30" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M52 30 Q34 22 22 34 Q36 30 52 30 Z" fill="currentColor" />
              <path d="M52 30 Q40 14 28 16 Q42 22 52 30 Z" fill="currentColor" />
              <path d="M52 30 Q68 18 78 30 Q64 28 52 30 Z" fill="currentColor" />
              <path d="M52 30 Q68 32 74 46 Q62 38 52 30 Z" fill="var(--bg)" stroke="currentColor" strokeWidth="1.6" />
              {species.variant === 1 && (
                <path d="M40 84 C34 70 30 58 26 48" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              )}
            </>
          )}

          {species.family === 'baobab' && (
            <>
              {/* Iconic thick bottle trunk */}
              <path
                d="M35 84 C34 68 38 54 40 42 H56 C58 54 62 68 61 84 Z"
                fill="currentColor"
              />
              <path d="M42 44 L28 30 M48 42 V24 M54 44 L68 30" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
              <ellipse cx="48" cy="24" rx="26" ry="9" fill="var(--bg)" stroke="currentColor" strokeWidth="2.2" />
              <ellipse cx="48" cy="22" rx="18" ry="5.5" fill="currentColor" />
            </>
          )}

          {species.family === 'cactus' && (
            <>
              <rect x="43" y="20" width="10" height="64" rx="5" fill="currentColor" />
              <path d="M43 52 H31 C28 52 28 49 28 46 V34" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M53 44 H65 C68 44 68 41 68 38 V28" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="48" y1="24" x2="48" y2="80" stroke="var(--bg)" strokeWidth="1.2" strokeDasharray="3 3" strokeOpacity="0.6" />
            </>
          )}

          {species.family === 'banyan' && (
            <>
              {/* Central trunk + aerial prop roots */}
              <rect x="44" y="46" width="8" height="38" fill="currentColor" />
              {[28, 36, 60, 68].map((x) => (
                <path
                  key={x}
                  d={`M${x} 44 Q${x + (x < 48 ? -2 : 2)} 64 ${x} 84`}
                  stroke="currentColor"
                  strokeWidth="2.2"
                />
              ))}
              {/* Wide temple canopy */}
              <ellipse cx="48" cy="34" rx="30" ry="15" fill="currentColor" />
              <ellipse cx="48" cy="30" rx="20" ry="9" fill="var(--bg)" stroke="currentColor" strokeWidth="1.6" />
              {species.variant === 1 && (
                <ellipse cx="48" cy="28" rx="11" ry="5" fill="currentColor" />
              )}
            </>
          )}
        </g>
      )}
    </svg>
  );
});
