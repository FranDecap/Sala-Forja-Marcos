import http from 'node:http';
import net from 'node:net';

const PORT = 3005;
const MAX_BODY_BYTES = 4096;
const ALLOWED_ORIGIN = 'https://salaforja.grupomarcosgarate.com';
const FROM_EMAIL = 'salaforja@grupomarcosgarate.com';
const TO_EMAIL = 'marcosgaraterealtor@gmail.com';
const OBJETIVOS = new Set([
  'Conseguir citas',
  'Captar en exclusiva',
  'Negociar y cerrar ventas',
  'Empezar desde cero',
]);
const ALLOWED_KEYS = new Set(['nombre', 'email', 'telefono', 'objetivo', 'privacidad', 'control']);

const AHASEND_API_KEY = process.env.AHASEND_API_KEY || '';
const AHASEND_ACCOUNT_ID = process.env.AHASEND_ACCOUNT_ID || '';
const VALKEY_PASSWORD = process.env.VALKEY_PASSWORD || '';
const VALKEY_HOST = process.env.VALKEY_HOST || 'valkey-queue';
const VALKEY_PORT = Number(process.env.VALKEY_PORT || 6379);

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim().slice(0, 64);
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim().slice(0, 64);
  return (req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function checkRateLimit(ip) {
  if (!VALKEY_PASSWORD) return Promise.resolve(true);
  const key = `rl:salaforja:lead:${ip}`;
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: VALKEY_HOST, port: VALKEY_PORT });
    socket.setTimeout(1500);
    let buf = '';
    const cmds = [
      `*2\r\n$4\r\nAUTH\r\n$${Buffer.byteLength(VALKEY_PASSWORD)}\r\n${VALKEY_PASSWORD}\r\n`,
      `*2\r\n$4\r\nINCR\r\n$${Buffer.byteLength(key)}\r\n${key}\r\n`,
      `*3\r\n$6\r\nEXPIRE\r\n$${Buffer.byteLength(key)}\r\n${key}\r\n$3\r\n600\r\n`,
      `*1\r\n$4\r\nQUIT\r\n`,
    ];
    socket.on('connect', () => socket.write(cmds.join('')));
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
    });
    socket.on('end', () => {
      const m = buf.match(/:(\d+)\r\n/);
      resolve((m ? Number(m[1]) : 1) <= 5);
    });
    socket.on('error', () => resolve(true));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(true);
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('INVALID_JSON'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', () => reject(new Error('READ_ERROR')));
  });
}

function validateLead(body) {
  for (const k of Object.keys(body)) {
    if (!ALLOWED_KEYS.has(k)) return { error: 'Campos no permitidos.' };
  }
  if (typeof body.control === 'string' && body.control.trim() !== '') {
    return { honeypot: true };
  }
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const telefono = typeof body.telefono === 'string' ? body.telefono.trim() : '';
  const objetivo = typeof body.objetivo === 'string' ? body.objetivo.trim() : '';
  const privacidad = body.privacidad === true;

  if (nombre.length < 2 || nombre.length > 70 || /[\r\n]/.test(nombre)) {
    return { error: 'Introduce un nombre válido.' };
  }
  if (
    email.length < 5 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    /[\r\n]/.test(email)
  ) {
    return { error: 'Introduce un correo electrónico válido.' };
  }
  if (!/^[+\d\s().-]{6,25}$/.test(telefono)) {
    return { error: 'Introduce un número de teléfono válido.' };
  }
  if (!OBJETIVOS.has(objetivo)) {
    return { error: 'Selecciona un objetivo válido.' };
  }
  if (!privacidad) {
    return { error: 'Debes aceptar la Política de Privacidad.' };
  }
  return { data: { nombre, email, telefono, objetivo } };
}

