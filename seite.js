'use strict';
const $ = s => document.querySelector(s);
const warte = ms => new Promise(r => setTimeout(r, ms));
const RUHIG = matchMedia('(prefers-reduced-motion:reduce)').matches;
let D, FK, ich, probe = false, anzeige = 0;           // Daten, Fotoschlüssel, aktuelle Person, Admin-Probeansicht

/* ---------- Entschlüsseln ---------- */
const enc = new TextEncoder();
const sha = t => crypto.subtle.digest('SHA-256', enc.encode(t));
const alsKey = b => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['decrypt']);
async function hole(pfad, key, opt) {
  const r = await fetch(pfad, opt);
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  const b = await r.arrayBuffer();
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
}
const cache = new Map();
function foto(i, art) {
  const n = D.fotos[i][art];
  if (!cache.has(n)) {
    const p = hole('f/' + n, FK).then(b => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
    p.catch(() => cache.delete(n));
    cache.set(n, p);
  }
  return cache.get(n);
}
async function zeig(img, i, art) {
  if (img.dataset.da) return;
  img.dataset.da = 1;
  try { img.src = await foto(i, art); await img.decode().catch(() => {}); img.classList.add('da'); }
  catch { delete img.dataset.da; }
}

// Schiebt einen beschnittenen Ausschnitt (Seitenverhältnis a) so, dass das Gesicht darin bleibt
const grenze = (v, a, b) => Math.max(a, Math.min(b, v));
function insBild(img, i, a) {
  const f = D.fotos[i], r = f.w / f.h, p = (m, v) => v > .999 ? 50 : grenze((m - v / 2) / (1 - v), 0, 1) * 100;
  img.style.objectPosition = r > a ? `${p(f.x, a / r)}% 50%` : `50% ${p(f.y, r / a)}%`;
}

/* ---------- Merken, was offen ist (nur auf diesem Gerät) ---------- */
const PRE = 'unterdembaum:';
const fach = () => PRE + D.fam + ':' + (probe ? 'probe' : 'ich') + D.ich + ':' + ich;
let notfall = {};
const lies = () => { try { return JSON.parse(localStorage[fach()] || '[]'); } catch { return notfall[fach()] || []; } };
function merke(i) {
  const o = [...new Set([...lies(), i])];
  notfall[fach()] = o;
  try { localStorage[fach()] = JSON.stringify(o); } catch {}
}

/* ---------- Ton ---------- */
const musik = $('#musik');
let ac, laut, stumm = false;
function tonAn() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); laut = ac.createGain(); laut.connect(ac.destination); }
    ac.resume(); laut.gain.value = stumm ? 0 : .8;
  } catch {}
  if (!musik.src) musik.src = STILLE; // schaltet den Player beim ersten Tippen frei, falls das Lied noch lädt
  if (!stumm) musik.play().catch(() => {});
}
const STILLE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
const lieder = []; let lied = 0;
async function ladeLied(i) { lieder[i] = URL.createObjectURL(new Blob([await hole('f/' + D.musik[i], FK)], { type: 'audio/mpeg' })); }
function spieleLied(i) { const lief = !!musik.src; lied = i; musik.src = lieder[i]; if (lief && !stumm && !document.hidden) musik.play().catch(() => {}); }
async function ladeMusik() { await ladeLied(0); spieleLied(0); if (!stumm && musik.paused) musik.play().catch(() => {}); } // klappt nur, wo der Browser es ohne Berührung erlaubt
// Nächstes Lied; solange es noch lädt, läuft das aktuelle noch einmal
musik.onended = () => { if (!lieder.length) return; const n = (lied + 1) % D.musik.length; spieleLied(lieder[n] ? n : lied); };
function tonBild() {
  $('#ton').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>' + (stumm ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M16.5 9q2 3 0 6M19.5 6.5q4 5.500 0 11"/>') + '</svg>';
  $('#ton').setAttribute('aria-label', stumm ? 'Ton einschalten' : 'Ton ausschalten');
}
// Läuft noch nichts, startet der Lautsprecher die Musik, statt sie stumm zu schalten
$('#ton').onclick = e => { e.stopPropagation(); if (stumm || !musik.paused) stumm = !stumm; if (stumm) musik.pause(); tonAn(); tonBild(); };
// Browser erlauben Ton erst nach einer Berührung: die erste irgendwo genügt, und jede weitere holt eine hängende Musik zurück
for (const art of ['click', 'touchend', 'keydown']) document.addEventListener(art, e => { if (!stumm && musik.paused && D && !e.target.closest?.('#ton')) tonAn(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) musik.pause(); else if (!stumm && ac) tonAn(); });
function ping(f, t = 0, v = .2, d = 1.2) {
  if (!ac) return;
  const z = ac.currentTime + t;
  [[1, 1], [2.76, .35], [5.4, .15]].forEach(([r, a]) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * r; g.gain.setValueAtTime(0, z); g.gain.linearRampToValueAtTime(v * a, z + .004);
    g.gain.exponentialRampToValueAtTime(.0001, z + d / Math.sqrt(r)); o.connect(g).connect(laut); o.start(z); o.stop(z + d);
  });
}
let rausch;
function zisch(f1, f2, d, v, t = 0, q = 1) {
  if (!ac) return;
  if (!rausch) { rausch = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = rausch.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const z = ac.currentTime + t, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = rausch; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f1, z); b.frequency.exponentialRampToValueAtTime(f2, z + d);
  g.gain.setValueAtTime(v, z); g.gain.exponentialRampToValueAtTime(.0001, z + d); s.connect(b).connect(g).connect(laut); s.start(z, Math.random() * .5); s.stop(z + d);
}
const klang = {
  gloeckchen: () => [0, .09, .2, .3].forEach(t => ping(2100 + Math.random() * 900, t, .07, .5)),
  schleife: () => { zisch(900, 5200, .45, .5, 0, 2); ping(1568, .3, .1); },
  knister: () => zisch(2500 + Math.random() * 3000, 1800, .07, .5),
  riss: () => { for (let i = 0; i < 9; i++) zisch(1800 + Math.random() * 3500, 1200, .09, .7, i * .045); },
  zauber: () => { zisch(200, 70, .3, .9); [523, 659, 784, 1047, 1319, 1568, 2093, 2637].forEach((f, i) => ping(f, .1 + i * .085, .2, 2.4)); [523, 659, 784, 1047].forEach(f => ping(f, .95, .15, 3.5)); },
  klick: () => { zisch(5200, 2600, .05, .9); zisch(3800, 1500, .07, .8, .085); ping(3100, .02, .03, .12); },
  landen: () => [784, 1047, 1319].forEach((f, i) => ping(f, i * .1, .13, 2)),
  hoho: () => {
    if (!ac) return;
    [0, .3, .6].forEach((t, i) => {
      const z = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(128 - i * 9, z); o.frequency.linearRampToValueAtTime(92 - i * 6, z + .24);
      g.gain.setValueAtTime(0, z); g.gain.linearRampToValueAtTime(1.1, z + .05); g.gain.linearRampToValueAtTime(0, z + .25);
      [430, 780].forEach(f => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 5; o.connect(b).connect(g); });
      g.connect(laut); o.start(z); o.stop(z + .26); zisch(900, 600, .06, .12, t);
    });
  }
};
const brumm = m => { try { navigator.vibrate && navigator.vibrate(m); } catch {} };

