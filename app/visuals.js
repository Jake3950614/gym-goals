// Everything drawn: muscle map, heat orb, creatine crystal, sparks.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- muscle map. Only the right half is drawn; the left is its mirror ----------
const BASE_FRONT = ['M0,6 C10,6 15,14 15,25 C15,36 9,46 0,47Z', 'M0,40 L8,42 L9,58 L0,62Z', 'M77,190 C84,192 86,202 82,212 C79,218 73,216 72,208 C71,200 72,194 77,190Z',
  'M16,276 C22,280 30,280 35,275 L35,290 L17,290Z', 'M18,346 L31,352 L33,364 C38,372 38,379 33,380 L21,380 C16,376 17,362 18,346Z', 'M0,66 L42,70 C44,92 41,110 34,124 C27,136 24,146 26,157 L32,172 L0,182Z'];
const FRONT = [
  ['traps', 'M8,51 C11.9,59 22.9,63 38.9,66 C28.8,69 16.8,69 6,68Z'],
  ['chest', 'M2.4,72 C14.3,68 30.9,67 43.2,71 C51.6,80 49.2,94 39.6,100 C27.1,106 10.7,104 2.4,98Z'],
  ['delts', 'M46,68 C59,65 69,76 69,93 C69,100 64,104 60,103 C54,98 53,88 50,79 C49,74 48,71 46,68Z'],
  ['biceps', 'M57,105 C63,107 68,105 70,103 C75,116 75,129 71,139 C66,142 61,138 59,130 C57,121 55,112 57,105Z'],
  ['forearms', 'M61,142 C66,146 71,145 74,141 C81,153 83,170 81,187 L73,190 C69,176 62,160 61,142Z'],
  ['abs', 'M2.4,106 C9.3,108 16.3,108 21.1,107 C20.3,112 19.4,116 17.5,120 L2,121Z'], ['abs', 'M1.9,124 L16.7,123 L13.8,137 L1.6,138Z'], ['abs', 'M1.6,141 L13.4,140 L13.3,153 L1.6,155Z'], ['abs', 'M1.6,158 L13.4,156 C13.9,166 11,176 2,184Z'],
  ['obliques', 'M24.6,107 C33,106 40.7,102 44.4,98 C42.8,112 30.2,128 25.3,140 C24.9,152 26.9,160 30.6,170 C28.4,176 24,180 18.4,181 C15.8,160 17.8,130 24.6,107Z'],
  ['quads', 'M30.8,185 C36,210 34,245 28,268 C22,270 18,262 17,250 C14,225 18,200 30.8,185Z'], ['quads', 'M32.9,178 C47,198 48,240 41,268 C38,276 32,275 31,268 C36,245 39,210 32.9,178Z'], ['quads', 'M14,238 C16,254 19,266 25,272 C20,280 12,277 11,266 C10,256 11,246 14,238Z'],
  ['adductors', 'M3,190 L26.7,184 C17,196 12,214 12,234 C7,225 4,206 3,190Z'],
  ['calves', 'M35,291 C41,307 39,330 32,351 L27,351 C29,330 30,310 29,294Z'], ['calves', 'M16,291 C11,306 12,326 19,345 L24,350 C25,330 25,310 24,294Z'],
];
const BASE_BACK = [...BASE_FRONT.slice(0, 5), 'M19,326 L33,326 L31,358 L20,358Z', 'M0,60 L42,70 C44,92 41,110 34,124 C27,136 24,146 26,157 L32,172 L0,182Z'];
const BACK = [
  ['traps', 'M1,47 L7,50 C11,60 25.4,64 44.2,68 C32.4,78 16.8,90 1,124Z'],
  ['rear', 'M48,69 C61,66 69,78 68,94 C66,100 62,102 58,100 C54,90 48,84 40,79 C43,76 46,73 48,69Z'],
  ['upper', 'M34.8,83 C45.6,87 55.2,94 56.3,102 C46,106 32.2,104 18,98 C22.8,92 28.8,87 34.8,83Z'],
  ['lats', 'M15.6,102 C29.1,108 42.5,110 54.3,106 C45,122 28.8,142 20.4,156 C12.3,148 6.5,137 3.7,127 C8.5,117 12.7,109 15.6,102Z'],
  ['triceps', 'M58,104 C63,106 68,102 70,99 C76,112 77,128 73,140 C67,143 61,138 59,130 C57,120 56,112 58,104Z'],
  ['forearms', 'M61,143 C66,147 71,146 74,142 C81,153 83,170 81,187 L73,190 C69,176 62,160 61,143Z'],
  ['lower', 'M1.7,132 C6.2,144 12.5,154 19,160 C19.6,166 17.9,170 14.8,172 L1.9,179Z'],
  ['obliques', 'M22.1,158 C25,153 26.2,148 27.1,143 C26.8,157 28.9,164 31.9,171 C26.6,168 23.6,169 19.8,171 C21.6,168 21.5,163 22.1,158Z'],
  ['glutes', 'M2,183 C10.7,174 23.8,170 33.5,175 C43,188 41,203 33,210 C21,214 8,212 2,206Z'],
  ['hams', 'M26,215 C34,215 40,210 43,204 C47,226 45,250 38,276 C33,278 30,272 29,264 C30,245 29,230 26,215Z'], ['hams', 'M5,212 C11,217 19,217 23,216 C26,232 27,250 26,268 C24,278 17,278 15,272 C10,250 5,230 5,212Z'],
  ['calves', 'M27,283 C36,283 41,292 40,306 C39,320 34,331 29,335 C27,318 26,300 27,283Z'], ['calves', 'M24,283 C15,283 11,294 12,308 C13,320 18,331 25,335 C25,318 25,300 24,283Z'],
];
export function bodyMap(lit, done, label) {
  const half = (base, parts) => {
    const all = [...base, ...parts.map(p => p[1])].map(d => `<path d="${d}"/>`).join('');
    const p = parts.map(([m, d]) => `<path d="${d}" class="${lit.includes(m) ? (done ? 'm lit done' : 'm lit') : 'm'}"/>`).join('');
    const bare = base.slice(0, -1).map(d => `<path d="${d}" class="bare"/>`).join('');
    return [`<g class="skin">${all}</g><g class="skin" transform="scale(-1,1)">${all}</g>`, `<g>${bare}${p}</g><g transform="scale(-1,1)">${bare}${p}</g>`].join('');
  };
  return `<svg class="map" viewBox="-90 -4 358 392" role="img" aria-label="${label}"><g>${half(BASE_FRONT, FRONT)}</g><g transform="translate(178 0)">${half(BASE_BACK, BACK)}</g></svg>`;
}

