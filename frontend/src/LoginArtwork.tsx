export function LoginWaves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 600"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      className="pointer-events-none fixed bottom-0 left-0 -z-10 h-[65%] w-full text-primary"
    >
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          opacity=".075"
          d={`M-50 ${95 + i * 11} C340 ${160 + i * 3} 280 ${770 - i * 9} 829 ${542 - i * 5} S1310 ${168 + i * 11} 1520 ${50 + i * 10}`}
        />
      ))}
    </svg>
  )
}

export function LoginArtwork() {
  return (
    <svg viewBox="0 0 380 340" aria-hidden="true" className="w-full">
      <defs>
        <linearGradient id="login-top" x2="1" y2=".7">
          <stop stopColor="var(--primary-foreground)" />
          <stop offset=".52" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--login-blue)" />
        </linearGradient>
        <linearGradient id="login-side">
          <stop stopColor="var(--primary)" />
          <stop offset=".49" stopColor="var(--login-blue)" />
          <stop offset=".5" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--login-blue)" />
        </linearGradient>
        <linearGradient id="login-ice" x2=".8" y2="1">
          <stop stopColor="var(--background)" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity=".25" />
        </linearGradient>
        <filter id="login-glow" x="-60%" y="-80%" width="220%" height="260%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
        <path
          id="login-tile"
          d="M-93 -7 -13 -51 Q0 -58 13 -51 L93 -7 Q105 0 93 7 L13 51 Q0 58 -13 51 L-93 7 Q-105 0 -93 -7Z"
        />
        <path id="login-depth" d="M-99 0V14 Q-99 18 -93 21 L-13 65 Q0 72 13 65 L93 21 Q99 18 99 14V0Z" />
        <g id="login-glass">
          <use href="#login-depth" fill="url(#login-side)" opacity=".42" />
          <use href="#login-tile" fill="url(#login-ice)" stroke="var(--background)" strokeWidth="2" />
        </g>
        <g id="login-sat">
          <use href="#login-depth" fill="url(#login-side)" opacity=".45" />
          <use href="#login-tile" fill="var(--background)" stroke="var(--background)" strokeWidth="4" />
        </g>
      </defs>
      <g fill="none" stroke="var(--primary)" strokeOpacity=".45" strokeWidth="1.2">
        <path
          d="M-20 188 66 235 300 106 415 170M-24 166 64 118 309 254 410 198M78 340 190 278 320 350M60 -10 190 62 313 -6"
          strokeDasharray="4 5"
        />
        <path d="M-10 242 82 292Q93 298 104 292L348 157Q360 150 348 143L86 -2M-30 121 276 290Q287 296 298 290L403 232M28 155 240 37 402 125" />
      </g>
      <g fill="var(--primary)" stroke="var(--background)" strokeWidth="2">
        <circle cx="65" cy="235" r="4" />
        <circle cx="93" cy="295" r="4" />
        <circle cx="191" cy="278" r="4" />
        <circle cx="294" cy="113" r="4" />
        <circle cx="240" cy="37" r="4" />
        <circle cx="137" cy="239" r="4" />
        <circle cx="263" cy="283" r="4" />
        <circle cx="307" cy="73" r="4" />
        <circle cx="30" cy="155" r="4" />
      </g>
      <g transform="translate(190,208)">
        <use href="#login-tile" y="36" fill="var(--login-blue)" opacity=".32" filter="url(#login-glow)" />
        <use href="#login-glass" />
        <use href="#login-glass" y="-33" />
        <use href="#login-tile" y="-48" fill="var(--primary)" opacity=".52" filter="url(#login-glow)" />
        <use href="#login-depth" y="-72" fill="url(#login-side)" />
        <use href="#login-tile" y="-72" fill="url(#login-top)" stroke="var(--background)" strokeWidth="1.5" />
        <g
          transform="translate(0 -72) matrix(.88 .49 -.88 .49 0 0)"
          stroke="var(--primary-foreground)"
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M-22 -23V23M22 -23V23M-22 0H22" />
          <circle r="8" strokeWidth="5" fill="var(--primary)" />
        </g>
      </g>
      <g stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <g transform="translate(65 104)">
          <use href="#login-sat" transform="scale(.39)" />
          <path d="m-9 -5 -7 5 7 5m18 -10 7 5 -7 5M3 -8 -3 8" />
        </g>
        <g transform="translate(310 213)">
          <use href="#login-sat" transform="scale(.39)" />
          <path d="m-10 0 7 6 14 -13" />
        </g>
        <g transform="translate(279 60)">
          <use href="#login-sat" transform="scale(.32)" />
          <circle cx="-8" cy="0" r="3" />
          <circle cx="8" cy="-5" r="3" />
          <circle cx="8" cy="5" r="3" />
          <path d="M-5 0H5M-3 0Q0 -5 5 -5M-3 0Q0 5 5 5" />
        </g>
      </g>
    </svg>
  )
}