async function sendViaAhaSend({ nombre, email, telefono, objetivo }) {
  if (!AHASEND_API_KEY || !AHASEND_ACCOUNT_ID) {
    throw new Error('AHASEND_NOT_CONFIGURED');
  }
  const safeNombre = escapeHtml(nombre);
  const safeEmail = escapeHtml(email);
  const safeTelefono = escapeHtml(telefono);
  const safeObjetivo = escapeHtml(objetivo);
  const nowIso = new Date().toISOString();

  const html = `
    <div style="font-family:Arial,sans-serif;background:#faf9f4;padding:24px;color:#152e2c;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d9d6ca;border-radius:8px;overflow:hidden;">
        <div style="background:#093e3e;color:#faf9f4;padding:20px 24px;">
          <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#e7cc91;">SALA FORJA · NUEVO LEAD</p>
          <h1 style="margin:6px 0 0;font-size:22px;font-weight:400;font-family:Georgia,serif;">Nueva solicitud de llamada</h1>
        </div>
        <div style="padding:24px;font-size:15px;line-height:1.6;">
          <p><strong>Nombre:</strong> ${safeNombre}</p>
          <p><strong>Correo electrónico:</strong> <a href="mailto:${safeEmail}">${safeEmail}</a></p>
          <p><strong>Teléfono:</strong> <a href="tel:${safeTelefono}">${safeTelefono}</a></p>
          <p><strong>Objetivo principal:</strong> ${safeObjetivo}</p>
          <p style="font-size:12px;color:#5a6d69;margin-top:20px;">Consentimiento RGPD aceptado · Origen: salaforja.grupomarcosgarate.com · ${nowIso}</p>
        </div>
      </div>
    </div>`;

  const text = [
    'SALA FORJA - NUEVA SOLICITUD DE LLAMADA',
    `Nombre: ${nombre}`,
    `Correo: ${email}`,
    `Teléfono: ${telefono}`,
    `Objetivo: ${objetivo}`,
    `Consentimiento RGPD: Sí (${nowIso})`,
  ].join('\n');

  const res = await fetch(
    `https://api.ahasend.com/v2/accounts/${encodeURIComponent(AHASEND_ACCOUNT_ID)}/messages`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${AHASEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: { email: FROM_EMAIL, name: 'Sala Forja' },
        recipients: [{ email: TO_EMAIL, name: 'Marcos Garate' }],
        reply_to: { email, name: nombre },
        subject: `Nueva solicitud Sala Forja · ${nombre}`,
        html_content: html,
        text_content: text,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`AHASEND_HTTP_${res.status}`);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    return json(res, 200, { ok: true });
  }
  if (req.url !== '/api/lead' || req.method !== 'POST') {
    return json(res, 404, { ok: false, error: 'Ruta no encontrada.' });
  }

  const origin = req.headers.origin;
  if (origin && origin !== ALLOWED_ORIGIN) {
    return json(res, 403, { ok: false, error: 'Origen no autorizado.' });
  }
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return json(res, 415, { ok: false, error: 'Formato inválido.' });
  }

  const ip = getClientIp(req);
  const allowed = await checkRateLimit(ip);
  if (!allowed) {
    return json(res, 429, {
      ok: false,
      error: 'Has enviado demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.',
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return json(res, err.message === 'BODY_TOO_LARGE' ? 413 : 400, {
      ok: false,
      error: 'Datos de solicitud inválidos.',
    });
  }

  const validated = validateLead(body);
  if (validated.honeypot) {
    return json(res, 200, { ok: true });
  }
  if (validated.error) {
    return json(res, 400, { ok: false, error: validated.error });
  }

  try {
    await sendViaAhaSend(validated.data);
    return json(res, 200, { ok: true });
  } catch (err) {
    console.error('[salaforja-api] send_failed:', err instanceof Error ? err.message : 'unknown');
    return json(res, 502, {
      ok: false,
      error: 'No se pudo enviar tu solicitud en este momento. Inténtalo de nuevo.',
    });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[salaforja-api] listening on :${PORT}`);
});