// ---------- heat orb: plasma on the graphics chip. Cold is slow emerald, hot is fast molten gold ----------
const FRAG = `precision mediump float; uniform vec2 res; uniform float t, heat;
float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
void main(){
  vec2 p=(gl_FragCoord.xy*2.-res)/min(res.x,res.y); float r=length(p);
  vec2 q=p*2.2+vec2(0.,-t); float a=fbm(q+20.), b=fbm(q+a*2.4+vec2(t*.3,8.));
  float lick=(b-.45)*(.25+.45*heat), R=.70+.10*heat;
  float body=1.-smoothstep(R-.22,R+.04,r-lick), rim=exp(-pow((r-lick*.8-R+.07)*7.,2.));
  float v=body*(.22+.75*b*b*2.)+rim*(.35+.4*heat); v+=exp(-r*r*3.)*.25*heat;
  vec3 cold=mix(vec3(.0,.06,.04),vec3(.16,.72,.50),clamp(v,0.,1.));
  vec3 hot=mix(vec3(.20,.07,.01),vec3(.80,.50,.14),smoothstep(0.,.6,v)); hot=mix(hot,vec3(1.,.92,.70),smoothstep(.6,1.25,v));
  vec3 c=mix(cold,hot,smoothstep(.04,.32,heat));
  float al=clamp(v*(.75+.45*heat),0.,1.)+exp(-max(r-R,0.)*5.)*.16*(1.-body); al*=1.-smoothstep(.86,1.12,r);
  gl_FragColor=vec4(c*al,al); }`;
