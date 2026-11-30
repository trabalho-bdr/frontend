const drawings = {
  physical: (
    <>
      <path fill="#efdfaf" d="m13 14 25-5 8 38-25 5z" />
      <path d="m20 22 13-3m-11 9 12-2m-11 8 8-2M58 52V10" />
      <path fill="#c8d2ae" d="M58 12q11-4 22 3v18q-11-7-22-3z" />
      <circle fill="#ead39b" cx="44" cy="41" r="11" />
      <path d="m39 41 4 4 6-7" />
    </>
  ),
  digital: (
    <>
      <rect fill="#cbdadf" x="23" y="7" width="31" height="49" rx="5" />
      <path d="M32 13h13M36 50h5" />
      <rect fill="#f2e6c4" x="36" y="21" width="41" height="23" rx="3" />
      <path d="M43 28h27m-27 8h16" />
    </>
  ),
  audiovisual: (
    <>
      <path d="m34 9 9 9 10-10M22 51l-4 5m49-5 4 5" />
      <rect x="13" y="18" width="65" height="33" rx="5" fill="#e5c3ad" />
      <rect x="19" y="23" width="44" height="23" rx="3" fill="#f4e5cc" />
      <path d="m38 28 10 7-10 6zm30 1h5m-5 8h5" />
    </>
  ),
  other: (
    <>
      <path fill="#e4ca93" d="M19 28h13l30-16v39L32 37H19z" />
      <path d="m25 37 5 15h10l-5-13m34-17 9-6m-9 16h11m-11 9 9 7" />
    </>
  ),
  unspecified: (
    <>
      <path fill="#e0dbe2" d="M27 8h26l13 13v34H27zm26 0v13h13" />
      <path d="M40 29q4-7 10-3 6 5-1 9-4 2-4 6m0 6h.1" />
      <path d="M18 17v39m55-21v17" strokeDasharray="2 4" />
    </>
  ),
};

const editorialDrawings = {
  physical: (
    <>
      <path d="M64 54V8" strokeWidth="2.5" />
      <path d="M64 12q14-7 26 0v22q-13-7-26 0z" fill="#91a98a" />
      <g transform="rotate(-13 27 32)">
        <rect x="10" y="10" width="34" height="45" rx="2" fill="#a8ad86" opacity=".45" />
        <rect x="6" y="7" width="34" height="45" rx="2" fill="#efdfaf" />
        <circle cx="23" cy="21" r="5.5" fill="#77977e" stroke="none" />
        <path d="M13 34q10-15 20 0z" fill="#77977e" stroke="none" />
        <path d="M13 40h20m-20 5h12" />
      </g>
      <g transform="rotate(8 53 48)">
        <rect x="34" y="40" width="36" height="15" rx="2" fill="#285747" />
        <path d="M41 46h22m-22 4h13" stroke="#f2e6c4" />
      </g>
    </>
  ),
  digital: (
    <>
      <g transform="rotate(-10 30 31)">
        <rect x="13" y="5" width="32" height="53" rx="5" fill="#305974" />
        <rect x="16.5" y="10" width="25" height="42" rx="2" fill="#dce5da" />
        <path d="M20 16h18M23 54h12" strokeWidth="2.5" />
        <path d="M20 21h18v13H20z" fill="#90aab4" stroke="none" />
        <path d="M20 40h18m-18 4h10" />
      </g>
      <g transform="rotate(7 62 35)">
        <rect x="36" y="23" width="48" height="25" rx="3" fill="#f2e6c4" />
        <text x="41" y="32" fontSize="5.7" fill="currentColor" stroke="none" fontWeight="700">
          PATROCINADO
        </text>
        <path d="M41 37h36m-36 5h27" />
      </g>
    </>
  ),
};

export default function ModeIllustration({ mode, editorial = false }) {
  return (
    <svg viewBox="0 0 92 64" aria-hidden="true" focusable="false">
      <ellipse cx="46" cy="56" rx="33" ry="4" fill="currentColor" opacity=".12" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {(editorial && editorialDrawings[mode]) || drawings[mode]}
      </g>
    </svg>
  );
}
