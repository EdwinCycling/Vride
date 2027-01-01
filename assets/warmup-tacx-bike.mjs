// Side elevation of a road bike mounted on a direct-drive trainer.
// The rear dropout sits on the cassette axle. There is deliberately no rear wheel.
export const WARMUP_BIKE_CRANK_CENTER = Object.freeze({ x: 162, y: 164 });

const frontSpokes = Array.from({ length: 24 }, (_, index) => {
  const rimAngle = index * Math.PI / 12;
  const hubAngle = rimAngle + (index % 2 ? 0.62 : -0.62);
  const coordinate = (center, radius, angle, axis) =>
    (center + radius * (axis === 'x' ? Math.cos(angle) : Math.sin(angle))).toFixed(2);
  return `<path d="M${coordinate(272, 5, hubAngle, 'x')} ${coordinate(150, 5, hubAngle, 'y')} L${coordinate(272, 54, rimAngle, 'x')} ${coordinate(150, 54, rimAngle, 'y')}"/>`;
}).join('');

export function warmupTacxBikeSvg() {
  return `<svg viewBox="0 0 360 230" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Road bike on a Tacx NEO direct-drive trainer">
  <defs>
    <linearGradient id="warmupPaint" x1="0" y1="0" x2="0.85" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#ffb36e"/><stop offset=".38" stop-color="#f57944"/><stop offset=".78" stop-color="#c4492e"/><stop offset="1" stop-color="#823123"/></linearGradient>
    <linearGradient id="warmupCarbon" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#697b86"/><stop offset=".29" stop-color="#34424c"/><stop offset=".72" stop-color="#19252e"/><stop offset="1" stop-color="#101920"/></linearGradient>
    <linearGradient id="warmupMetal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e1e9ed"/><stop offset=".32" stop-color="#a2b1ba"/><stop offset=".57" stop-color="#566a76"/><stop offset=".83" stop-color="#c3d1d7"/><stop offset="1" stop-color="#6c7d87"/></linearGradient>
    <radialGradient id="warmupMotor"><stop stop-color="#889ba7"/><stop offset=".25" stop-color="#4b5c68"/><stop offset=".7" stop-color="#283640"/><stop offset="1" stop-color="#142029"/></radialGradient>
    <radialGradient id="warmupFloor"><stop stop-color="#101820" stop-opacity=".85"/><stop offset="1" stop-color="#101820" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="179" cy="210" rx="173" ry="13" fill="url(#warmupFloor)"/>
  <!-- Folding supports and the NEO motor housing -->
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M58 172 27 202 20 205 48 205 80 185 M91 171 116 199 126 205 100 205 74 185" fill="url(#warmupCarbon)" stroke="#718590" stroke-width="2"/>
    <path d="M31 200 55 179 69 178 M95 179 115 199" fill="none" stroke="#31a8d7" stroke-width="2.5"/>
    <path d="M20 205H48 M101 205H127" stroke="#121c24" stroke-width="5"/>
    <path d="M34 185Q34 177 43 166L65 143Q71 136 84 136L98 142 110 169 105 190 93 198 55 198 39 194Z" fill="url(#warmupCarbon)" stroke="#8497a0" stroke-width="1.7"/>
    <path d="M41 183 63 154 70 148 79 146 65 167 57 190 44 189Z" fill="#25343e" stroke="#566a76" stroke-width="1"/>
    <path d="M42 181 62 157 68 152 M46 188 59 190 66 179" fill="none" stroke="#32a9da" stroke-width="2"/>
    <circle cx="80" cy="171" r="24" fill="url(#warmupMotor)" stroke="#697c88" stroke-width="1.5"/>
    <circle cx="80" cy="171" r="18" fill="none" stroke="#84949d" stroke-opacity=".52" stroke-width=".9"/>
    <circle cx="80" cy="171" r="12" fill="none" stroke="#526975" stroke-width="1.2"/>
    <path d="M94 181 101 174 M92 185 102 179 M88 189 99 185" stroke="#101a21" stroke-width="2"/>
    <text x="45" y="180" font-family="Arial,sans-serif" font-size="6" font-weight="700" font-style="italic" fill="#84d9f3">NEO</text>
  </g>
  <!-- Front wheel, rim, lacing and disc rotor -->
  <g fill="none">
    <circle class="warmup-front-tire" cx="272" cy="150" r="57.5" stroke="#111820" stroke-width="6"/>
    <circle cx="272" cy="150" r="59.6" stroke="#687780" stroke-width=".8"/>
    <circle cx="272" cy="150" r="54" stroke="url(#warmupMetal)" stroke-width="3"/>
    <circle cx="272" cy="150" r="51.6" stroke="#344752" stroke-width="1"/>
    <g stroke="#8a9da8" stroke-width=".85" opacity=".8">${frontSpokes}</g>
    <circle cx="272" cy="150" r="13" stroke="#aab7bf" stroke-width="2.6" stroke-dasharray="3 1.8"/>
    <circle cx="272" cy="150" r="8" stroke="#748692" stroke-width="1.5"/>
    <circle cx="272" cy="150" r="4" fill="#aab9c1" stroke="#384852" stroke-width="1.4"/>
  </g>
  <!-- Fork and steering assembly -->
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M247 108Q255 115 261 130L272 150 267 150 255 130Q250 121 244 117Z" fill="url(#warmupCarbon)" stroke="#8698a2" stroke-width="1.8"/>
    <path d="M251 116Q258 123 261 132L269 147" fill="none" stroke="#a5b3ba" stroke-width="1.4"/>
    <path d="M243 88 235 68 253 64" fill="none" stroke="#879aa4" stroke-width="5"/>
    <path d="M251 65Q261 62 268 68L270 74Q270 81 265 84L260 82" fill="none" stroke="#111a21" stroke-width="7"/>
    <path d="M253 63Q261 62 267 67 M268 72Q269 79 264 82" fill="none" stroke="#53646d" stroke-width="1.2"/>
    <path d="M263 66 267 60 270 61 270 67" fill="#222d35" stroke="#657781" stroke-width="1.2"/>
  </g>
  <!-- Road frame: rear axle (88,150), bottom bracket (162,164) -->
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M88 150 138 91 143 93 92 152Z" fill="url(#warmupPaint)" stroke="#8b3b2b" stroke-width="1.4"/>
    <path d="M88 150 162 161 164 167 88 153Z" fill="url(#warmupPaint)" stroke="#8b3b2b" stroke-width="1.4"/>
    <path d="M138 92 144 90 166 161 159 166Z" fill="url(#warmupPaint)" stroke="#923e2b" stroke-width="1.5"/>
    <path d="M139 90 240 84 245 91 142 96Z" fill="url(#warmupPaint)" stroke="#923e2b" stroke-width="1.5"/>
    <path d="M240 86 246 86 255 113 249 118Z" fill="url(#warmupPaint)" stroke="#923e2b" stroke-width="1.5"/>
    <path d="M249 111 256 115 168 170 158 162Z" fill="url(#warmupPaint)" stroke="#923e2b" stroke-width="1.5"/>
    <path d="M144 91 238 85.7 M146 100 160 153 M243 115 170 159 M94 147 133 103" fill="none" stroke="#ffbe88" stroke-opacity=".75" stroke-width="1.25"/>
    <path d="M141 91 132 66" stroke="#8598a1" stroke-width="5"/>
    <path d="M141 90 133 68" stroke="#bfcbd0" stroke-width="1"/>
    <path d="M113 63Q120 61 129 64L145 63Q150 62 152 65L149 68 133 69 122 68 115 66Z" fill="#131d24" stroke="#657781" stroke-width="1.5"/>
    <path d="M116 63Q125 63 131 65L145 64" stroke="#8b9ba2" stroke-width="1.2" fill="none"/>
  </g>
  <!-- Cassette, chain and chainring on the drive side -->
  <g stroke-linejoin="round">
    <circle cx="88" cy="150" r="13" fill="#27343d" stroke="#a6b5bd" stroke-width="1.4" stroke-dasharray="2 1"/>
    <circle cx="88" cy="150" r="10" fill="url(#warmupMetal)" stroke="#394951" stroke-width="1.2" stroke-dasharray="1.5 1"/>
    <circle cx="88" cy="150" r="6" fill="#465964" stroke="#d4dde0" stroke-width="1"/>
    <path d="M90 137.5 164 146.5 A18 18 0 0 1 159 181.5 L86 162 A12 12 0 0 1 90 137.5Z" fill="none" stroke="#1a252c" stroke-width="3.4"/>
    <path d="M90 137.5 164 146.5 A18 18 0 0 1 159 181.5 L86 162 A12 12 0 0 1 90 137.5Z" fill="none" stroke="#acbac2" stroke-width="1.6" stroke-dasharray="2 1"/>
    <g class="warmup-chainring" transform="rotate(0 162 164)">
      <circle cx="162" cy="164" r="18" fill="#25333c" stroke="#a8b7bf" stroke-width="2" stroke-dasharray="1.8 1"/>
      <circle cx="162" cy="164" r="15" fill="none" stroke="#677b87" stroke-width="1.3"/>
      <path d="M162 150 162 178 M149 160 175 168 M153 175 171 153" stroke="#83949d" stroke-width="2.6"/>
    </g>
  </g>
  <!-- Both crank arms and pedals orbit the bottom bracket together. -->
  <g class="warmup-crank" transform="rotate(0 162 164)" stroke-linecap="round" stroke-linejoin="round">
    <path d="M134 174 190 154" stroke="#202b33" stroke-width="6"/>
    <path d="M134 174 190 154" stroke="url(#warmupMetal)" stroke-width="3.5"/>
    <g transform="translate(134 174)"><g class="warmup-pedal"><path d="M-6 0H6" stroke="#17212a" stroke-width="5"/><path d="M-5 -1H5" stroke="#a5b4bc" stroke-width="1.8"/></g></g>
    <g transform="translate(190 154)"><g class="warmup-pedal"><path d="M-6 0H6" stroke="#17212a" stroke-width="5"/><path d="M-5 -1H5" stroke="#a5b4bc" stroke-width="1.8"/></g></g>
  </g>
  <circle class="warmup-bottom-bracket" cx="162" cy="164" r="4.3" fill="url(#warmupMetal)" stroke="#27353e" stroke-width="1.4"/>
  <circle class="warmup-rear-axle" cx="88" cy="150" r="3" fill="#c4d1d6" stroke="#394951" stroke-width="1"/>
</svg>`;
}