let orbHeat = null; // carries over between screens so the fire swells instead of jumping
export function startOrb(canvas, target) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true });
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  let pr;
  if (gl) { pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); }
  if (!gl || !gl.getProgramParameter(pr, gl.LINK_STATUS)) { canvas.classList.add('flat'); canvas.style.setProperty('--h', target); return () => {}; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; gl.viewport(0, 0, canvas.width, canvas.height); // soft shapes: 1x is plenty and saves battery
  const U = k => gl.getUniformLocation(pr, k), ut = U('t'), uh = U('heat'); gl.uniform2f(U('res'), canvas.width, canvas.height);
  let raf, prev = 0, phase = 3; orbHeat ??= 0;
  const draw = now => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    orbHeat = calm.matches ? target : orbHeat + (target - orbHeat) * Math.min(1, dt * 1.6);
    phase += dt * (0.12 + orbHeat * 0.75);
    gl.uniform1f(ut, phase); gl.uniform1f(uh, orbHeat); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calm.matches) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}

// ---------- creatine crystal: one shard per day of the streak, up to 30, then it only gets brighter ----------
export function crystal(n, taken, best) {
  const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const shown = Math.min(n, 30), shard = (i, ghost) => {
    // fan out from the middle: 0, +1, -1, +2 ... with later shards behind and longer
    const side = i % 2 ? 1 : -1, ring = Math.floor(i / 10), k = Math.ceil((i % 10) / 2);
    const ang = side * k * (15 - ring * 1.5) + (rnd(i) - 0.5) * 7 + ring * 6 * side, len = (i ? 74 : 112) + ring * 34 - k * 7 + rnd(i + 50) * 22, w = 9 + rnd(i + 90) * 6;
    const pts = [[-w * 0.6, 0], [-w, -len * 0.72], [0, -len], [w * 0.9, -len * 0.78], [w * 0.6, 0]], mid = [w * 0.15, -len * 0.7];
    const P = a => a.map(q => q.map(z => z.toFixed(1)).join()).join(' ');
    return `<g transform="translate(150 206) rotate(${ang.toFixed(1)})"><g class="${ghost ? 'ghost' : `shard${i === n - 1 && taken ? ' new' : ''}`}">${ghost ? `<polygon points="${P(pts)}"/>`
      : `<polygon points="${P([pts[0], pts[1], pts[2], mid, [w * 0.1, 0]])}" fill="url(#ia)"/><polygon points="${P([[w * 0.1, 0], mid, pts[2], pts[3], pts[4]])}" fill="url(#ib)"/><polyline points="${P([pts[1], pts[2], pts[3]])}" class="edge"/>`}</g></g>`;
  };
  let out = shown < 30 && !taken ? shard(shown, true) : ''; // dashed outline of the shard today's dose will add
  for (let i = shown - 1; i >= 0; i--) out += shard(i);
  return `<svg class="crystal ${taken ? 'on' : ''}" viewBox="0 0 300 230" role="img" aria-label="Crystal with ${shown} shards"><defs>
    <linearGradient id="ia" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#12465f"/><stop offset=".6" stop-color="#3fa9d8"/><stop offset="1" stop-color="#d9f6ff"/></linearGradient>
    <linearGradient id="ib" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#0b2c40"/><stop offset=".6" stop-color="#1f7aa8"/><stop offset="1" stop-color="#8fdcf7"/></linearGradient>
    <radialGradient id="ic"><stop offset="0" stop-color="#6fd3ff" stop-opacity=".5"/><stop offset="1" stop-color="#6fd3ff" stop-opacity="0"/></radialGradient></defs>
    <ellipse class="aura" cx="150" cy="130" rx="150" ry="115" fill="url(#ic)"/>${out}<ellipse cx="150" cy="208" rx="${40 + shown * 1.6}" ry="7" fill="#0d3347"/></svg>`;
}

