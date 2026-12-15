// Ilustração do protótipo (toldo listrado e chope).
export default function Cena() {
  return (
    <svg className="scene" viewBox="0 0 400 190" aria-hidden="true">
      <defs>
        <pattern id="lis" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="20" height="40" fill="#fff"/><rect x="20" width="20" height="40" fill="#f3d6d0"/></pattern>
        <linearGradient id="beer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd860"/><stop offset="1" stopColor="#e79a12"/></linearGradient>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a1d1b"/><stop offset="1" stopColor="#140e0d"/></linearGradient>
      </defs>
      <rect x="0" y="40" width="400" height="150" fill="url(#wall)"/>
      <path d="M0 40 H400 V70 Q390 82 380 70 Q370 82 360 70 Q350 82 340 70 Q330 82 320 70 Q310 82 300 70 Q290 82 280 70 Q270 82 260 70 Q250 82 240 70 Q230 82 220 70 Q210 82 200 70 Q190 82 180 70 Q170 82 160 70 Q150 82 140 70 Q130 82 120 70 Q110 82 100 70 Q90 82 80 70 Q70 82 60 70 Q50 82 40 70 Q30 82 20 70 Q10 82 0 70Z" fill="url(#lis)"/>
      <g fill="#ffc53d" opacity=".9"><circle cx="60" cy="100" r="5"/><circle cx="120" cy="96" r="5"/><circle cx="180" cy="102" r="5"/><circle cx="300" cy="98" r="5"/><circle cx="350" cy="104" r="5"/></g>
      <path d="M30 92 Q90 112 150 96 T270 100 T380 100" stroke="#5a4440" strokeWidth="1.5" fill="none"/>
      <rect x="0" y="160" width="400" height="30" fill="#7a4a2a"/><rect x="0" y="160" width="400" height="5" fill="#a26a3f"/>
      <g transform="translate(250 72)">
        <rect x="0" y="16" width="58" height="76" rx="6" fill="url(#beer)"/>
        <rect x="44" y="16" width="10" height="76" rx="4" fill="#fff" opacity=".25"/>
        <path d="M-4 18 Q-6 0 12 2 Q18 -10 32 -2 Q48 -8 56 6 Q66 8 62 20 Z" fill="#fffaf0"/>
        <path d="M58 32 h14 a10 10 0 0 1 10 10 v20 a10 10 0 0 1 -10 10 h-14" stroke="#ffe7a8" strokeWidth="7" fill="none"/>
        <g fill="#fff" opacity=".6"><circle cx="16" cy="50" r="2"/><circle cx="26" cy="66" r="1.6"/><circle cx="34" cy="40" r="1.8"/><circle cx="20" cy="78" r="1.4"/></g>
      </g>
      <g transform="translate(70 120)"><ellipse cx="30" cy="38" rx="34" ry="6" fill="#000" opacity=".3"/><path d="M0 22 Q30 48 60 22 Z" fill="#fff"/><g fill="#e0a43a"><circle cx="18" cy="20" r="8"/><circle cx="32" cy="16" r="9"/><circle cx="44" cy="21" r="7"/></g></g>
    </svg>
  );
}