/* ---------- Schnee, Goldstaub, Papierfetzen ---------- */
const fx = $('#fx'), fc = fx.getContext('2d');
let teile = [], fxAn = false, wetter = 'schnee', letzt = 0, boe = 0, B = 0, H = 0;
function fxMass() { const d = Math.min(devicePixelRatio || 1, 1.5); B = innerWidth; H = innerHeight; fx.width = B * d; fx.height = H * d; fc.setTransform(d, 0, 0, d, 0, 0); }
const zf = (a, b) => a + Math.random() * (b - a);
// Vorgezeichnete Flocken: weich, unscharf (nah an der Kamera) und drei Eiskristalle
const bildchen = (g, f) => { const c = document.createElement('canvas'); c.width = c.height = g; f(c.getContext('2d'), g / 2); return c; };
const punkt = kern => bildchen(64, (x, m) => { const v = x.createRadialGradient(m, m, 0, m, m, m); v.addColorStop(0, '#fff'); v.addColorStop(kern, '#fffe'); v.addColorStop(1, '#fff0'); x.fillStyle = v; x.fillRect(0, 0, 64, 64); });
const WEICH = punkt(.45), NAH = punkt(.08);
const KRISTALL = [[.35, .6, .82], [.5, .75], [.25, .45, .65, .85]].map((zw, n) => bildchen(96, (x, m) => {
  x.translate(m, m); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.shadowColor = '#cfeaff'; x.shadowBlur = 5; x.lineWidth = 3.4;
  for (let k = 0; k < 6; k++) {
    x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -m * .88);
    zw.forEach((z, i) => { const l = m * (n === 1 ? .3 : .26) * (1.15 - Math.abs(z - .55)), y = -m * z; x.moveTo(-l * .8, y - l * .62); x.lineTo(0, y); x.lineTo(l * .8, y - l * .62); }); x.stroke();
  }
  if (n) { x.beginPath(); for (let k = 0; k <= 6; k++) x.lineTo(Math.cos(k * Math.PI / 3) * m * .2, Math.sin(k * Math.PI / 3) * m * .2); x.stroke(); }
}));
function flocke(y) {
  const t = Math.random() ** 1.7, kr = t > .25 && Math.random() < .42; // t = Nähe zur Kamera
  return { a: 'schnee', t, b: kr ? KRISTALL[Math.random() * 3 | 0] : t > .82 ? NAH : WEICH, r: kr ? 6 + t * 13 : t > .82 ? zf(13, 26) : 1.6 + t * 5, x: zf(-40, B + 40), y: y ?? -30, vx: 0, vy: 0, fall: 20 + t * 85, o: t > .82 && !kr ? .4 : .55 + t * .45, s: 0, l: 1e9, w: zf(0, 6), dw: zf(-.9, .9), px: zf(0, 6) };
}
let drin = false, sog = 0;
const finger = { x: -999, y: 0, vx: 0, vy: 0, z: 0 };
addEventListener('pointermove', e => { const n = performance.now(), dt = Math.max(8, n - finger.z); if (dt < 120) { finger.vx = (e.clientX - finger.x) / dt * 1000; finger.vy = (e.clientY - finger.y) / dt * 1000; } finger.x = e.clientX; finger.y = e.clientY; finger.z = n; }, { passive: true });
const RUHE = ['#galerie', '#brief', '#raster', '#adminblatt'].map($);
const lage = () => !drin ? 'schnee' : !$('#kino').hidden ? ($('#abspann').hidden ? 'aus' : 'schnee') : RUHE.some(e => !e.hidden) ? 'aus' : 'stube'; // Fotos und Brief bleiben frei
const MENGE = { schnee: 135, stube: 42, aus: 0 };
function puff(x, y, n = 34, kraft = 330) { // Schneewolke
  if (RUHIG) return;
  for (let i = 0; i < n; i++) { const w = zf(0, 6.283), k = zf(.2, 1) * kraft; teile.push({ a: 'puff', b: i % 4 ? WEICH : KRISTALL[i % 3], x, y, vx: Math.cos(w) * k, vy: Math.sin(w) * k - 90, g: 200, r: i % 4 ? zf(3, 9) : zf(8, 17), l: zf(.8, 2.2), w: zf(0, 6), dw: zf(-3, 3) }); }
}
function klatsch() { // Schneeball landet auf dem Bildschirm
  const x = innerWidth / 2, y = innerHeight * .3, d = document.createElement('div'); let p = '', tr = '';
  const ec = Array.from({ length: 18 }, (_, i) => { const w = i / 18 * 6.283, r = i % 2 ? zf(27, 31) : zf(33, 43); return [50 + Math.cos(w) * r, 50 + Math.sin(w) * r]; });
  ec.forEach((e, i) => { const n = ec[(i + 1) % 18], m = [(e[0] + n[0]) / 2, (e[1] + n[1]) / 2]; if (!i) { const v = ec[17]; p = `M${(v[0] + e[0]) / 2} ${(v[1] + e[1]) / 2}`; } p += `Q${e[0]} ${e[1]} ${m[0]} ${m[1]}`; });
  for (let i = 0; i < 9; i++) { const w = zf(0, 6.283), r = zf(43, 52); tr += `<circle cx="${50 + Math.cos(w) * r}" cy="${50 + Math.sin(w) * r}" r="${zf(1.2, 3.6)}"/>`; }
  d.className = 'klatsch'; d.style.left = x + 'px'; d.style.top = y + 'px';
  d.innerHTML = `<svg viewBox="0 0 100 100"><g fill="#f6fbfe"><path d="${p}Z"/>${tr}</g><circle cx="47" cy="46" r="21" fill="#fff"/><path d="M34 40q14-14 30-6M38 62q16 10 28-4M48 48q8-4 12 2" stroke="#cfe0ea" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
  document.body.append(d); zisch(700, 180, .22, 1, 0, .8); puff(x, y, 60, 560);
  d.animate([{ transform: 'scale(.05)' }, { transform: 'scale(1.12)', offset: .09 }, { transform: 'scale(1)', offset: .14 }, { transform: 'translateY(8px)', opacity: 1, offset: .4 }, { transform: 'translateY(60vh) scale(.8,1.25)', opacity: 0 }], { duration: 2600, easing: 'ease-in' }).finished.finally(() => d.remove());
}
let frostUrl = '';
function maleFrost() { // Eisblumen in den Ecken des Startbilds
  const c = document.createElement('canvas'), d = Math.min(devicePixelRatio || 1, 2); c.width = B * d; c.height = H * d; const x = c.getContext('2d'); x.scale(d, d); x.strokeStyle = '#e6f5ff'; x.lineCap = 'round';
  const ast = (px, py, w, l, tiefe) => {
    if (l < 3) return; const n = 9; let ox = px, oy = py;
    for (let i = 1; i <= n; i++) {
      w += zf(-.05, .05); const nx = ox + Math.cos(w) * l / n, ny = oy + Math.sin(w) * l / n; x.globalAlpha = .5 * (1 - i / n * .75); x.lineWidth = tiefe ? .8 : 1.5; x.beginPath(); x.moveTo(ox, oy); x.lineTo(nx, ny); x.stroke();
      if (tiefe < 2) for (const v of [-1, 1]) ast(nx, ny, w + v * 1.05, l * .34 * (1.1 - i / n), tiefe + 1); ox = nx; oy = ny;
    }
  };
  const L = Math.min(B, H) * .36;
  [[0, 0, .785], [B, 0, 2.356], [0, H, -.785], [B, H, -2.356]].forEach(([ex, ey, w]) => { for (let k = -2; k <= 2; k++) ast(ex, ey, w + k * .33, L * zf(.65, 1) * (1 - Math.abs(k) * .1), 0); });
  // als Hintergrund statt eigener Ebene: das Startbild bleibt so eine einzige Fläche und der Schnee flüssig
  c.toBlob(b => { if (!b) return; const s = $('#start').style; if (frostUrl) URL.revokeObjectURL(frostUrl); frostUrl = URL.createObjectURL(b); s.setProperty('--frost', `url(${frostUrl})`); });
}
function staub() { return { a: 'staub', x: zf(B * .1, B * .9), y: zf(H * .1, H * .7), vx: zf(-5, 5), vy: zf(-9, -2), r: zf(.8, 2.2), l: zf(3, 7), m: 0 }; }
function funken(x, y, n, kraft) {
  for (let i = 0; i < (RUHIG ? n / 4 : n); i++) { const w = zf(0, 6.283), k = zf(.15, 1) * kraft; teile.push({ a: 'stern', x, y, vx: Math.cos(w) * k, vy: Math.sin(w) * k - kraft * .35, g: 210, r: zf(2, 7), l: zf(1.2, 3.2), m: 0, w: zf(0, 6), dw: zf(-5, 5), f: ['#ffe9a8', '#f0c868', '#fff', '#ffc9a0'][i & 3] }); }
}
function fetzen(x, y, n, farben) {
  for (let i = 0; i < (RUHIG ? n / 4 : n); i++) teile.push({ a: 'fetzen', x: x + zf(-60, 60), y: y + zf(-70, 60), vx: zf(-260, 260), vy: zf(-330, -30), g: 560, r: zf(5, 14), l: zf(1.2, 2.2), m: 0, w: zf(0, 6), dw: zf(-8, 8), f: farben[i % farben.length] });
}
// Sparmodus: schafft das Gerät keine 25 Bilder je Sekunde, ruhen Lichterfunkeln und 3D-Wackeln und es fallen weniger Flocken
let sparsam = false, tempo = 0, takte = 0;
function pruefeTempo(ms) {
  if (sparsam || document.hidden || ms > 400) return; takte++; if (takte < 15) return; tempo = tempo ? tempo * .95 + ms * .05 : ms;
  if (takte > 50 && tempo > 40) { sparsam = true; document.documentElement.classList.add('sparsam'); MENGE.schnee = 70; MENGE.stube = 20; welt?.laufe(false); }
}
function fxLauf(t) {
  pruefeTempo(t - letzt);
  const dt = Math.min((t - letzt) / 1000, .05); letzt = t; fc.clearRect(0, 0, B, H);
  wetter = lage(); const z = t / 1000, wind = Math.sin(z * .23) * 16 + Math.sin(z * .71) * 9 + Math.max(0, Math.sin(z * .37)) ** 8 * 95; // ab und zu eine Böe
  if (!RUHIG) {
    const anz = teile.reduce((n, p) => n + (p.a === 'schnee'), 0);
    for (let k = 0; k < 2 && anz + k < MENGE[wetter]; k++) if (Math.random() < .6) teile.push(flocke());
    if (wetter === 'stube' && Math.random() < .05) teile.push(staub());
  }
  const fensterY = H * .5, ziel = wetter === 'aus' ? 0 : wetter === 'stube' ? .7 : 1, wirbel = performance.now() - finger.z < 120;
  teile = teile.filter(p => {
    if (p.a === 'schnee') {
      p.s += (ziel - p.s) * Math.min(1, dt * 3); if (!ziel && p.s < .02) return false;
      if (wirbel) { const dx = p.x - finger.x, dy = p.y - finger.y, q2 = dx * dx + dy * dy; if (q2 < 16900) { const k = (1 - q2 / 16900) * .16; p.vx += finger.vx * k - dy * k * 5; p.vy += finger.vy * k + dx * k * 5; } }
      p.vx *= 1 - Math.min(1, 1.9 * dt); p.vy *= 1 - Math.min(1, 1.9 * dt);
      if (sog > 0) { const dx = p.x - B / 2, dy = p.y - fensterY; p.vx += dx * 9 * dt; p.vy += dy * 9 * dt; p.r *= 1 + 1.1 * dt; }
      p.px += dt * (.6 + p.t); p.w += p.dw * dt;
      p.x += (p.vx + wind * (.35 + p.t) + Math.sin(p.px) * 14) * dt; p.y += (p.vy + p.fall * (wetter === 'stube' ? .6 : 1)) * dt;
      if (p.y > H + 40) return false; if (!sog) { if (p.x > B + 50) p.x = -45; else if (p.x < -50) p.x = B + 45; }
      fc.globalAlpha = p.s * p.o; fc.save(); fc.translate(p.x, p.y); if (p.b !== WEICH && p.b !== NAH) { fc.rotate(p.w); fc.scale(.55 + .45 * Math.abs(Math.cos(p.px * .8)), 1); } const gr = wetter === 'stube' ? p.r * .72 : p.r; fc.drawImage(p.b, -gr, -gr, gr * 2, gr * 2); fc.restore(); return true;
    }
    p.m = (p.m || 0) + dt; p.vy += (p.g || 0) * dt; if (p.g) p.vx *= 1 - .7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.w = (p.w || 0) + (p.dw || 1) * dt;
    if (p.m > p.l || p.y > H + 20) return false;
    const rest = 1 - p.m / p.l; fc.save(); fc.translate(p.x, p.y);
    if (p.a === 'puff') { fc.globalAlpha = Math.min(1, rest * 1.6); fc.rotate(p.w); fc.drawImage(p.b, -p.r, -p.r, p.r * 2, p.r * 2); }
    else if (p.a === 'staub') { fc.globalAlpha = Math.sin(rest * Math.PI) * .8; fc.fillStyle = '#ffe2a0'; fc.beginPath(); fc.arc(0, 0, p.r, 0, 7); fc.fill(); }
    else {
      fc.globalAlpha = Math.min(1, rest * 2); fc.rotate(p.w); fc.fillStyle = p.f; fc.beginPath();
      if (p.a === 'stern') for (let i = 0; i < 8; i++) { const r = i & 1 ? p.r * .35 : p.r * 1.25; fc.lineTo(Math.cos(i * .785) * r, Math.sin(i * .785) * r); }
      else { fc.scale(1, Math.cos(p.w * 1.7)); fc.moveTo(-p.r, -p.r * .6); fc.lineTo(p.r * .7, -p.r * .8); fc.lineTo(p.r, p.r * .5); fc.lineTo(-p.r * .6, p.r * .8); }
      fc.fill();
    }
    fc.restore(); return true;
  });
  sog = Math.max(0, sog - dt); requestAnimationFrame(fxLauf);
}
fxMass(); maleFrost(); if (!RUHIG) for (let i = 0; i < 120; i++) teile.push(flocke(zf(0, H)));
requestAnimationFrame(fxLauf);

/* ---------- Lichtung ---------- */
// Lämpchen des Baums als [x, y] im Foto
const LAMPEN = [[.415,.262],[.493,.113],[.489,.100],[.508,.114],[.259,.529],[.534,.208],[.666,.397],[.440,.199],[.737,.563],[.581,.249],[.676,.412],[.348,.573],[.432,.331],[.678,.476],[.503,.157],[.308,.581],[.362,.322],[.558,.580],[.693,.568],[.482,.584],[.708,.516],[.461,.481],[.305,.463],[.438,.588],[.604,.321],[.697,.463]];
const BILD = 1536 / 2720; // Seitenverhältnis des Waldfotos
let BW = 0, BH = 0, welt = null;
const imBild = x => .5 + (x - .5) * BH * BILD / BW; // Foto-Koordinate -> Bühnen-Koordinate
function buehne() {
  BH = Math.max(innerHeight, 600); BW = Math.min(innerWidth, Math.round(BH * BILD));
  const b = $('#buehne'); b.style.width = BW + 'px'; b.style.height = BH + 'px'; $('#raum').classList.toggle('breit', innerWidth > BW + 20); $('#raum').classList.toggle('niedrig', BH > innerHeight); $('#raum').scrollTop = BH * .97 - innerHeight; // Querformat: direkt zu den Geschenken
 
  $('#lichter').innerHTML = LAMPEN.map(([x, y], i) => `<i style="left:${(imBild(x) * 100).toFixed(2)}%;top:${y * 100}%;--d:${(1.1 + (i * 37 % 23) / 11).toFixed(2)}s;animation-delay:-${(i * 53 % 31) / 10}s"></i>`).join('');
  $('#tiere').replaceChildren(...D.tiere.map(t => {
    const e = document.createElement('button'), [x, y, w, h] = t.kasten, l = imBild(x), r = imBild(x + w); e.setAttribute('aria-label', t.name);
    Object.assign(e.style, { left: l * 100 + '%', top: y * 100 + '%', width: (r - l) * 100 + '%', height: h * 100 + '%' });
    e.onclick = () => { document.querySelectorAll('.zettel').forEach(z => z.remove()); const z = document.createElement('div'); z.className = 'zettel'; z.textContent = t.satz; z.style.top = `calc(${y * 100}% - 6px)`; $('#buehne').append(z); const b2 = z.offsetWidth / 2 + 8; z.style.left = Math.max(b2, Math.min(BW - b2, (l + r) / 2 * BW)) + 'px'; setTimeout(() => z.remove(), 3500); const q = e.getBoundingClientRect(); puff(q.left + q.width / 2, q.top + q.height * .7, 14, 130); klang.gloeckchen(); brumm(15); };
    return e;
  }));
}
// Plätze unterm Baum: hinten 2, Mitte 3, vorn der Rest. [x, y der Standfläche, Breite]
function plaetze(n) {
  const v = n - 5, vorn = Array.from({ length: v }, (_, i) => [v > 3 ? .128 + i * .248 : .2 + i * .3, .868 + (i % 2 ? .014 : 0), v > 3 ? .212 : .23]);
  return [[imBild(.335), .672, .155], [imBild(.655), .674, .155], [.2, .752, .205], [.5, .742, .205], [.8, .756, .205], ...vorn];
}

/* ---------- Geschenke ---------- */
const PAPIER = [ // Grund, Muster, Band, Art, Breite, Höhe
  ['#b3263a', '#f7e4c4', '#f0c868', 'punkte', 150, 128], ['#f3e6cc', '#b3263a', '#b3263a', 'streifen', 172, 104], ['#7d8757', '#e9ecd2', '#fbf3e2', 'sterne', 128, 146],
  ['#e0a63c', '#fff1c9', '#8d1f33', 'karo', 176, 112], ['#24594a', '#f0c868', '#f0c868', 'sterne', 146, 134], ['#e8b7a8', '#fff6ec', '#8d1f33', 'punkte', 132, 120],
  ['#faf4e8', '#7d8757', '#7d8757', 'karo', 160, 122], ['#7a2f52', '#f5cfd0', '#f3e6cc', 'streifen', 134, 146], ['#33556b', '#f4f8fa', '#e8b7a8', 'sterne', 156, 126]
];
const zacken = (seite, x0, x1, y0) => { // gezackter Riss in der Mitte
  let p = `M${seite < 0 ? x0 : x1} ${y0}`; for (let y = y0, i = 0; y <= 204; y += 9, i++) p += `L${100 + (i % 2 ? 5 : -5) + (i % 3) * 2} ${y}`; return p + `L${seite < 0 ? x0 : x1} 204Z`;
};
let lauf = 0;
function paketSVG(i, offen) {
  const [a, b, band, art, w, h] = PAPIER[i % PAPIER.length], id = 'p' + (++lauf), x = 100 - w / 2, y = 200 - h, X = x + w;
  const muster = { punkte: `<circle cx="7" cy="7" r="2.800" fill="${b}"/><circle cx="18" cy="18" r="2.800" fill="${b}"/>`, streifen: `<path d="M0 0h8v22H0z" fill="${b}"/>`,
    karo: `<path d="M0 0h9v22H0zM0 0h22v9H0z" fill="${b}" opacity=".45"/>`, sterne: `<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="${b}"/>` }[art];
  const form = `<path d="M${x - 5} ${y}h${w + 10}v28h-5V200H${x}V${y + 28}h-5z" fill="url(#${id}m)"/><path d="M${x - 5} ${y}h${w + 10}v28h-5V200H${x}V${y + 28}h-5z" fill="url(#${id}s)"/><path d="M${x} ${y + 28}h${w}v7H${x}z" fill="#0003"/>`;
  const kopf = `<svg viewBox="0 0 200 210" aria-hidden="true"><defs><pattern id="${id}m" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 0h22v22H0z" fill="${a}"/>${muster}</pattern>
    <linearGradient id="${id}s"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1d0408" stop-opacity=".38"/></linearGradient>
    <linearGradient id="${id}g" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0"/><stop offset="1" stop-color="#ffe9a8"/></linearGradient>
    <clipPath id="${id}l"><path d="${zacken(-1, x - 8, X + 8, y - 2)}"/></clipPath><clipPath id="${id}r"><path d="${zacken(1, x - 8, X + 8, y - 2)}"/></clipPath></defs>
    <ellipse cx="100" cy="200" rx="${w / 2 + 14}" ry="8" fill="#0006"/>`;
  const karton = `<path d="M${x} ${y + 20}h${w}V200H${x}z" fill="#c99a64"/><path d="M${x} ${y + 20}h${w}V200H${x}z" fill="url(#${id}s)"/>`;
  const innen = `<path d="M${x} ${y + 21}l12-15h${w - 24}l12 15z" fill="#5f3b20"/>`;
  const licht = `<g class="glanz" ${offen ? 'opacity=".75"' : 'style="opacity:0"'}><path d="M${x + 8} ${y + 20}L${x - 22} ${y - 58}H${X + 22}L${X - 8} ${y + 20}z" fill="url(#${id}g)"/></g>`;
  if (offen) return kopf + innen + licht + karton +
    `<g transform="translate(${X - 8} 196) rotate(-68)"><path d="M0 0h${w * .62}v17H0z" fill="#b98650"/></g>
     <path d="M${x - 16} 203l14-15 12 9 15-7 9 13z" fill="${a}"/><path d="M${x + 38} 204l10-9 13 5 8-6 7 10z" fill="${b}"/>
     <path d="M${X - 52} 203q10-16 22-5t24-4" fill="none" stroke="${band}" stroke-width="5" stroke-linecap="round"/></svg>`;
  const dunkel = 'stroke="#0002" stroke-width="1.5"';
  return kopf + innen + licht + karton +
    `<g class="deckel"><path d="M${x - 5} ${y}h${w + 10}v28H${x - 5}z" fill="#d9ab74"/><path d="M${x - 5} ${y}h${w + 10}v28H${x - 5}z" fill="url(#${id}s)"/></g>
    <g class="pl"><g clip-path="url(#${id}l)">${form}</g></g><g class="pr"><g clip-path="url(#${id}r)">${form}</g></g>
    <g class="band"><path d="M91 ${y}h18V200H91z" fill="${band}"/><path d="M${x} ${y + 58}h${w}v15H${x}z" fill="${band}"/><path d="M91 ${y}h4V200h-4z" fill="#fff4"/><path d="M${x} ${y + 58}h${w}v3H${x}z" fill="#fff4"/></g>
    <g class="schleife"><path class="ende1" d="M98 ${y - 2}q-26 12-36 42l13-3 5 11q8-30 26-46z" fill="${band}" ${dunkel}/><path class="ende2" d="M102 ${y - 2}q26 12 36 42l-13-3-5 11q-8-30-26-46z" fill="${band}" ${dunkel}/>
    <path class="oehr1" d="M100 ${y}C62 ${y + 10} 34 ${y - 8} 44 ${y - 30}S88 ${y - 28} 100 ${y}z" fill="${band}" ${dunkel}/><path class="oehr2" d="M100 ${y}C138 ${y + 10} 166 ${y - 8} 156 ${y - 30}S112 ${y - 28} 100 ${y}z" fill="${band}" ${dunkel}/>
    <path class="oehr1" d="M92 ${y - 5}q-28 0-34-12 14-10 34 12z" fill="#0002"/><path class="oehr2" d="M108 ${y - 5}q28 0 34-12-14-10-34 12z" fill="#0002"/>
    <rect x="89" y="${y - 11}" width="22" height="19" rx="7" fill="${band}" ${dunkel}/></g></svg>`;
}
const DREH = [-4, 3, -2, 5, -3, 2, 4, -5, 3];
const plural = i => D.namen[i].includes('&');
function text(t, i) { const e = document.createElement('i'); return t.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, a, b) => plural(i) ? b : a); }
const istAdmin = () => D.admin && !probe;
function maleRaum() {
  buehne(); const offen = lies(), z = $('#geschenke'), n = D.namen.length, pl = plaetze(n); z.replaceChildren();
  // lange Namen nach vorn, wo mehr Platz ist
  const folge = D.namen.map((_, i) => i).sort((a, b) => D.namen[a].length - D.namen[b].length || a - b), liste = Array(n);
  folge.forEach((i, k) => { const [x, y, b] = pl[k]; liste[i] = { x, y, px: b * Math.min(BW, BH * .465), papier: PAPIER[i % 9], offen: offen.includes(i), meins: i === ich, dreh: [.42, -.38, .5, -.3, -.46, .36, -.42, .3, -.5][k % 9] }; });
  let kasten;
  try { welt ??= Drei.raum($('#welt')); kasten = welt.setze(liste, BW, BH); welt.laufe(!RUHIG && !sparsam && drin && $('#auspacken').hidden); }
  catch (e) { console.warn('3D nicht verfügbar', e); welt = null; kasten = liste.map(d => ({ l: d.x * BW - d.px / 2, t: d.y * BH - d.px, b: d.px, h: d.px })); }
  const m = kasten[ich]; Object.assign($('#aura').style, { left: m.l + m.b / 2 + 'px', top: m.t + m.h * .55 + 'px', width: m.b * 2.1 + 'px', height: m.b * 2.1 + 'px' }); $('#aura').hidden = offen.includes(ich);
  D.namen.forEach((name, i) => {
    const b = document.createElement('button'), o = offen.includes(i), q = kasten[i]; b.className = 'geschenk' + (i === ich ? ' meins' : '') + (o ? ' offen' : '');
    Object.assign(b.style, { left: q.l + 'px', top: q.t + 'px', width: q.b + 'px', height: q.h + 'px', zIndex: Math.round(liste[i].y * 100) }); b.style.setProperty('--r', DREH[i % 9] + 'deg');
    if (!welt) b.innerHTML = paketSVG(i, o); const s = document.createElement('b'); s.textContent = name.replace(' &', '\u00a0&'); b.append(s);
    b.setAttribute('aria-label', (o ? 'Geöffnetes Geschenk: ' : 'Geschenk für ') + name); b.onclick = () => tipp(i, b); z.append(b);
  });
  $('#ansage').textContent = offen.includes(ich) ? 'Frohe Weihnachten, ' + D.namen[ich] + '!' : text('Welches ist [deins|eures], ', ich) + D.namen[ich] + '?';
  $('#krippe').hidden = !offen.length; if (offen.length) insBild($('#krippe img'), 0, 1.5); zeig($('#krippe img'), 0, 'k');
  const a = $('#admin'); adminKnopf(); a.textContent = probe ? 'Ansicht: ' + D.namen[ich] : 'Admin'; $('#raum').classList.toggle('hatadmin', D.admin);
}
function tipp(i, el) {
  if (i !== ich) return santa(i, el);
  oeffne(i);
}
function oeffne(i) {
  anzeige = i; klang.gloeckchen();
  if (lies().includes(i)) brief(); else auspacken(i);
}
$('#krippe').onclick = () => { anzeige = lies().includes(ich) ? ich : lies()[0]; galerie(0); };

/* ---------- Ansichten mit Zurück-Taste ---------- */
const stapel = [];
// Admin-Knopf nur direkt am Baum: sonst läge er über "Zum Baum" und "Beenden"
const adminKnopf = () => { $('#admin').hidden = !D?.admin || stapel.length > 0 || $('#raum').matches('.vorher'); };
function auf(sel, zu) { $(sel).hidden = false; stapel.push(() => { $(sel).hidden = true; zu && zu(); }); history.pushState({ tiefe: stapel.length }, ''); adminKnopf(); }
const zurueck = (n = 1) => { n = Math.min(n, stapel.length); if (n) history.go(-n); };
addEventListener('popstate', e => { const t = e.state?.tiefe || 0; while (stapel.length > t) stapel.pop()(); adminKnopf(); });
document.querySelectorAll('.eins').forEach(b => b.onclick = () => zurueck());
document.querySelectorAll('.zumbaum').forEach(b => b.onclick = () => zurueck(9));
addEventListener('keydown', e => {
  if (e.key === 'Escape') zurueck();
  if (!$('#galerie').hidden && $('#raster').hidden && $('#kino').hidden) { if (e.key === 'ArrowRight') { e.preventDefault(); blaettern(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); blaettern(-1); } }
});

/* ---------- Falsches Geschenk ---------- */
let frech = 0;
const SPRUCH = ['Ho ho ho, Finger weg! Das hier gehört {n}.', 'Na, na, na! Auf dem Schild steht {n}. Das hab ich selbst geschrieben.', 'Schon wieder? [Deins|Eures] ist das, das so schön leuchtet!',
  'Rudolf hat das gesehen. Und Rudolf petzt.', 'Platsch! Und beim nächsten Mal [stehst du|steht ihr] auf der Unartig-Liste!', 'Also gut, einen Keks für die Ausdauer. Aber das Geschenk für {n} bleibt zu!'];
function santa(i, el) {
  el.classList.remove('nein'); void el.offsetWidth; el.classList.add('nein'); welt?.wackle(i); klang.hoho(); brumm([60, 60, 60]);
  $('#santatext').textContent = text(SPRUCH[Math.min(frech, 5)], ich).replace('{n}', D.namen[i].replace('&', 'und')); if (frech === 4) klatsch(); else puff(innerWidth / 2, innerHeight * .62); frech++; if (frech > 5) frech = 1;
  $('#santatrotzdem').hidden = !istAdmin(); $('#santatrotzdem').onclick = () => { zurueck(); setTimeout(() => oeffne(i), 250); };
  $('#santaok').textContent = text('Schon gut, ich suche meins|Schon gut, wir suchen unseres'.replace(/(.*)\|(.*)/, '[$1|$2]'), ich);
  auf('#santa'); $('#santaok').focus({ preventScroll: true });
}
$('#santaok').onclick = () => zurueck();
$('#santa').onclick = e => { if (e.target.id === 'santa') zurueck(); };

/* ---------- Auspacken: Schleife, Papier, Deckel, dann das Fotoshooting ---------- */
let stufe = -1, werk = null, sperre = false, zug = null, knister = 0, gang = 0;
const HINWEIS = ['Zieh an der Schleife', 'Reiß das Papier auf', 'Und jetzt: Deckel hoch!'];
const an = (el, k, o) => el.animate(k, { duration: 700, easing: 'cubic-bezier(.3,0,.7,1)', fill: 'forwards', ...o }).finished.catch(() => {});
async function sag(t, satz) { const a = $('#anleitung'); a.style.opacity = 0; if (!t) return; await warte(a.textContent ? 300 : 0); a.textContent = t; a.classList.toggle('satz', !!satz); a.style.opacity = 1; }
function flachesPaket(i) { // Ersatz ohne 3D
  const p = $('#paket'); p.innerHTML = paketSVG(i, false); const q = n => p.querySelector('.' + n), teile3 = [[q('schleife'), q('band')], [q('pl'), q('pr')], [q('deckel')]];
  return { stell(s, w, dx, dy = 0) { teile3[s].forEach((e, n) => { e.style.transform = s === 1 ? `translateX(${(n ? 1 : -1) * w * 18}px)` : `translateY(${-w * 20}px)`; }); }, loese: s => Promise.all(teile3[s].map((e, n) => an(e, [{ opacity: 1 }, { opacity: 0, transform: `translate(${n ? 90 : -90}px,${s === 2 ? -160 : 120}px)` }]))), senke() {}, ende() { p.innerHTML = ''; } };
}
function auspacken(i) {
  gang++; $('#shooting').hidden = true; $('#abzuege').replaceChildren(); $('#sucher').style.opacity = ''; $('#anleitung').textContent = '';
  auf('#auspacken', packWeg); $('#raum').classList.add('fern'); welt?.laufe(false);
  try { if (!welt) throw 0; werk = Drei.paket($('#nah'), PAPIER[i % 9], sparsam); } catch { werk = flachesPaket(i); }
  stufe = 0; sperre = true; sag(HINWEIS[0]); zeig($('#krippe img'), 0, 'k'); for (let k = 0; k < 5; k++) foto(k, 'g').catch(() => {});
  setTimeout(() => { sperre = false; }, 700);
}
function packWeg() {
  stufe = -1; gang++; zug = null; werk?.ende(); werk = null; const alt = $('#nah'), neu = alt.cloneNode(); alt.replaceWith(neu); // frische Leinwand fürs nächste Mal
  $('#raum').classList.remove('fern'); maleRaum(); welt?.laufe(!RUHIG && !sparsam);
}
const federn = () => {}; const stell = (p, dx, dy) => werk?.stell(stufe, p, dx, dy);
function zurueckfedern(p) { const st = stufe, t0 = performance.now(), f = t => { if (zug || sperre || stufe !== st) return; const u = Math.min(1, (t - t0) / 320), q = p * (1 - u) * Math.cos(u * 5); stell(Math.max(0, q), 0, 0); if (u < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
async function fertig() {
  if (sperre || stufe < 0) return; sperre = true; zug = null; const g = gang;
  const r = $('#paket').getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height * .5, st = stufe, pap = PAPIER[anzeige % 9];
  $('#anleitung').style.opacity = 0; brumm(st === 2 ? [20, 40, 90] : 25);
  if (st === 0) { klang.schleife(); funken(mx, r.top + r.height * .25, 18, 200); }
  if (st === 1) { klang.riss(); fetzen(mx, my, 46, [pap[0], pap[1], pap[0], '#fff7ea']); }
  if (st === 2) return offenbaren(mx, r, g);
  await werk.loese(st); if (g !== gang) return;
  stufe++; sag(HINWEIS[stufe]); sperre = false;
}
async function offenbaren(mx, r, g) {
  const weg = () => g !== gang, y = r.top + r.height * .4; klang.zauber(); merke(anzeige); werk.loese(2);
  funken(mx, y, 90, 520); puff(mx, y, 60, 480); setTimeout(() => { if (!weg()) funken(mx, y, 60, 380); }, 450);
  await warte(1000); if (weg()) return;
  // Die Geschichte: ein Fotoshooting. Fünf Auslöser, fünf Abzüge
  werk.senke(); const fuell = t => text(t, anzeige).replace('{kind}', D.kind).replace('{anzahl}', D.fotos.length).replace('{name}', D.namen[anzeige]);
  sag(fuell(D.geschichte[0]), true); $('#shooting').hidden = false; an($('#sucher'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: 'none' });
  await warte(2500); if (weg()) return;
  const lage3 = [[-7, -9, 6], [6, 8, -4], [-4, 6, 8], [5, -7, -7], [-1.5, 0, 0]];
  for (let k = 0; k < 5; k++) {
    const f = (4 - k) % D.fotos.length, url = await foto(f, 'g').catch(() => ''); if (weg()) return;
    const a = document.createElement('div'), im = new Image(), [w, dx, dy] = lage3[k], end = `translate(${dx}px,${dy}px) rotate(${w}deg)`; im.alt = ''; im.src = url; insBild(im, f, 1.5); a.append(im); await im.decode().catch(() => {}); if (weg()) return;
    klang.klick(); brumm(18); if (!RUHIG) an($('#blitz'), [{ opacity: .8 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
    $('#abzuege').append(a); an(a, [{ transform: 'scale(1.18)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .25 }, { transform: end, opacity: 1 }], { duration: 620, easing: 'ease-out' });
    await warte(k < 3 ? 820 : 950); if (weg()) return;
  }
  $('#sucher').style.opacity = 0; sag(fuell(D.geschichte[1]), true); funken(innerWidth / 2, innerHeight * .5, 50, 340); klang.landen();
  await warte(4200); if (weg()) return;
  // Der Stapel legt sich unter den Baum
  $('#anleitung').style.opacity = 0; $('#raum').classList.remove('fern'); maleRaum(); const kr = $('#krippe'); kr.style.visibility = 'hidden';
  an($('#nah'), [{ opacity: 1 }, { opacity: 0 }], { duration: 600 }); await warte(950); if (weg()) { kr.style.visibility = ''; return; }
  const s = $('#shooting'), zr = kr.getBoundingClientRect(), br = s.getBoundingClientRect();
  await an(s, [{ transform: 'translate(-50%,-50%)' }, { transform: `translate(-50%,-50%) translate(${zr.left + zr.width / 2 - br.left - br.width / 2}px,${zr.top + zr.height / 2 - br.top - br.height / 2}px) scale(${kr.offsetWidth / br.width}) rotate(-2deg)` }], { duration: RUHIG ? 200 : 1500, easing: 'cubic-bezier(.5,0,.2,1)' });
  kr.style.visibility = ''; s.hidden = true; s.getAnimations().forEach(a => a.cancel()); if (weg()) return;
  klang.landen(); funken(zr.left + zr.width / 2, zr.top + zr.height / 2, 36, 240); puff(zr.left + zr.width / 2, zr.bottom, 24, 170); $('#auspacken').hidden = true;
  await warte(2000); if (weg()) return;
  // Brief ersetzt das Auspacken im Verlauf, damit "Zurück" zum Baum führt
  stapel.pop(); packWeg(); $('#brief').hidden = false; schreibe(); stapel.push(() => { $('#brief').hidden = true; }); adminKnopf();
}
const ps = $('#auspacken');
ps.addEventListener('pointerdown', e => { if (sperre || stufe < 0) return; zug = { x: e.clientX, y: e.clientY, p: 0 }; try { ps.setPointerCapture(e.pointerId); } catch {}  });
ps.addEventListener('pointermove', e => {
  if (!zug || sperre) return; const dx = e.clientX - zug.x, dy = e.clientY - zug.y, weg = stufe === 2 ? Math.max(0, -dy) + Math.abs(dx) * .3 : Math.hypot(dx, dy);
  zug.p = Math.min(1, weg / (Math.min(innerWidth, 500) * .42)); stell(zug.p, dx, dy);
  if (stufe === 1 && Math.abs(zug.p - knister) > .07) { knister = zug.p; klang.knister(); }
  if (zug.p >= 1) fertig();
});
const los = e => { if (!zug || sperre) return; const p = zug.p; zug = null; if (p < .05 && e.type === 'pointerup' || p > .5) return fertig(); zurueckfedern(p); };
ps.addEventListener('pointerup', los); ps.addEventListener('pointercancel', los);
$('#paket').onclick = e => { if (e.detail === 0) fertig(); }; // Tastatur / Screenreader

/* ---------- Brief ---------- */
function schreibe() {
  const z = $('#brieftext'); z.replaceChildren();
  D.gruss.forEach((t, n) => { const e = document.createElement(n ? 'p' : 'h2'); if (n === D.gruss.length - 1) e.className = 'von'; e.textContent = text(t, anzeige).replace('{name}', D.namen[anzeige]); z.append(e); });
  $('#brief').scrollTop = 0;
}
function brief() { schreibe(); auf('#brief'); }
$('#briefzu').onclick = () => zurueck(); $('#zudenbildern').onclick = () => galerie(0);

/* ---------- Galerie ---------- */
const spur = $('#spur'); let pos = 0;
function baueGalerie() {
  spur.replaceChildren(...D.fotos.map((f, i) => { const s = document.createElement('div'); s.className = 'bild'; s.innerHTML = `<div style="--a:${f.w / f.h};--r:${[-.8, .7, -.4, 1][i % 4]}deg"><img alt="Bild ${i + 1}"></div>`; return s; }));
  $('#kacheln').replaceChildren(...D.fotos.map((f, i) => { const b = document.createElement('button'); b.innerHTML = `<img alt="Bild ${i + 1} öffnen">`; b.onclick = () => { zurueck(); springe(i, 'instant'); }; insBild(b.firstChild, i, 1); return b; }));
  $('#alle').textContent = `Alle ${D.fotos.length}`;
}
function stand() {
  pos = Math.max(0, Math.min(D.fotos.length - 1, Math.round(spur.scrollLeft / (spur.clientWidth || 1)))); $('#zaehler').textContent = `${pos + 1} von ${D.fotos.length}`;
  $('#zurueck').style.visibility = pos ? '' : 'hidden'; $('#weiter').style.visibility = pos < D.fotos.length - 1 ? '' : 'hidden';
  [0, 1, -1, 2].forEach(k => { const e = spur.children[pos + k]; if (e) zeig(e.querySelector('img'), pos + k, 'g'); });
}
const springe = (i, b = RUHIG ? 'instant' : 'smooth') => spur.scrollTo({ left: i * spur.clientWidth, behavior: b });
const blaettern = d => springe(Math.max(0, Math.min(D.fotos.length - 1, pos + d)));
function galerie(i) { auf('#galerie'); springe(i, 'instant'); stand(); }
spur.addEventListener('scroll', stand, { passive: true });
$('#zurueck').onclick = () => blaettern(-1); $('#weiter').onclick = () => blaettern(1);
$('#alle').onclick = async () => { auf('#raster'); $('#raster').scrollTop = 0; const im = [...$('#kacheln').querySelectorAll('img')]; for (let i = 0; i < im.length; i += 4) await Promise.all(im.slice(i, i + 4).map((e, k) => zeig(e, i + k, 'k'))); };

/* ---------- Film ---------- */
let film = 0, wach;
function fahrt(f, W, H) { // Anfang und Ende als Lage des Fotos auf dem Bildschirm
  const passt = Math.min(W / f.w, H / f.h), fuellt = Math.max(W / f.w, H / f.h), nah = Math.min(fuellt * 1.14, passt / .66), weit = nah > fuellt ? fuellt : Math.max(passt, nah * .8);
  return [weit, nah].map(s => { const w = f.w * s, h = f.h * s, lage = (m, g, B) => g > B ? grenze(B / 2 - m * g, B - g, 0) : (B - g) / 2; return { w, h, x: lage(f.x, w, W), y: lage(f.y, h, H) }; });
}
function hauch(im) { // weicher Hintergrund aus demselben Foto
  const c = document.createElement('canvas'); c.width = 24; c.height = 24; c.className = 'hauch'; c.getContext('2d').drawImage(im, 0, 0, 24, 24); return c;
}
$('#film').onclick = async () => {
  const nr = ++film, l = $('#leinwand'); l.replaceChildren(); $('#abspann').hidden = true;
  auf('#kino', () => { film++; l.replaceChildren(); try { wach?.release(); } catch {} });
  try { wach = await navigator.wakeLock?.request('screen'); } catch {}
  let alt;
  for (let i = 0; i < D.fotos.length; i++) {
    let url; try { url = await foto(i, 'g'); } catch { continue; }
    if (nr !== film) return; if (i + 1 < D.fotos.length) foto(i + 1, 'g').catch(() => {});
    const im = new Image(); im.alt = ''; im.src = url; await im.decode().catch(() => {}); if (nr !== film) return;
    // Fahrt immer auf das Gesicht zu oder davon weg; es bleiben stets mindestens zwei Drittel des Fotos im Bild
    const szene = document.createElement('div'), [von, nach] = fahrt(D.fotos[i], innerWidth, innerHeight), v = i % 2, dauer = 7000; szene.className = 'szene'; szene.append(hauch(im), im); l.append(szene);
    im.style.width = von.w + 'px'; im.style.height = von.h + 'px'; const T = a => `translate(${a.x}px,${a.y}px) scale(${a.w / von.w})`;
    im.animate([{ transform: T(v ? nach : von) }, { transform: T(v ? von : nach) }], { duration: dauer, easing: 'ease-in-out', fill: 'forwards' }); szene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, fill: 'forwards' });
    const weg = alt; alt = szene; setTimeout(() => weg?.remove(), 1200); await warte(dauer - 1200); if (nr !== film) return;
  }
  alt?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, fill: 'forwards' }); $('#abspann').hidden = false; funken(innerWidth / 2, innerHeight / 2, 80, 420);
};

/* ---------- Admin ---------- */
$('#admin').onclick = () => {
  const z = $('#ansichten'); z.replaceChildren(); const knopf = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { f(); frech = 0; zurueck(); maleRaum(); }; z.append(b); };
  if (probe) knopf('Probe beenden', () => { probe = false; ich = D.ich; });
  D.namen.forEach((n, i) => { if (i !== D.ich) knopf(n, () => { probe = true; ich = i; }); });
  auf('#adminblatt');
};
$('#allezu').onclick = () => { notfall = {}; try { Object.keys(localStorage).filter(k => k.startsWith(PRE)).forEach(k => localStorage.removeItem(k)); } catch {} zurueck(); maleRaum(); };

/* ---------- Los geht's ---------- */
$('#rein').onclick = () => {
  tonAn(); klang.gloeckchen(); $('#raum').removeAttribute('aria-hidden'); $('#start').classList.add('rein'); $('#raum').classList.remove('vorher'); adminKnopf();
  sog = RUHIG ? 0 : 1.3; if (!RUHIG) zisch(300, 1500, 1.2, .25); setTimeout(() => { drin = true; welt?.laufe(!RUHIG && !sparsam); }, RUHIG ? 0 : 1100); setTimeout(() => { $('#start').hidden = true; }, RUHIG ? 50 : 1500);
};
addEventListener('hashchange', () => location.reload());
let rt; addEventListener('resize', () => { clearTimeout(rt); const p = pos; rt = setTimeout(() => { fxMass(); if (!drin) maleFrost(); if (D) { if ($('#auspacken').hidden) maleRaum(); if (!$('#galerie').hidden) springe(p, 'instant'); } }, 180); });
(async () => {
  tonBild(); history.replaceState({ tiefe: 0 }, '');
  const token = location.hash.slice(1).trim().toLowerCase(), klage = (a, b) => { $('#startname').textContent = a; $('#starthinweis').textContent = b; };
  const kaputt = () => klage('Hier fehlt noch ein Stück vom Link', 'Bitte tippe noch einmal direkt auf den Link in deiner Nachricht.');
  if (!/^[a-z0-9]{22}$/.test(token)) return kaputt();
  try {
    const id = [...new Uint8Array(await sha('id:' + token))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
    D = JSON.parse(new TextDecoder().decode(await hole('t/' + id, await alsKey(await sha('key:' + token)), { cache: 'no-cache' })));
    FK = await alsKey(Uint8Array.from(D.fk.match(/../g), h => parseInt(h, 16)));
  } catch (e) { if (e.status === 404) return kaputt(); klage('Der Schlitten steckt im Schnee', 'Bitte prüfe die Internetverbindung und lade die Seite neu.'); return; }
  // Musik zuerst laden, damit sie beim Tippen bereitliegt; bei langsamem Netz höchstens 4 s auf sie warten
  const mus = ladeMusik().catch(() => {});
  ich = D.ich; await Promise.all([Promise.race([mus, warte(4000)]), document.fonts?.ready, $('.wald').decode().catch(() => {})]); baueGalerie(); maleRaum(); $('#kindname').textContent = D.kind;
  $('#startname').textContent = `Für ${D.namen[ich].replace('&', 'und')} liegt etwas unter dem Baum`; $('#rein').hidden = false; $('#starthinweis').textContent = 'Am schönsten mit Ton';
  zeig($('#krippe img'), 0, 'k');
  for (let i = 1; i < D.musik.length; i++) await ladeLied(i).catch(() => {});
})();
