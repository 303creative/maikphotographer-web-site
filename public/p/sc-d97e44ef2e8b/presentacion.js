/* Structure Club 2027: diapositivas en HTML y piezas en 3D (three.js).
   Cada diapositiva indica en POSES dónde va cada pieza; el resto se anima solo. */
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const blobs = {}, A = n => {
  const d = window.ARCHIVOS && window.ARCHIVOS[n]; if (!d) return n; if (!d.startsWith('data:video')) return d;
  if (!blobs[n]) { const b = atob(d.slice(d.indexOf(',') + 1)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); blobs[n] = URL.createObjectURL(new Blob([u], { type: 'video/mp4' })); }
  return blobs[n];   // Safari no reproduce vídeo desde una dirección data:
};   // la versión de un solo archivo trae las imágenes dentro
const slides = $$('.slide'), N = slides.length;
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const vertical = () => innerWidth / innerHeight < 1.0001;
const PI = Math.PI, DUR = 680;                       // 600-700 ms: entrada de prenda y expansión de fotos
const CURVA = 'cubic-bezier(.2,.75,.15,1)';
let actual = -1, foto = false;
const vista = {}, elegido = { precio: 'boxy' };      // cara visible de cada prenda y modelo de la pantalla de precios

/* ---------- fondos: fotos, vídeos y colores ---------- */
const fondos = $('#fondos'), capas = {};
function capa(clave, src, video, clase, color) {
  if (capas[clave]) return capas[clave];
  const d = document.createElement('div'); d.className = 'capa ' + (clase || '');
  if (src) { const im = document.createElement('img'); im.alt = ''; im.src = A(src); d.append(im); }
  if (color) d.style.background = color;
  if (video && !quieto) {
    const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto';
    v.style.opacity = 0; v.addEventListener('playing', () => v.style.opacity = 1, { once: true }); v.src = A(video); d.append(v);
  }
  fondos.append(d); return capas[clave] = d;
}
let capaVista = null, turno = 0;
const soltarCapa = c => { c.getAnimations().forEach(a => a.cancel()); c.classList.remove('ver'); c.style.zIndex = ''; const v = $('video', c); if (v) v.pause(); };
// origen: rectángulo de la miniatura. cerrar: la foto vuelve a su miniatura y descubre lo que hay debajo
function verCapa(d, dir, origen, cerrar) {
  if (d === capaVista) return; const vieja = capaVista, mio = ++turno; capaVista = d;
  for (const c of Object.values(capas)) if (c !== d && c !== vieja) soltarCapa(c);   // se cancela cualquier transición a medias
  if (vieja) { vieja.getAnimations().forEach(a => a.cancel()); vieja.style.zIndex = cerrar ? 2 : 1; }
  d.getAnimations().forEach(a => a.cancel()); d.style.zIndex = cerrar ? 1 : 2; d.classList.add('ver'); const v = $('video', d); if (v) v.play().catch(() => {});
  if (quieto || !vieja) { if (vieja) soltarCapa(vieja); return; }
  const r = origen, corte = r ? `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 12px)` : dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', todo = r ? 'inset(0px 0px 0px 0px round 0px)' : 'inset(0 0 0 0%)', nada = dir > 0 || r ? todo : 'inset(0 0% 0 0)';
  const a = cerrar ? vieja.animate([{ clipPath: nada }, { clipPath: corte }], { duration: DUR, easing: CURVA, fill: 'forwards' }) : d.animate([{ clipPath: corte }, { clipPath: nada }], { duration: DUR, easing: CURVA });
  a.onfinish = () => { if (mio === turno) soltarCapa(vieja); };
}
const solida = s => capa('color:' + s.id, null, null, 'solida', s.dataset.mitad && !vertical() ? `linear-gradient(90deg,${s.dataset.bg} 50%,${s.dataset.mitad} 50%)` : s.dataset.bg);
function capaDe(s) {
  if (s.dataset.mitad && capas['color:' + s.id]) capas['color:' + s.id].style.background = vertical() ? s.dataset.bg : `linear-gradient(90deg,${s.dataset.bg} 50%,${s.dataset.mitad} 50%)`;
  if (foto && s.dataset.alt) return capa('puesta:' + s.id, s.dataset.alt, null, s.id === 'barrel' ? 'crema' : '');
  if (s.id === 'cita' && vertical()) return solida(s);
  return s.dataset.foto ? capa(s.id, s.dataset.foto, s.dataset.video, s.dataset.capa || (s.id === 'portada' ? 'baja' : '')) : solida(s);
}

/* ---------- escena 3D ---------- */
let gl = null;
const PRENDAS = ['boxy', 'striped', 'henley', 'denim', 'pantcafe', 'pantnegro'], VENTA = PRENDAS.slice(0, 4);
const T = window.THREE;
const obj = {};             // piezas por nombre
const V = { alto: 5.36, ancho: 9.5 };   // tamaño visible en z=0
let rejilla = null, barras = null;

// x, y: fracción de media pantalla. s: altura respecto a la pantalla. ry: giro (π = espalda)
const p = (x, y, s, ry = 0, extra = {}) => ({ x, y, s, ry, rx: 0, rz: 0, z: 0, ...extra });
const cara = n => vista[n] === 'espalda' ? PI : 0;
// la prenda siguiente asoma en la esquina; al avanzar, crece hasta el centro
const SIGUE = { boxy: 'striped', striped: 'henley', henley: 'denim' };
const mini = (n, x, y, s) => SIGUE[n] ? { [SIGUE[n]]: p(x, y, s, PI, { rz: -.12, mini: 1 }) } : {};
const ficha = n => ({ h: vista[n] === 'detalle' ? { [n]: p(.54, -.5, 1.02, 0, { libre: 1 }) } : { [n]: p(.2, 0, .68, cara(n)), ...mini(n, .84, -.52, .2) }, v: { [n]: p(0, .4, .5, cara(n)), ...mini(n, .76, .84, .115) } });
const POSES = {
  portada:   () => ({ h: { tag: p(.08, .12, .62, -.22) }, v: { tag: p(.12, .36, .46, -.22) } }),
  nace:      () => ({ h: { henley: p(.4, 0, .74, cara('nace')) }, v: { henley: p(0, .4, .5, cara('nace')) } }),
  boxy: () => ficha('boxy'), striped: () => ficha('striped'), henley: () => ficha('henley'), denim: () => ficha('denim'),
  precio:    () => ({ h: { [elegido.precio]: p(.57, 0, .54, 0) }, v: { [elegido.precio]: p(0, .66, .3, 0) } }),
  barrel:    () => ({ h: { pantcafe: p(.2, 0, .8, .35), pantnegro: p(.58, -.03, .8, -.3, { z: -.5 }) }, v: { pantcafe: p(-.32, .4, .42, .3), pantnegro: p(.34, .4, .42, -.3) } }),
  empaque:   () => ({ h: { bolsa: p(.2, .12, .74, -.28, { rz: .04, z: -.6 }), tag: p(.55, .36, .5, .32, { rz: -.08, z: .3 }), cuero: p(.83, .4, .46, -.35, { rz: .06 }), gracias: p(.7, -.44, .4, -.25, { rz: -.07, z: .6 }), cuello: p(.33, -.74, .15, .25, { rz: .06, z: .8 }) },
               v: { bolsa: p(-.3, .56, .36, .25), tag: p(.38, .66, .24, -.3, { rz: -.08, z: .4 }), gracias: p(.44, .36, .17, -.2, { rz: .08, z: .6 }), cuello: p(-.5, .27, .09, .2, { z: .8 }) } }),
  gestion:   () => ({ h: innerHeight < 541 ? {} : { bolsa: p(0, .04, .56, .25, { rz: -.05 }) }, v: {} }),
  aniversario: () => ({ h: innerHeight < 541 ? {} : { tag: p(.78, .5, .4, .35) }, v: {} }),
};

