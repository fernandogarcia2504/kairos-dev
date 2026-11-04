const crypto = require('crypto');

// Copia solo los campos permitidos (evita "mass assignment": que el cliente mande estado, acceso, rol, etc.).
function pick(obj = {}, campos = []) {
  const out = {};
  for (const c of campos) if (obj[c] !== undefined) out[c] = obj[c];
  return out;
}

// Contraseña temporal legible (sin caracteres que se confunden: 0/O, 1/l/I).
function passwordTemporal(longitud = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(longitud);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function sumarDias(fecha, dias) {
  const d = new Date(fecha);
  d.setDate(d.getDate() + dias);
  return d;
}

function calcularEdad(fechaNacimiento, hoy = new Date()) {
  if (!fechaNacimiento) return undefined;
  const n = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - n.getFullYear();
  const m = hoy.getMonth() - n.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < n.getDate())) edad -= 1;
  return edad;
}

const redondear = (n, dec = 1) => (n == null ? null : Math.round(n * 10 ** dec) / 10 ** dec);

function paginacion(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

const formatoMoneda = (n) => `$${Number(n ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

module.exports = { formatoMoneda, pick, passwordTemporal, sumarDias, calcularEdad, redondear, paginacion };
