# Contexto del Proyecto — Sala Forja (`apps/academia`)

**Última actualización:** 30/12/2026  
**Dominio objetivo:** `https://salaforja.grupomarcosgarate.com`  
**Repositorio GitHub:** `https://github.com/FranDecap/Sala-Forja-Marcos` (rama `main`)

---

## 1. Descripción General
Landing page provisoria para **Sala Forja**, la academia online de mentoría inmobiliaria impartida por **Marcos Garate**, diseñada para captación de leads y solicitud de llamadas informativas.

---

## 2. Datos Fiscales y Legales Aplicados
Extraídos de la web principal (`D:\CLINE\Software Marcos\apps\web\src\config\legalAvisoCookies.ts`, `legalPrivacidad.ts` y `legalPoliciesData.ts`):

- **Titular / Responsable:** Estudi Nou Vendrell S.L.U.
- **NIF:** B21737465
- **Dirección:** Calafell, 43882 (Tarragona, España)
- **Teléfono:** 608 671 268
- **Correo electrónico:** `info@grupomarcosgarate.com`
- **Jurisdicción:** Juzgados y Tribunales de Tarragona

---

## 3. Cambios Realizados en `D:\CLINE\Software Marcos\apps\academia`

### Archivos actualizados y creados
- `index.html`:
  - Añadido **footer compacto** acorde al diseño (`#faf9f4` / `#093e3e`) con titularidad, NIF, dirección, email de contacto, enlaces legales y retorno arriba.
  - Añadido **checkbox obligatorio de aceptación de Política de Privacidad** y **primera capa informativa RGPD** en el modal de solicitud de llamada.
  - Ajustado el manejador `onsubmit` del formulario para evitar errores `HTTP 405` en servidor estático, redirigiendo limpiamente a `/gracias.html` (manteniendo el honeypot `control` y el aviso en `file://`).
- `gracias.html`:
  - Adaptada al diseño de Sala Forja con enlace directo `mailto:info@grupomarcosgarate.com` y enlaces legales en el pie.
- `aviso-legal.html`:
  - Aviso Legal completo conforme a la **LSSI-CE** con datos identificativos de Estudi Nou Vendrell S.L.U. y dominio `salaforja.grupomarcosgarate.com`.
- `privacidad.html`:
  - Política de Privacidad conforme al **RGPD** y **LOPDGDD** adaptada a la captación de solicitudes de llamada/mentoría, derechos ARSOLP y reclamación ante la AEPD.
- `cookies.html`:
  - Política de Cookies conforme al **art. 22.2 LSSI-CE** adaptada a la landing provisoria (cookies técnicas necesarias y eventuales servicios externos como `youtube-nocookie.com` o Calendly si se habilitan).
- `README.md`:
  - Documentación básica del proyecto.
- `Context.md`:
  - Este archivo de contexto.

---

## 4. Repositorio GitHub
- Creado el repositorio público **`FranDecap/Sala-Forja-Marcos`** (`https://github.com/FranDecap/Sala-Forja-Marcos`).
- Publicados los archivos de `apps/academia` en la rama `main`.

---

## 5. Despliegue en VPS (`Vps Marcos.md`)
- **Host Tailscale:** `100.89.101.115` (`vmi3787310`) · **IP pública:** `169.58.135.93`
- **Archivos estáticos en VPS:** `/opt/software-marcos/volumes/salaforja-site/` (`index.html`, `gracias.html`, `aviso-legal.html`, `privacidad.html`, `cookies.html`)
- **Contenedor:** `mg-salaforja-web` (`nginxinc/nginx-unprivileged:alpine`)
  - Sin usuario root, `--read-only`, `--cap-drop ALL`, `--security-opt no-new-privileges:true`, `--tmpfs` en `/tmp` y `/var/cache/nginx`, conectado únicamente a `software-marcos_edge_network` sin puertos públicos.
- **Reverse Proxy y SSL (`Caddyfile`):**
  - Actualizado `D:\CLINE\Software Marcos\infrastructure\docker\Caddyfile` y `/opt/software-marcos/repo/infrastructure/docker/Caddyfile`.
  - Añadido bloque `salaforja.grupomarcosgarate.com` con SSL automático (Let's Encrypt), `crowdsec_access_log`, compresión `zstd gzip`, HSTS, CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy` y `Permissions-Policy`.
  - Validado y recargado `mg-caddy-proxy`; comprobado `200 OK` en todas las rutas internas.

---

## 6. Pendiente (Acción Manual en Cloudflare)
No se dispone de token de API de Cloudflare en el entorno. Para activar el subdominio con SSL público:
1. Acceder a **Cloudflare** → zona `grupomarcosgarate.com` → **DNS → Records**.
2. Crear registro **A**:
   - **Name:** `salaforja`
   - **IPv4 address:** `169.58.135.93`
   - **Proxy status:** Proxied (nube naranja), con SSL/TLS en modo **Full (strict)**.
