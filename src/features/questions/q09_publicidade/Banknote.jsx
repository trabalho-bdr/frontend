import { useId } from 'react';

function rosette(petals, radius) {
  return (
    Array.from({ length: 481 }, (_, i) => {
      const angle = (i / 480) * Math.PI * 2;
      const r = radius * (0.79 + 0.21 * Math.cos(petals * angle));
      return (
        (i ? 'L' : 'M') + (r * Math.cos(angle)).toFixed(2) + ' ' + (r * Math.sin(angle)).toFixed(2)
      );
    }).join(' ') + 'Z'
  );
}

const engraving = rosette(14, 84);
const paper = 'M12 13 Q306 -1 606 12 L609 239 Q315 252 11 239 Q18 125 12 13Z';

export default function Banknote({ highlight }) {
  const id = useId();
  function tilt(event) {
    if (event.pointerType !== 'mouse') return;
    const stage = event.currentTarget;
    const { left, top, width, height } = stage.getBoundingClientRect();
    stage.style.setProperty('--yaw', ((event.clientX - left) / width - 0.5) * 19 + 'deg');
    stage.style.setProperty('--pitch', (0.5 - (event.clientY - top) / height) * 13 + 'deg');
    stage.style.setProperty('--light', ((event.clientX - left) / width) * 100 + '%');
  }

  return (
    <div
      className="q9-note-stage"
      aria-hidden="true"
      onPointerMove={tilt}
      onPointerLeave={({ currentTarget }) => {
        for (const property of ['--yaw', '--pitch', '--light'])
          currentTarget.style.removeProperty(property);
      }}
    >
      <div className="q9-note">
        <svg viewBox="0 0 620 252" focusable="false">
          <defs>
            <clipPath id={id + '-paper'}>
              <path d={paper} />
            </clipPath>
            <pattern id={id + '-grain'} width="13" height="11" patternUnits="userSpaceOnUse">
              <path
                d="M1 3h2m6 5h2M4 10h1M10 2h1"
                stroke="#746d50"
                strokeWidth=".65"
                opacity=".24"
              />
            </pattern>
            <path id={id + '-rosette'} d={engraving} />
            <pattern
              id={id + '-hatch'}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <path d="M0 0v8" stroke="var(--ink)" strokeWidth="3" />
            </pattern>
          </defs>
          <path d={paper} fill="#e7dbb8" stroke="#676344" strokeWidth="1.5" />
          <g clipPath={`url(#${id}-paper)`}>
            {highlight && (
              <g data-mode={highlight.id}>
                <rect
                  className="q9-note-highlight"
                  x="11"
                  width="598"
                  height="252"
                  fill={highlight.id === 'unspecified' ? `url(#${id}-hatch)` : 'var(--ink)'}
                  style={{
                    transform: `translateX(${highlight.start * 5.98}px) scaleX(${highlight.share / 100})`,
                  }}
                />
              </g>
            )}
            <rect width="620" height="252" fill={`url(#${id}-grain)`} />
            <g fill="none" stroke="#315747">
              <rect x="24" y="21" width="572" height="209" rx="7" strokeWidth="2" />
              <rect x="30" y="27" width="560" height="197" rx="5" />
              <path d="M42 54h536M42 196h536M237 64v121" opacity=".5" />
              <g transform="translate(137 125)" strokeWidth=".65">
                {Array.from({ length: 14 }, (_, i) => (
                  <use
                    key={i}
                    href={`#${id}-rosette`}
                    transform={`rotate(${i * 3.7}) scale(${1.02 - i * 0.017})`}
                  />
                ))}
              </g>
              <path
                d="M254 181q125-52 315-20m-318 25q138-45 318-15m-302 19q140-37 302-9"
                opacity=".45"
              />
              <path
                d="M42 43q14 0 14-11m522 11q-14 0-14-11M42 207q14 0 14 11m522-11q-14 0-14 11"
                strokeWidth="2"
              />
            </g>
            <circle cx="137" cy="125" r="41" fill="#e7dbb8" stroke="#315747" strokeWidth="2" />
            <g fill="none" stroke="#315747" strokeWidth="2.4" strokeLinejoin="round">
              <path d="m110 124 9-12h36l9 12v24h-54zm0 0h54m-36 8h18m-15-19-5-18 20-5 6 22" />
              <path d="m132 102 4 3 6-8" />
            </g>
            <g fill="#244638">
              <text x="310" y="45" textAnchor="middle" fontSize="14" letterSpacing="4">
                ARQUIVO DA DEMOCRACIA
              </text>
              <text x="270" y="144" fontFamily="Georgia, serif" fontSize="78">
                R$ 100
              </text>
              <text x="274" y="166" fontSize="12" letterSpacing="2.6">
                PUBLICIDADE ELEITORAL
              </text>
              <text x="48" y="214" fontFamily="monospace" fontSize="12">
                AD·Q09·A001
              </text>
              <text x="573" y="214" textAnchor="end" fontSize="11" letterSpacing="1.8">
                REPRESENTAÇÃO ANALÍTICA
              </text>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
