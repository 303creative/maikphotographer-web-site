// Pide contraseña para todo lo que hay en /p/. La contraseña vive en Vercel, en PRESENTATION_PASSWORD.
export const config = { matcher: ['/p', '/p/:path*'] };

const DIAS = 30, GALLETA = 'pase_presentacion', enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function firmar(clave, texto) {
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
const igual = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length || 0); return d === 0; };
const CAB = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };

const pagina = (aviso, estado) => new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Presentación privada</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#a81e22;color:#fff;font:17px/1.5 system-ui,sans-serif}form{width:min(380px,100%);display:grid;gap:14px}h1{font-size:30px;line-height:1.1;margin:0 0 6px}label{font-weight:600}input,button{font:inherit;min-height:52px;border-radius:12px;border:0;padding:0 16px;width:100%}input{background:#fff;color:#111}button{background:#111;color:#fff;font-weight:600;cursor:pointer}:focus-visible{outline:3px solid #fff;outline-offset:3px}p{margin:0}</style></head>
<body><form method="post"><h1>Presentación privada</h1><label for="c">Contraseña</label><input id="c" name="clave" type="password" autocomplete="current-password" required autofocus>${aviso ? `<p role="alert">${aviso}</p>` : ''}<button>Entrar</button></form></body></html>`, { status: estado, headers: CAB });

export default async function middleware(req) {
  const clave = process.env.PRESENTATION_PASSWORD;
  if (!clave) return pagina('El acceso todavía no está configurado.', 503); // sin contraseña no entra nadie
  const url = new URL(req.url), ahora = Date.now();
  if (req.method === 'POST') {
    const dada = String((await req.formData().catch(() => new FormData())).get('clave') || '');
    if (!igual(await firmar(clave, 'c' + dada), await firmar(clave, 'c' + clave))) { await new Promise(r => setTimeout(r, 700)); return pagina('Esa contraseña no es correcta.', 401); }
    const fin = String(ahora + DIAS * 864e5);
    return new Response(null, { status: 303, headers: { location: url.pathname, 'cache-control': 'no-store', 'set-cookie': `${GALLETA}=${fin}.${await firmar(clave, fin)}; Path=/p; Max-Age=${DIAS * 86400}; HttpOnly; Secure; SameSite=Lax` } });
  }
  const [fin, firma] = ((req.headers.get('cookie') || '').match(new RegExp(`${GALLETA}=([^;]+)`))?.[1] || '').split('.');
  if (fin && firma && +fin > ahora && igual(firma, await firmar(clave, fin))) return; // pase válido: sirve el archivo
  return pagina('', 401);
}