function iniciar3D() {
  if (!T) throw new Error('three.js no está disponible');
  gl = new T.WebGLRenderer({ canvas: $('#escena'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const escena = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60); cam.position.z = 10;
  escena.add(new T.HemisphereLight(0xffffff, 0xd8d2ca, 2.1));
  const sol = new T.DirectionalLight(0xffffff, 1.7); sol.position.set(-4, 5, 7); escena.add(sol);
  const contra = new T.DirectionalLight(0xffe2d0, 1.3); contra.position.set(6, 2, -3); escena.add(contra);

  const carga = { total: 0, hechas: 0 };
  const lector = new T.TextureLoader();
  const imagen = n => { carga.total++; return new Promise((ok, mal) => lector.load(A(`img/${n}.webp`), t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; carga.hechas++; $('#carga i').style.width = 100 * carga.hechas / 20 + '%'; ok(t); }, undefined, mal)); };

  /* Volumen de tela: la distancia al borde de la foto se convierte en grosor. */
  const R = 150;
  function relieve(img, radio, fuerza) {
    const F = 2, G = R * F, c = document.createElement('canvas'); c.width = c.height = G; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, G, G); const a = x.getImageData(0, 0, G, G).data, f = new Float32Array(G * G), D = Math.SQRT2;
    for (let i = 0; i < G * G; i++) f[i] = a[i * 4 + 3] > 128 ? 1e4 : 0;
    for (let y = 1; y < G; y++) for (let q = 1; q < G - 1; q++) { const i = y * G + q; if (f[i]) f[i] = Math.min(f[i], f[i - 1] + 1, f[i - G] + 1, f[i - G - 1] + D, f[i - G + 1] + D); }
    for (let y = G - 2; y >= 0; y--) for (let q = G - 2; q > 0; q--) { const i = y * G + q; if (f[i]) f[i] = Math.min(f[i], f[i + 1] + 1, f[i + G] + 1, f[i + G + 1] + D, f[i + G - 1] + D); }
    const d = new Float32Array(R * R);
    for (let y = 0; y < R; y++) for (let q = 0; q < R; q++) { let m = 0; for (let b = 0; b < F; b++) for (let e = 0; e < F; e++) m += f[(y * F + b) * G + q * F + e]; d[y * R + q] = m / (F * F * F); }
    // se suaviza también por fuera de la silueta: así el borde queda recto y no en escalera
    let h = d.map(v => fuerza * (1 - Math.exp(-v / radio)));
    for (let k = 0; k < 22; k++) { const g = h.slice(); for (let y = 1; y < R - 1; y++) for (let q = 1; q < R - 1; q++) { const i = y * R + q; g[i] = (h[i] * 2 + h[i - 1] + h[i + 1] + h[i - R] + h[i + R]) / 6; } h = g; }
    h = h.map(v => v - fuerza * .1);
    const s = document.createElement('canvas'); s.width = s.height = 40; const sx = s.getContext('2d'); sx.drawImage(img, 4, 4, 32, 32);
    const sd = sx.getImageData(0, 0, 40, 40); for (let i = 0; i < 1600; i++) sd.data[i * 4] = sd.data[i * 4 + 1] = sd.data[i * 4 + 2] = 0;
    for (let k = 0; k < 2; k++) { const o = sd.data.slice(); for (let y = 1; y < 39; y++) for (let q = 1; q < 39; q++) { let m = 0; for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) m += o[((y + b) * 40 + q + e) * 4 + 3]; sd.data[(y * 40 + q) * 4 + 3] = m / 9; } }
    sx.putImageData(sd, 0, 0); return { h, d, sombra: new T.CanvasTexture(s) };
  }
  const reloj = { value: 0 };
  function tela(t, brisa, viento) {
    const m = new T.MeshPhongMaterial({ map: t, specular: 0x0a0a0a, shininess: 12, alphaTest: .5, side: T.FrontSide });
    m.alphaToCoverage = true;
    m.onBeforeCompile = s => {
      s.uniforms.uT = reloj; s.uniforms.uB = brisa; s.uniforms.uV = viento;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uB,uV;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float lado=sign(normal.z+.0001); float bajo=smoothstep(.45,-.5,position.y);
          transformed.z+=lado*0.+ (sin(position.x*7.+uT*1.3)*.008+sin(position.y*6.-uT*1.7+position.x*3.)*.010)*uB*(.35+bajo);
          transformed.z+=uV*(position.x*position.x*1.1+bajo*.25);`);
    };
    return m;
  }
  function malla(img, tex, radio, fuerza, mat, detras) {
    const r = relieve(img, radio, fuerza), g = new T.PlaneGeometry(1, 1, R - 1, R - 1), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), pliegue = Math.min(1, r.d[i] / 14) * (Math.sin(x * 19 + Math.sin(y * 5) * 1.6) * .35 + Math.sin(x * 9 - y * 11) * .4) * fuerza * .16;
      P.setZ(i, r.h[i] + pliegue);
    }
    g.computeVertexNormals();
    if (detras) { g.rotateY(PI); }
    return { m: new T.Mesh(g, mat), r };
  }
  const nuevo = (n, grupo, alto) => {
    const o = { n, g: new T.Group(), giro: grupo, alto, pos: null, vel: {}, meta: null, dentro: false, drag: 0, dv: 0, espera: 0, brisa: { value: 1 }, viento: { value: 0 } };
    o.g.add(grupo); o.g.visible = false; escena.add(o.g); return obj[n] = o;
  };
  function sombra(o, tex, ancho, alto, op) {
    const s = new T.Mesh(new T.PlaneGeometry(ancho * 1.25, alto * 1.25), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false }));
    s.position.set(.07, -.075, -.34); s.renderOrder = -1; o.g.add(s); o.sombra = s;
  }
  async function prenda(n) {
    const [f, b] = await Promise.all([imagen(n + '_f'), imagen(n + '_b')]), grupo = new T.Group(), pant = n.startsWith('pant');
    const o = nuevo(n, grupo, pant ? .93 : .7);
    const a = malla(f.image, f, pant ? 13 : 15, pant ? .062 : .066, tela(f, o.brisa, o.viento)), c = malla(b.image, b, pant ? 13 : 15, pant ? .062 : .066, tela(b, o.brisa, o.viento), true);
    grupo.add(a.m, c.m); sombra(o, a.r.sombra, 1, 1, .34); o.tex = f; o.texB = b;
  }
  function formaRect(w, h, r, hueco) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    if (hueco) { const q = new T.Path(); q.absarc(hueco[0], hueco[1], hueco[2], 0, PI * 2, true); s.holes.push(q); }
    return s;
  }
  function carton(o, w, f, b, r, borde, hueco, grueso = .016) {
    const g = new T.ExtrudeGeometry(formaRect(w, 1, r, hueco), { depth: grueso, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, -grueso / 2);
    o.giro.add(new T.Mesh(g, new T.MeshStandardMaterial({ color: borde, roughness: .8 })));
    const cara = (t, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, 1), new T.MeshPhongMaterial({ map: t, alphaTest: .5, specular: 0x141414, shininess: 40 })); m.position.z = z; m.rotation.y = ry; o.giro.add(m); };
    cara(f, grueso / 2 + .0015, 0); cara(b || f, -grueso / 2 - .0015, PI);
  }
  const sombraRect = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); if (x.roundRect) x.roundRect(1 + i, 1 + i, 62 - i * 2, 62 - i * 2, 10); else x.rect(1 + i, 1 + i, 62 - i * 2, 62 - i * 2); x.fill(); } return new T.CanvasTexture(c); })();

  async function piezas() {
    const [tf, tb, gf, gb, bo, cn, cb, cu] = await Promise.all(['tag_f', 'tag_b', 'gracias_f', 'gracias_b', 'bolsa', 'cuello_n', 'cuello_b', 'cuero'].map(imagen));
    const prop = t => t.image.width / t.image.height;
    let o = nuevo('tag', new T.Group(), 1); const hy = .5 - (246 - 152) / 1196;
    carton(o, prop(tf), tf, tb, .03, 0x2a2a2a, [0, hy, .032]); sombra(o, sombraRect, prop(tf), 1, .45);
    const curva = k => new T.CatmullRomCurve3([[.0, hy + .03, .012], [.035 * k, hy + .1, .03], [.05 * k, hy + .32, .0], [.02 * k, hy + 1.1, -.04], [0, hy + 2.6, 0]].map(v => new T.Vector3(...v)));
    const hilo = new T.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 1 }); o.hilo = new T.Group();
    for (const k of [1, -1]) o.hilo.add(new T.Mesh(new T.TubeGeometry(curva(k), 40, .0045, 6), hilo)); o.giro.add(o.hilo);
    o = nuevo('gracias', new T.Group(), 1); carton(o, prop(gf), gf, gb, .03, 0x3a3a3a); sombra(o, sombraRect, prop(gf), 1, .45);
    o = nuevo('cuello', new T.Group(), 1); carton(o, prop(cn), cn, cb, .03, 0x222222, null, .02); sombra(o, sombraRect, prop(cn), 1, .45);
    o = nuevo('cuero', new T.Group(), 1); carton(o, prop(cu), cu, null, .006, 0x101010, null, .03); sombra(o, sombraRect, prop(cu), 1, .45);
    // bolsa con cuerpo: misma técnica que la tela
    o = nuevo('bolsa', new T.Group(), 1); const bw = prop(bo), mb = tela(bo, { value: .25 }, o.viento); mb.specular.set(0x3a3a3a); mb.shininess = 55;
    const a = malla(bo.image, bo, 16, .05, mb), atras = tela(bo, { value: .25 }, o.viento); atras.map = null; atras.color.set(0x101010); atras.alphaTest = 0;
    a.m.scale.x = bw; o.giro.add(a.m); const back = new T.Mesh(new T.ShapeGeometry(formaRect(bw * .985, .99, .035)), new T.MeshStandardMaterial({ color: 0x101010, roughness: .5, side: T.BackSide })); o.giro.add(back);
    sombra(o, sombraRect, bw, 1, .5);
  }

  /* unidades del lote: siluetas neutras en modo promedio, prendas exactas en modo por modelo */
  const siluetaGenerica = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); [[44, 22], [56, 30], [72, 30], [84, 22], [120, 44], [108, 70], [94, 62], [94, 110], [34, 110], [34, 62], [20, 70], [8, 44]].forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = '#fff'; x.stroke(); x.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  function crearRejilla() {
    const g = new T.Group(), geo = new T.PlaneGeometry(1, 1), inst = (t, n) => { const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ map: t, alphaTest: .5 }), n); m.frustumCulled = false; g.add(m); return m; };
    const neutra = inst(siluetaGenerica, 60), reales = VENTA.map((n, k) => inst(obj[n].tex, LOTES[60].st[k]));
    g.visible = false; escena.add(g); rejilla = { g, neutra, reales, op: 0, e: Array.from({ length: 60 }, () => ({ s: 0, r: 0, x: 0, y: 0, c: new T.Color(0xaaa294), ya: false })) };
  }
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), P3 = new T.Vector3(), S3 = new T.Vector3(), TINTA = { entregada: new T.Color(0x141414), reservada: new T.Color(0xa81e22), libre: new T.Color(0xb1a898) };
  let mosaico = { k: '', m: [] };   // qué modelo ocupa cada hueco
  function repartir() {
    const k = sim.lote + sim.modo, st = LOTES[sim.lote].st; if (mosaico.k === k) return mosaico.m; const m = st.flatMap((u, j) => Array.from({ length: u }, (_, c) => [j, (c + .5) / u]));
    if (sim.modo === 'media') m.sort((a, b) => a[1] - b[1] || a[0] - b[0]); mosaico = { k, m: m.map(x => x[0]) }; return mosaico.m;
  }
  function moverRejilla(dt) {
    const R = rejilla, on = slides[actual]?.id === 'retorno'; R.op = on ? Math.min(1, R.op + dt / (quieto ? .001 : .68)) : 0; R.g.visible = on; if (!on) { R.e.forEach(e => e.ya = false); return; }
    const v = vertical(), L = LOTES[sim.lote], cols = sim.lote === 36 ? 9 : 10, filas = sim.lote / cols, w = v ? V.ancho * .9 : V.ancho * .43, paso = Math.min(w / cols, (v ? V.alto * .2 : V.alto * .72) / (filas * .92)), cx = v ? 0 : V.ancho * .255, cy = v ? V.alto * .355 : V.alto * .03;
    const estado = estados(), k = quieto ? 1 : 1 - Math.exp(-dt * 9), cuenta = [0, 0, 0, 0], reparto = repartir();
    for (let i = 0; i < 60; i++) {
      const e = R.e[i], hay = i < sim.lote, x = cx + (i % cols - (cols - 1) / 2) * paso, y = cy + ((filas - 1) / 2 - Math.floor(i / cols)) * paso * .92;
      const q = hay ? estado[i] : 'libre', real = q === 'entregada'; if (!e.ya) { e.x = x; e.y = y; e.ya = true; } e.x += (x - e.x) * k; e.y += (y - e.y) * k;
      e.s += ((hay && !real ? (q === 'libre' ? .7 : .95) : 0) - e.s) * k; e.r += ((hay && real ? 1.12 : 0) - e.r) * k; e.c.lerp(TINTA[q], k); P3.set(e.x, e.y, 0);
      const f = Math.min(1, Math.max(0, R.op * 1.6 - i / 100)); R.neutra.setMatrixAt(i, M4.compose(P3, Q, S3.setScalar(Math.max(.0001, paso * e.s * f)))); R.neutra.setColorAt(i, e.c);
      if (hay) { const mod = reparto[i], c = cuenta[mod]++; P3.z = .02; R.reales[mod].setMatrixAt(c, M4.compose(P3, Q, S3.setScalar(Math.max(.0001, paso * e.r * f)))); }
    }
    R.reales.forEach((m, j) => { for (let c = cuenta[j]; c < m.count; c++) m.setMatrixAt(c, M4.makeScale(.0001, .0001, .0001)); m.instanceMatrix.needsUpdate = true; });
    R.neutra.instanceMatrix.needsUpdate = true; R.neutra.instanceColor.needsUpdate = true;
  }

  /* barras del capital: desembolso y fondo para imprevistos, siempre separados */
  function crearBarras() {
    const D = [[36, [1482.48, 300], '$1,782.48'], [60, [2321.64, 300], '$2,621.64']], C = [0x141414, 0xa2988a], g = new T.Group(), geo = new T.BoxGeometry(1, 1, 1);
    barras = { g, op: 0, col: D.map(([u, partes, total]) => {
      const c = new T.Group(); let y = 0; for (const [k, val] of partes.entries()) { const h = val / 2621.64, m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: C[k], roughness: .7 })); m.scale.set(1, h - .012, 1); m.position.y = y + h / 2 + (k ? .02 : 0); y += h; c.add(m); }
      g.add(c); const s = [document.createElement('span'), document.createElement('span')]; s[0].textContent = total; s[1].innerHTML = `${u}<small>prendas</small>`; $('#rotulos').append(...s); return { c, y: y + .02, s };
    }) }; escena.add(g);
    const ley = document.createElement('div'); ley.className = 'ley'; ley.innerHTML = [['#141414', 'Desembolso del lote'], ['#a2988a', 'Fondo para imprevistos']].map(([c, n]) => `<i style="background:${c}"></i>${n}`).join('<br>'); $('#rotulos').append(ley);
  }
  function moverBarras(dt) {
    const on = slides[actual]?.id === 'capital', v = vertical(); barras.op = on ? Math.min(1, barras.op + dt / (quieto ? .001 : .68)) : 0; barras.g.visible = on; if (!on) return;
    const alto = v ? V.alto * .24 : V.alto * .56, an = v ? V.ancho * .2 : V.ancho * .1, sep = v ? V.ancho * .4 : V.ancho * .19;
    barras.g.position.set(v ? 0 : V.ancho * .27, v ? V.alto * .13 : -V.alto * .32, 0); barras.g.rotation.set(.1, v ? -.2 : -.24, 0);
    barras.col.forEach((b, i) => { const f = 1 - (1 - Math.min(1, Math.max(0, barras.op * 1.25 - i * .2))) ** 3; b.c.position.x = (i - .5) * sep; b.c.scale.set(an, Math.max(.001, alto * f), an);
      [[b.y * alto * f + .1, 0], [-.08, 1]].forEach(([y, k]) => { P3.set((i - .5) * sep, y, an / 2).applyEuler(barras.g.rotation).add(barras.g.position).project(cam); b.s[k].style.transform = `translate(${(P3.x + 1) / 2 * innerWidth}px,${(1 - P3.y) / 2 * innerHeight}px) translate(-50%,${k ? '0' : '-100%'})`; }); });
  }

  function medir() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); V.ancho = V.alto * w / h; }
  const rehacer = () => { if (actual >= 0) capaDe(slides[actual]); medir(); colocar(0); };
  addEventListener('resize', rehacer); document.fonts?.ready.then(() => colocar(0));

  const EJES = ['x', 'y', 'z', 's', 'rx', 'ry', 'rz'], cv = $('#escena');
  function meta(o, q) {
    const v = vertical(), pr = PRENDAS.includes(o.n), h = V.alto * q.s * (v || pr ? 1 : Math.min(1, innerWidth / innerHeight / 1.7)); let s = h / o.alto; s = Math.min(s, V.ancho * (v ? .94 : q.libre ? .82 : pr && !o.n.startsWith('pant') ? (slides[actual].classList.contains('con-ficha') ? .43 : slides[actual].id === 'precio' ? .4 : .53) : 1));
    return { x: q.x * V.ancho / 2, y: q.y * V.alto / 2, z: q.z, s, rx: q.rx, ry: q.ry, rz: q.rz };
  }
  /* Muelle suave por pieza. En las fichas, la que sale vuela hacia arriba y la que entra llega girando.
     Un recorte protege los títulos, y las pantallas sin 3D ocultan las piezas en el acto. */
  const guardar = o => { o.dentro = false; o.vel = {}; o.g.visible = false; };
  gl.colocar = dir => {
    const S = slides[actual], id = S.id, v = vertical(), def = foto ? {} : (POSES[id] ? POSES[id]() : { h: {}, v: {} })[v ? 'v' : 'h']; let i = 0;
    const hueco = v && S.classList.contains('prenda') ? $('.izq', S).offsetTop / innerHeight : 0, col = S.classList.contains('prenda') || id === 'precio';
    cv.style.webkitMaskImage = cv.style.maskImage = col && !v ? 'linear-gradient(90deg,transparent 31%,#000 38%)' : ''; cv.style.clipPath = hueco ? `inset(0 0 ${Math.max(0, 100 - hueco * 100)}% 0)` : '';
    for (const o of Object.values(obj)) {
      let q = def[o.n]; if (q && hueco) q = hueco < .16 ? null : q.mini ? q : { ...q, y: 1 - hueco, s: Math.min(q.s * 1.12, hueco * .84) };
      if (!q) {
        if (!col || !dir || quieto) guardar(o);
        else if (o.dentro) { o.meta = { ...o.meta, y: o.meta.y + 1.35 * V.alto, x: o.meta.x + V.ancho * .1, rz: -dir * .55, ry: o.meta.ry + dir * 1.5 }; o.dentro = false; o.espera = 0; }
        continue;
      }
      const m = meta(o, q); if (o.hilo) { o.hilo.visible = id === 'portada' || id === 'aniversario'; if (!o.dentro && dir) { pend.a = .24; pend.v = 0; } }
      if (!o.dentro) { o.pos = !dir || quieto ? { ...m } : v ? { ...m, x: m.x + dir * V.ancho * 1.05, ry: m.ry + dir * 1.8, rz: dir * .3 } : { ...m, x: m.x + V.ancho * .2, y: m.y - dir * V.alto * 1.05, ry: m.ry + dir * 2.6, rz: dir * .5, s: m.s * .8 }; o.vel = {}; }
      else m.ry += Math.round((o.pos.ry - m.ry) / (2 * PI)) * 2 * PI;
      o.meta = m; o.dentro = true; o.g.visible = true; o.espera = dir ? i++ * .08 : 0; if (dir) { o.dv = 0; o.soltar = true; }
      if (!dir || quieto) { o.pos = { ...m }; o.vel = {}; }
    }
  };

  let antes = performance.now(); const pend = { a: 0, v: 0 };
  function cuadro(ahora) {
    requestAnimationFrame(cuadro); const dt = Math.min(.05, (ahora - antes) / 1000); antes = ahora; if (document.hidden || actual < 0) return;
    const t = ahora / 1000, flot = quieto ? 0 : 1; reloj.value = quieto ? 0 : t;
    for (const o of Object.values(obj)) {
      if (!o.g.visible) continue;
      if (o.espera > 0) o.espera -= dt; else {
        const w = o.dentro ? 5.6 : 4.6; for (const e of EJES) { if (quieto) { o.pos[e] = o.meta[e]; continue; } const v = o.vel[e] || 0; o.vel[e] = v + (w * w * (o.meta[e] - o.pos[e]) - 2 * w * .92 * v) * dt; o.pos[e] += o.vel[e] * dt; }
        if (!o.dentro && Math.abs(o.pos.y - o.meta.y) < .4) { guardar(o); continue; }
      }
      if (o !== agarrada) { o.drag += o.dv * dt; o.dv *= Math.exp(-dt * 2.6); if (o.soltar) { o.drag -= Math.round(o.drag / (2 * PI)) * 2 * PI; o.drag *= Math.exp(-dt * 5); if (Math.abs(o.drag) < .01) { o.drag = 0; o.soltar = false; } } }
      const P = o.pos, k = o.alto * 3 % 2; o.g.position.set(P.x, P.y + Math.sin(t * .9 + k) * .035 * flot, P.z); o.g.scale.setScalar(P.s); o.g.rotation.z = P.rz;
      const ry = P.ry + o.drag + Math.sin(t * .55 + k * 2) * .13 * flot; o.giro.rotation.set(P.rx + Math.sin(t * .7 + k) * .035 * flot, ry, 0);
      o.viento.value += (Math.max(-.16, Math.min(.16, ((o.vel.ry || 0) + o.dv) * .03)) - o.viento.value) * .1;
      if (o.hilo?.visible) { pend.v += (-pend.a * 9 - pend.v * .9) * dt; pend.a += pend.v * dt; o.g.rotation.z += quieto ? 0 : pend.a + Math.sin(t * 1.1) * .03; }
      if (o.sombra) o.sombra.scale.x = Math.max(.18, Math.abs(Math.cos(ry)));
    }
    if (rejilla) moverRejilla(dt); if (barras) moverBarras(dt); gl.render(escena, cam);
  }

  /* girar con el dedo o el ratón */
  let agarrada = null, ux = 0, ut = 0, ini = null; const punto = new T.Vector2();
  const bajo = e => { punto.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); let m = null, mejor = 9; for (const o of Object.values(obj)) if (o.g.visible && o.dentro) { P3.copy(o.g.position).project(cam); const w = o.pos.s / V.ancho, h = o.pos.s * o.alto / V.alto, d = Math.max(Math.abs(punto.x - P3.x) / w, Math.abs(punto.y - P3.y) / h); if (d < 1.05 && d < mejor) { mejor = d; m = o; } } return m; };
  cv.addEventListener('pointerdown', e => { agarrada = bajo(e); ini = { x: e.clientX, y: e.clientY }; ux = e.clientX; ut = e.timeStamp; cv.setPointerCapture(e.pointerId); if (agarrada) { agarrada.dv = 0; agarrada.soltar = false; if (agarrada.hilo?.visible) pend.v += .6; } });
  cv.addEventListener('pointermove', e => { if (!agarrada) return; const d = (e.clientX - ux) * .011; agarrada.drag += d; agarrada.dv = agarrada.dv * .5 + .5 * d / Math.max(.008, (e.timeStamp - ut) / 1000); ux = e.clientX; ut = e.timeStamp; });
  cv.addEventListener('pointerup', e => { if (!ini) return; const dx = e.clientX - ini.x, dy = e.clientY - ini.y, o = agarrada; agarrada = ini = null; if (o && SIGUE[slides[actual].id] === o.n && Math.hypot(dx, dy) < 10) return ir(actual + 1); if (!o && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) ir(actual - Math.sign(dx)); });
  cv.addEventListener('pointercancel', () => { agarrada = ini = null; });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('no3d'); });
  cv.addEventListener('webglcontextrestored', () => document.body.classList.remove('no3d'));

  medir(); requestAnimationFrame(cuadro);
  // primero lo que se está viendo; después el resto, dejando respirar al móvil entre pieza y pieza
  const pausa = () => new Promise(r => setTimeout(r)), usa = n => { const d = POSES[slides[actual].id]?.(); return d && d.h[n] ? 0 : 1; };
  const tareas = [...PRENDAS.map(n => [usa(n), () => prenda(n)]), [PRENDAS.some(n => !usa(n)) ? .5 : 0, piezas]].sort((a, b) => a[0] - b[0]);
  return (async () => { for (const [, f] of tareas) { const ya = Object.keys(obj); await f(); if (Object.keys(obj).some(n => !ya.includes(n) && !usa(n))) colocar(1); await pausa(); } })().then(() => { crearRejilla(); crearBarras(); $('#carga').style.opacity = 0; document.documentElement.dataset.listo = '1'; });
}
const colocar = d => gl?.colocar && actual >= 0 && gl.colocar(d);

/* ---------- navegación ---------- */
const barra = $('#barra');
function tono() { const s = slides[actual], crema = foto && s.id === 'barrel'; barra.classList.toggle('oscuro', (s.classList.contains('oscuro') && !foto) || crema); barra.style.setProperty('--pie', s.id === 'acuerdos' ? '#161514' : foto ? (crema ? '#e6e0d5' : '#0a0a0a') : s.dataset.mitad && !vertical() ? 'transparent' : s.dataset.bg); $('#concepto').classList.toggle('ver', foto || 'concepto' in s.dataset); }
const cerrarHojas = () => { let habia = false; $$('.hoja').forEach(h => { if (!h.hidden) habia = true; h.hidden = true; }); $$('[data-hoja]').forEach(b => b.setAttribute('aria-expanded', 'false')); return habia; };
function pintarFoto() { const s = slides[actual]; s.classList.toggle('foto', foto); s.classList.toggle('crema', foto && s.id === 'barrel'); s.classList.toggle('cerca', !foto && vista[s.id] === 'detalle'); botones(); tono(); }
function ir(n, dir, origen) {
  n = Math.max(0, Math.min(N - 1, n)); if (n === actual || Number.isNaN(n)) return; dir = dir ?? (n > actual ? 1 : -1); const primera = actual < 0;
  cerrarHojas(); actual = n; const s = slides[n], abre = s.dataset.abre; foto = abre === 'puesta'; if (abre && abre !== 'puesta') vista[s.id] = abre; if (s.id === 'nace') { vista.nace = 'frente'; textoNace(); } if (s.id === 'campana') momento(0);
  slides.forEach((e, i) => { e.classList.toggle('on', i === n); e.inert = i !== n; e.classList.remove('foto', 'crema'); }); s.scrollTop = 0; $('#escena').style.transform = '';
  fondos.style.backgroundColor = s.dataset.bg; verCapa(capaDe(s), dir, origen); pintarFoto();
  $('#num').textContent = `${n + 1} / ${N}`; $('#ant').disabled = !n; $('#sig').disabled = n === N - 1;
  $$('#menu a').forEach((a, i) => i === n ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  cerrarMenu(); colocar(primera ? 1 : dir);
  const sig = slides[n + 1]; if (sig) setTimeout(() => { if (sig.dataset.foto) capa(sig.id, sig.dataset.foto, sig.dataset.video, sig.dataset.capa || ''); if (sig.dataset.alt) new Image().src = A(sig.dataset.alt); }, 900);
}
$('#ant').onclick = () => ir(actual - 1); $('#sig').onclick = () => ir(actual + 1);
const menu = $('#menu'), bi = $('#indice'); const cerrarMenu = () => { menu.hidden = true; bi.setAttribute('aria-expanded', 'false'); };
slides.forEach((s, i) => { const a = document.createElement('a'); a.href = '#' + s.id; a.textContent = `${i + 1}. ${s.dataset.titulo}`; menu.append(a); });
bi.onclick = () => { menu.hidden = !menu.hidden; bi.setAttribute('aria-expanded', String(!menu.hidden)); };
document.addEventListener('click', e => {
  const h = e.target.closest?.('[data-hoja]'); if (h) { const abierta = !$('#' + h.dataset.hoja).hidden; cerrarHojas(); if (!abierta) { const p = $('#' + h.dataset.hoja); p.hidden = false; p.scrollTop = 0; h.setAttribute('aria-expanded', 'true'); $('.cerrar', p).focus({ preventScroll: true }); } return; }
  if (e.target.closest?.('.cerrar')) { cerrarHojas(); return; }
  const a = e.target.closest?.('a[href^="#"]'); if (a) { e.preventDefault(); ir(slides.findIndex(s => '#' + s.id === a.getAttribute('href')), undefined, a.closest('.tira') ? a.getBoundingClientRect() : null); } else if (!menu.hidden && !e.target.closest('#menu,#indice')) cerrarMenu();
});
// la dirección no se modifica al avanzar: un enlace copiado siempre abre en la portada. #acuerdos lleva directo a los acuerdos
addEventListener('hashchange', () => { const i = slides.findIndex(s => '#' + s.id === location.hash); if (i >= 0) ir(i); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.target; if (/^(text|date)$/.test(c.type)) return;
  if (c.type === 'range' && /Arrow|Home|End|Page/.test(e.key)) return;
  if (e.key === ' ' && /BUTTON|INPUT|A/.test(c.tagName)) return;
  const k = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (k) { e.preventDefault(); ir(actual + k); } else if (e.key === 'Home') ir(0); else if (e.key === 'End') ir(N - 1); else if (e.key === 'Escape') { cerrarMenu(); cerrarHojas(); }
  else if (/^a$/i.test(e.key)) ir(slides.findIndex(s => s.id === 'acuerdos'));
  else if (/^f$/i.test(e.key)) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
});
let rueda = 0;
addEventListener('wheel', e => {
  if (e.ctrlKey || e.target.closest?.('#menu,.hoja')) return; const s = e.target.closest?.('.panel,#app') || slides[actual], d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (s.scrollHeight > s.clientHeight + 4 && (d > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 3 : s.scrollTop > 2)) return;
  const t = performance.now(); if (Math.abs(d) < 12 || t < rueda) return; rueda = t + 850; ir(actual + Math.sign(d));
}, { passive: true });
// en vertical el 3D sube con el texto al desplazarse
slides.forEach(s => s.addEventListener('scroll', () => { if (s === slides[actual]) $('#escena').style.transform = vertical() ? `translateY(${-s.scrollTop}px)` : ''; }, { passive: true }));
let toque = null;
$('#deck').addEventListener('touchstart', e => { toque = e.target.type === 'range' || e.target.closest('.hoja') ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
$('#deck').addEventListener('touchend', e => { if (!toque) return; const x = e.changedTouches[0].clientX - toque[0], y = e.changedTouches[0].clientY - toque[1]; toque = null; if (Math.abs(x) > 55 && Math.abs(x) > Math.abs(y) * 1.5) ir(actual - Math.sign(x)); }, { passive: true });

/* ---------- fichas ---------- */
const pulsar = (lista, f) => lista.forEach(b => b.setAttribute('aria-pressed', String(!!f(b))));
function botones() { const s = slides[actual], b = $('.puesta', s); if (!b) return; b.textContent = foto ? 'Volver al 3D' : 'Ver puesta'; pulsar($$('.cara', s), c => !foto && c.dataset.c === vista[s.id]); }
function ponerFoto(si, desde) { if (foto === si) return; const r = desde?.getBoundingClientRect(); foto = si; if (!si && !vista[slides[actual].id]) vista[slides[actual].id] = 'espalda'; verCapa(capaDe(slides[actual]), 1, r, !si); pintarFoto(); colocar(si ? 1 : -1); }
$$('.prenda[data-alt]').forEach(s => {
  const caja = $('.botones', s), n = s.id, hacer = (t, c, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = c; if (f) b.onclick = () => f(b); caja.append(b); return b; };
  hacer('Ver puesta', 'puesta fuerte', b => ponerFoto(!foto, b));
  if (n === 'barrel') { hacer('Girar', 'giro', b => { if (foto) ponerFoto(false, $('.puesta', s)); for (const k of ['pantcafe', 'pantnegro']) if (obj[k]?.meta) { const o = obj[k]; o.meta = { ...o.meta, ry: o.meta.ry + PI }; } }); return; }
  for (const [c, t] of [...(n === 'henley' ? [['detalle', 'Detalle']] : []), ['frente', 'Frente'], ['espalda', 'Espalda']]) hacer(t, 'cara', () => { vista[n] = c; if (foto) ponerFoto(false, $('.puesta', s)); else colocar(1); pintarFoto(); }).dataset.c = c;
  hacer('Ver pedido', '').dataset.hoja = 'h-' + n; const v = document.createElement('a'); v.href = '#coleccion'; v.className = 'volver'; v.textContent = 'Ver colección'; caja.append(v);
});
const textoNace = () => { const e = vista.nace === 'espalda'; $('#fraseNace').textContent = e ? 'La calle descubre la espalda.' : 'El cliente ve el frente en el espejo.'; $('#girarNace').textContent = e ? 'Volver al frente' : 'Descubrir la espalda'; };
$('#girarNace').onclick = () => { vista.nace = vista.nace === 'espalda' ? 'frente' : 'espalda'; textoNace(); colocar(1); };

/* ---------- precios ---------- */
const REF = {
  boxy: [59, [['Zara, polo de fútbol', 59.90, 41.93], ['Stüssy, S Mesh Jersey', 90]], 'El polo de Zara es la referencia más cercana en precio de lista. La diferencia la explican el corte amplio, la caída y el dibujo de la espalda.'],
  striped: [62, [['H&M, New York League', 39.99], ['Blind Barber, manga larga', 45]], 'Blind Barber cuesta $17 menos y sirve como ejemplo de ropa de barbería. La diferencia está en el cuello, las rayas y las mangas.'],
  henley: [65, [['CUTS, AO Henley', 58, 38]], 'Son $7 más que el precio de lista. La muestra, el ribete, la silueta y la gráfica de la espalda deben justificarlos.'],
  denim: [89, [['Levi’s, Worker', 64.50, 40.98], ['Carhartt WIP, Lucas', 138]], 'El lavado y la cremallera marcan la diferencia. Las dos referencias se abotonan y la Lucas es de manga larga.'],
};
const NOMBRES = { boxy: 'Boxy Soccer', striped: 'Club Striped L/S', henley: 'Piping Henley', denim: 'Quarter‑Zip Denim' };
function precios(n) {
  elegido.precio = n; const [mio, refs, frase] = REF[n], tope = Math.max(mio, ...refs.map(r => r[1])) * 1.02, f = v => '$' + (v % 1 ? v.toFixed(2) : v);
  $('#barrasP').innerHTML = [[`Structure Club, ${NOMBRES[n]}`, mio], ...refs].map(([t, v, o], i) => `<div class="bp${i ? '' : ' sc'}"><p>${t.replace('&', '&amp;')}<span>${o ? `<b>${f(v)}</b>, oferta ${f(o)}` : `<b>${f(v)}</b>`}</span></p><i style="--w:${v / tope * 100}%">${o ? `<em style="--o:${o / tope * 100}%"></em>` : ''}</i></div>`).join('');
  $('#fraseP').textContent = frase; pulsar($$('#modelos button'), b => b.dataset.m === n); if (slides[actual]?.id === 'precio') colocar(1);
}
$$('#modelos button').forEach(b => b.onclick = () => precios(b.dataset.m)); precios('boxy');

/* ---------- campaña ---------- */
const momentos = $$('.tarjetas button');
function momento(i, desde) { const b = momentos[i]; pulsar(momentos, x => x === b); $('#momento').textContent = b.dataset.t; if (desde) verCapa(i ? capa('campana:' + b.dataset.f, b.dataset.f, b.dataset.v) : capaDe($('#campana')), 1, desde.getBoundingClientRect()); }
momentos.forEach((b, i) => b.onclick = () => momento(i, b));

/* ---------- demostración de compra: sin tienda, sin tarjeta y sin cobro ---------- */
const PRECIO = [59, 62, 65, 89], CORTO = ['Boxy', 'Striped', 'Henley', 'Denim'], dolar = v => (v < -.004999 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const demo = { paso: 1, m: 0, t: 'M', cesta: [], envio: true, stock: null };
const existencias = () => ({ 0: { M: 7, L: 7, XL: 4 }, 1: { M: 7, L: 7, XL: 4 }, 2: { M: 6, L: 6, XL: 3 }, 3: { M: 4, L: 3, XL: 2 } }); demo.stock = existencias();
const cuenta = d => { const sub = d.cesta.reduce((a, c) => a + PRECIO[c.m], 0), env = d.envio && sub < 120 ? 8.95 : 0, total = sub + env; return { sub, env, total, tarifa: d.cesta.length ? total * .029 + .3 : 0, piezas: d.cesta.length }; };
function pintarDemo() {
  const d = demo, c = cuenta(d), quedan = d.stock[d.m][d.t] - d.cesta.filter(x => x.m === d.m && x.t === d.t).length, lista = `<ul class="cesta">${d.cesta.map(x => `<li>${CORTO[x.m]}, talla ${x.t}<b>$${PRECIO[x.m]}</b></li>`).join('')}</ul>`;
  $$('.pasos li').forEach(l => l.classList.toggle('aqui', +l.dataset.p === d.paso));
  $('#app').innerHTML = d.paso === 1 ? '<div class="qr" aria-hidden="true">QR</div><h3>Structure Club</h3><p>El cliente escanea el código del espejo al terminar su corte.</p><button type="button" class="grande" data-x="catalogo">Abrir el catálogo</button>'
    : d.paso === 2 ? `<img src="${A(`img/${VENTA[d.m]}_${d.m === 1 ? 'f' : 'b'}.webp`)}" alt="${CORTO[d.m]}"><div class="grupo">${CORTO.map((n, i) => `<button type="button" data-m="${i}" aria-pressed="${i === d.m}">${n}</button>`).join('')}</div><div class="grupo">${['M', 'L', 'XL'].map(t => `<button type="button" data-t="${t}" aria-pressed="${t === d.t}">${t}</button>`).join('')}</div><button type="button" data-x="sumar"${quedan > 0 ? '' : ' disabled'}>${quedan > 0 ? `Añadir por $${PRECIO[d.m]}` : 'Sin existencias'}</button>${lista}<button type="button" class="grande" data-x="caja"${c.piezas ? '' : ' disabled'}>Ver pedido${c.piezas ? `, ${dolar(c.sub)}` : ''}</button>`
    : d.paso === 3 ? `<h3>Tu pedido</h3>${lista}<div class="grupo"><button type="button" data-n="1" aria-pressed="${d.envio}">Envío</button><button type="button" data-n="0" aria-pressed="${!d.envio}">Recogida</button></div><p>${d.envio ? (c.env ? `Envío ${dolar(c.env)}` : 'Envío sin costo desde $120') : 'Recogida sin costo'}</p><p class="sum">Total<span>${dolar(c.total)}</span></p><p>Antes de impuestos. Aquí se abriría Stripe Checkout.</p><button type="button" class="grande" data-x="pagar">Simular el pago</button><button type="button" data-x="catalogo">Volver</button>`
    : `<h3>Pedido de ejemplo confirmado</h3><p class="sum">Total<span>${dolar(c.total)}</span></p><ul class="cesta"><li>Tarifa de Stripe, una sola<b>${dolar(c.tarifa)}</b></li><li>Salidas de inventario<b>${c.piezas}</b></li><li>${d.envio ? 'Envío al cliente' : 'Recogida en el estudio'}<b>${d.envio ? (c.env ? dolar(c.env) : 'Sin costo') : 'Sin costo'}</b></li></ul><p>No se ha cobrado nada. Es una demostración.</p><button type="button" class="grande" data-x="nuevo">Empezar de nuevo</button>`;
}
$('#app').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = demo, x = b.dataset;
  if (x.m) d.m = +x.m; else if (x.t) d.t = x.t; else if (x.n) d.envio = x.n === '1'; else if (x.x === 'catalogo') d.paso = 2; else if (x.x === 'sumar') d.cesta.push({ m: d.m, t: d.t }); else if (x.x === 'caja') d.paso = 3; else if (x.x === 'pagar') d.paso = 4; else if (x.x === 'nuevo') { d.paso = 1; d.cesta = []; d.envio = true; }
  pintarDemo(); }); pintarDemo();

/* ---------- simulador ---------- */
const LOTES = { 36: { st: [11, 11, 9, 5], des: 1482.48 }, 60: { st: [18, 18, 15, 9], des: 2321.64 } };
const bruto = st => st.reduce((a, u, i) => a + u * PRECIO[i], 0), suma = a => a.reduce((x, y) => x + y, 0);
const baratas = (lote, n) => LOTES[lote].st.map(s => { const u = Math.min(s, n); n -= u; return u; });
// saldo = ingresos × 0.891 − $0.30 por transacción − $5 por unidad atribuida − desembolso − extras
const saldoDe = (lote, ingresos, uds, atr, extra = 0) => ingresos * .891 - .3 * uds - 5 * atr - LOTES[lote].des - extra;
const ingresosDe = s => s.modo === 'media' ? bruto(LOTES[s.lote].st) / s.lote * s.n : bruto(s.m);
const primera = (lote, f) => { for (let n = 0; n <= lote; n++) if (f(n) >= 0) return n; return null; };
const sim = { lote: 36, modo: 'media', n: 24, m: [11, 11, 2, 0], ratio: .5, atr: 12, res: 0, extra: 0 };
function sujetar() { const s = sim, L = LOTES[s.lote]; s.m = s.m.map((u, i) => Math.max(0, Math.min(L.st[i], Math.round(u) || 0))); s.n = Math.max(0, Math.min(s.lote, Math.round(s.n) || 0)); if (s.modo === 'modelo') s.n = suma(s.m); s.atr = Math.max(0, Math.min(s.n, Math.round(s.n * s.ratio * 2) / 2)); s.res = Math.max(0, Math.min(s.lote - s.n, Math.round(s.res) || 0)); }
function estados() { // estado de cada hueco: en modo por modelo, cada unidad entregada cae en su prenda
  const s = sim, e = Array(s.lote).fill('libre'); if (s.modo === 'media') e.fill('entregada', 0, s.n); else { let b = 0; LOTES[s.lote].st.forEach((u, i) => { e.fill('entregada', b, b + s.m[i]); b += u; }); }
  let r = s.res; for (let i = 0; i < e.length && r; i++) if (e[i] === 'libre') { e[i] = 'reservada'; r--; } return e; }
function pintarSim() {
  sujetar(); const s = sim, L = LOTES[s.lote], v = saldoDe(s.lote, ingresosDe(s), s.n, s.atr, s.extra), med = bruto(L.st) / s.lote;
  const rec = primera(s.lote, n => saldoDe(s.lote, med * n, n, n / 2, s.extra)), pru = primera(s.lote, n => saldoDe(s.lote, bruto(baratas(s.lote, n)), n, n, s.extra));
  pulsar($$('#lotes button'), b => +b.dataset.l === s.lote); pulsar($$('#modos button'), b => b.dataset.o === s.modo); $('#cMedia').hidden = s.modo !== 'media'; $('#cModelo').hidden = s.modo === 'media';
  $('#ventas').max = s.lote; $('#ventas').value = s.n; $('#nventas').textContent = s.n; $('#atr').max = s.n; $('#atr').value = s.atr; $('#natr').textContent = s.atr; $('#res').max = s.lote - s.n; $('#res').value = s.res; $('#nres').textContent = s.res;
  $$('.paso').forEach((d, i) => { $('output', d).textContent = `${s.m[i]}/${L.st[i]}`; $('[data-d="-1"]', d).disabled = !s.m[i]; $('[data-d="1"]', d).disabled = s.m[i] >= L.st[i]; });
  const b = $('#saldo'); b.textContent = (v >= .005 ? '+' : '') + dolar(v); b.classList.toggle('neg', v < 0); $('#vuelto').textContent = Math.max(0, Math.min(100, Math.floor((v + L.des) / L.des * 1000) / 10)) + '%';
  $('#faltan').textContent = `Recuperación media: ${rec} ventas. Objetivo prudente: ${pru}. ${s.n >= pru ? 'Los dos objetivos están cubiertos.' : s.n >= rec ? `Faltan ${pru - s.n} para el prudente.` : `Faltan ${rec - s.n} para la media y ${pru - s.n} para el prudente.`}`;
  $('#extra').setAttribute('aria-pressed', String(!!s.extra));
  $('#leyenda').innerHTML = [['#141414', 'Entregadas', s.n], ['#a81e22', 'Reservadas', s.res], ['#b1a898', 'Disponibles', s.lote - s.n - s.res]].map(([c, t, n]) => `<span><i style="background:${c}"></i>${t} ${n}</span>`).join('') + (s.modo === 'media' ? '<span>Reparto de modelos ilustrativo, a precio medio</span>' : '<span>Prendas exactas</span>');
}
const cambiar = f => { f(sim); pintarSim(); };
$$('#lotes button').forEach(b => b.onclick = () => cambiar(s => { s.lote = +b.dataset.l; s.n = s.lote === 36 ? 24 : 40; s.m = baratas(s.lote, s.n); s.ratio = .5; s.res = 0; }));
$$('#modos button').forEach(b => b.onclick = () => cambiar(s => { s.modo = b.dataset.o; if (s.modo === 'modelo') s.m = baratas(s.lote, s.n); }));
$('#ventas').oninput = e => cambiar(s => s.n = +e.target.value); $('#atr').oninput = e => cambiar(s => s.ratio = s.n ? Math.min(1, e.target.value / s.n) : .5); $('#res').oninput = e => cambiar(s => s.res = +e.target.value); $('#extra').onclick = () => cambiar(s => s.extra = s.extra ? 0 : 100);
$$('.paso').forEach((d, i) => $$('button', d).forEach(b => b.onclick = () => cambiar(s => s.m[i] += +b.dataset.d)));
$$('[data-e]').forEach(b => b.onclick = () => { const [l, n, modo, r, x] = b.dataset.e.split(','); cambiar(s => Object.assign(s, { lote: +l, n: +n, modo, ratio: +r, extra: +x || 0, res: 0, m: baratas(+l, +n) })); cerrarHojas(); });
pintarSim();

/* ---------- acuerdos: siempre empiezan vacíos y no se guardan en el aparato ---------- */
function decidir(r) { // reservas pagadas, vigentes y asignables a una talla
  if (r < 24) return { lote: 0, validas: 0, devolver: r, espera: 0, t: `Con ${r}, se aplaza la compra. Si se cancela, se ${r === 1 ? 'reembolsa 1 reserva' : `reembolsan ${r} reservas`}. Faltan ${24 - r} para el lote de 36.` };
  if (r < 40) { const x = Math.max(0, r - 36); return { lote: 36, validas: Math.min(r, 36), devolver: x, espera: x, t: `Con ${r}, se compran 36 prendas. Cobros válidos: ${Math.min(r, 36)}. ` + (x ? `Se ${x === 1 ? 'devuelve 1 pago' : `devuelven ${x} pagos`} y se ofrece lista de espera. Faltan ${40 - r} para subir a 60.` : `Quedan ${36 - r} por vender.`) }; }
  const x = Math.max(0, r - 60); return { lote: 60, validas: Math.min(r, 60), devolver: x, espera: x, t: `Con ${r}, se compran 60 prendas si hay disponibilidad por modelo. Cobros válidos: ${Math.min(r, 60)}. ` + (x ? `Lista de espera: ${x}.` : `Quedan ${60 - r} por vender.`) };
}
const verReservas = () => { const r = +$('#rsv').value; $('#nrsv').textContent = r; $('#resv').textContent = decidir(r).t + ' Entregas: 0 hasta recibir el lote.'; }; $('#rsv').oninput = verReservas;
const casillas = $$('.acuerdos input'), elegir = k => { $$('.det').forEach((d, i) => d.classList.toggle('on', i + 1 === k)); pulsar($$('.ac button'), b => +b.dataset.a === k); };
const estado = () => { const n = casillas.filter(c => c.checked).length; $('#estado').textContent = !n ? 'Marca cada punto cuando se acuerde.' : n < 4 ? `${n} de 4 acordados.` : 'Los cuatro puntos están acordados.'; };
casillas.forEach((c, i) => { c.checked = false; c.onchange = () => { elegir(i + 1); estado(); }; }); $$('.ac button').forEach(b => b.onclick = () => elegir(+b.dataset.a)); $$('.campo input').forEach(c => c.value = ''); $('#rsv').value = 24; elegir(1); estado(); verReservas();
const seguro = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function borrador() {
  const f = $('#fecha').value, fecha = f ? f.split('-').reverse().join('/') : 'Sin fecha';
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Structure Club, borrador de acuerdos</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111}section{border-top:1px solid #999;padding:14px 0;break-inside:avoid}h2{margin:0}</style><h1>Structure Club: borrador de acuerdos</h1><p>Borrador privado, sin firma ni valor de contrato. Fecha de la reunión: <b>${fecha}</b></p>` +
    casillas.map((c, i) => { const d = $('#d' + (i + 1)); return `<section><h2>${i + 1}. ${seguro($('.th', d).textContent)}</h2><p><b>${c.checked ? 'Acordado' : 'Pendiente'}</b>. Responsable: ${seguro($('#r' + (i + 1)).value.trim()) || 'por asignar'}</p><p>Límite: ${seguro($('.lim', d).lastChild.textContent)}</p><ul>${$$('ul li', d).map(l => `<li>${seguro(l.textContent)}</li>`).join('')}</ul></section>`; }).join('') + '</html>';
}
$('#exportar').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([borrador()], { type: 'text/html' })); a.download = `Structure_Club_borrador_acuerdos_${$('#fecha').value || 'sin_fecha'}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

/* orden de entrada de los textos */
slides.forEach(s => $$('.izq>*,.abajo>*,.tira li,.linea li,.mitad>*,.tarjetas button,.pie', s).forEach((e, i) => e.style.setProperty('--i', i)));
window.PRUEBAS = { sim, cambiar, saldoDe, ingresosDe, decidir, cuenta, demo, borrador, estados, obj, capas, LOTES };   // lo usa el guion de pruebas

const inicio = slides.findIndex(s => '#' + s.id === location.hash);
ir(inicio < 0 ? 0 : inicio, 1);
try { iniciar3D().catch(sin3D); } catch (e) { sin3D(e); }
function sin3D(e) { console.error(e); gl = null; document.body.classList.add('no3d'); $('#carga').style.opacity = 0; document.documentElement.dataset.listo = 'sin3d'; }
}