// ---------- weight dial: a watch face that fills from the starting weight to the goal ----------
let dialAt = 0; // the hand sweeps on from where it last stood
export function dial({ pct, now, unit, start, goal, note }) {
  const A = p => -135 + 270 * p, p = pct ?? 0, last = Math.round(p * 60), from = A(dialAt); dialAt = p;
  const tick = Array.from({ length: 61 }, (_, i) => `<line class="tk${i % 15 ? '' : ' q'}${pct != null && p > 0 && i <= last ? ' lit' : ''}" style="--n:${i}" y1="${i % 15 ? -136 : -140}" y2="-122" transform="rotate(${A(i / 60)})"/>`).join('');
  return `<svg class="dial" viewBox="-160 -150 320 286" role="img" aria-label="${pct == null ? `${now} ${unit}` : `${now} ${unit}, ${Math.floor(p * 100)} percent of the way from ${start} to ${goal}`}">
  <defs><radialGradient id="face"><stop offset="0" stop-color="#1c4434"/><stop offset=".75" stop-color="#0f261d"/><stop offset="1" stop-color="#0b1a14"/></radialGradient></defs>
  <circle r="112" fill="url(#face)" stroke="#8a7140" stroke-width="1.5"/>${tick}
  ${pct == null ? '' : `<g class="hand" style="--from:${from}deg;--to:${A(p)}deg"><path d="M0,-118 L7,-104 L0,-90 L-7,-104Z" fill="var(--champagne)"/></g>`}
  <text class="now" y="20">${now}</text><text y="42">${unit}</text><text class="pct" y="72">${note}</text>
  ${pct == null ? '' : `<text x="-94" y="118">Start</text><text class="end" x="-94" y="134">${start}</text><text x="94" y="118">Goal</text><text class="end" x="94" y="134">${goal}</text>`}</svg>`;
}

// ---------- sparks ----------
let fx, parts = [], rings = [], live = false, before = 0;
const COLORS = { fire: ['#fffaf0', '#f3dfae', '#d6ae62', '#9c7a35'], ice: ['#ffffff', '#c9f1ff', '#6fd3ff', '#2f9fd6'] };
export function burst(el, big = false, tone = 'fire') {
  if (calm.matches || !el) return;
  const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  if (!fx) { fx = document.createElement('canvas'); fx.id = 'fx'; fx.setAttribute('aria-hidden', 'true'); (document.querySelector('dialog[open]') ?? document.body).append(fx); }
  const k = Math.min(2, devicePixelRatio); fx.width = innerWidth * k; fx.height = innerHeight * k;
  for (let i = 0; i < (big ? 90 : 34); i++) { const a = Math.random() * 6.283, v = (big ? 160 : 90) + Math.random() * (big ? 420 : 260); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, life: 1, d: 1.1 + Math.random() * 1.3, w: 1.5 + Math.random() * 2.5, c: COLORS[tone][i % 4] }); }
  rings.push({ x, y, r: b.width / 2, v: big ? 620 : 300, life: 1, c: COLORS[tone][2] }); if (big) rings.push({ x, y, r: 4, v: 380, life: 1, c: COLORS[tone][0] });
  if (!live) { live = true; before = performance.now(); requestAnimationFrame(step); }
}
function step(now) {
  const dt = Math.min(0.04, (now - before) / 1000), c = fx.getContext('2d'), k = fx.width / innerWidth; before = now;
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (const p of parts) { p.vy += 620 * dt; p.vx *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.d * dt; if (p.life <= 0) continue; c.globalAlpha = p.life; c.strokeStyle = p.c; c.lineWidth = p.w; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke(); }
  for (const r of rings) { r.r += r.v * dt; r.v *= 1 - 3 * dt; r.life -= 1.9 * dt; if (r.life <= 0) continue; c.globalAlpha = r.life; c.strokeStyle = r.c; c.lineWidth = 7 * r.life; c.beginPath(); c.arc(r.x, r.y, r.r, 0, 6.284); c.stroke(); }
  parts = parts.filter(p => p.life > 0); rings = rings.filter(r => r.life > 0);
  if (parts.length + rings.length) requestAnimationFrame(step); else { live = false; fx.remove(); fx = null; }
}
