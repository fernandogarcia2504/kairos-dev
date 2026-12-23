import type { TipoDocumento } from '@kairos/api';
import type { Solicitud } from './api';

export const PASOS = [
  { ruta: 'datos', titulo: 'Datos del aspirante' },
  { ruta: 'domicilio', titulo: 'Domicilio y contacto' },
  { ruta: 'emergencia', titulo: 'Contacto de emergencia' },
  { ruta: 'documentos', titulo: 'Documentos' },
  { ruta: 'revision', titulo: 'Revisión y envío' },
] as const;

export type RutaPaso = (typeof PASOS)[number]['ruta'];

const lleno = (...v: (string | number | undefined | null)[]) => v.every((x) => x != null && String(x).trim() !== '');

/** ¿Qué pasos están completos? (se calcula con lo que ya guardó el servidor) */
export function pasosCompletos(s?: Solicitud): boolean[] {
  if (!s) return PASOS.map(() => false);
  const e = s.expediente;
  const d = e?.domicilio;
  const c = s.contacto_emergencia;
  return [
    lleno(s.nombre_completo, e?.fecha_nacimiento, e?.sexo, e?.lugar_nacimiento),
    lleno(d?.codigo_postal, d?.ciudad, d?.municipio, d?.colonia, d?.calle, d?.numero_exterior, s.medios_contacto?.email, s.medios_contacto?.telefono),
    lleno(c?.nombre_completo, c?.parentesco, c?.celular),
    s.documentos.length > 0 && s.documentos.every((x) => !!x.url),
    !!s.solicitud.fecha_envio,
  ];
}

/**
 * La solicitud ya se envió (o ya se resolvió) y se puede seguir corrigiendo documentos, pero no datos.
 * Una solicitud rechazada o aceptada siempre muestra la pantalla de estado (HU04), aunque nunca se haya enviado.
 */
export const enviada = (s?: Solicitud) => !!s?.solicitud.fecha_envio || ['aceptada', 'rechazada'].includes(s?.solicitud.estado ?? '');

export const DOCUMENTO: Record<TipoDocumento, { titulo: string; ayuda: string; accept: string }> = {
  acta: { titulo: 'Acta de nacimiento', ayuda: 'Formato original vigente', accept: '.pdf,.jpg,.jpeg,.png,.heic' },
  curp: { titulo: 'CURP', ayuda: 'Formato oficial descargado directamente de la página del gobierno', accept: '.pdf,.jpg,.jpeg,.png' },
  certificado_secundaria: { titulo: 'Certificado de secundaria', ayuda: 'Formato original descargado o escaneado en PDF', accept: '.pdf,.jpg,.jpeg,.png' },
  comprobante_domicilio: { titulo: 'Comprobante de domicilio', ayuda: 'No mayor a 3 meses (luz, agua, teléfono o predial)', accept: '.pdf,.jpg,.jpeg,.png,.heic' },
  fotografia: { titulo: 'Fotografía', ayuda: 'Forzosamente con fondo blanco', accept: '.jpg,.jpeg,.png,.heic' },
  id_tutor: { titulo: 'Identificación del tutor principal', ayuda: 'INE o pasaporte vigente, ambos lados, en PDF', accept: '.pdf,.jpg,.jpeg,.png' },
};

export const ENTIDADES = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima',
  'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca',
  'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
];

/** "Fernando Garcia Tejeda" → { nombres, primer, segundo } (los dos últimos son apellidos). */
export function dividirNombre(completo = '') {
  const p = completo.trim().split(/\s+/).filter(Boolean);
  if (p.length >= 3) return { nombres: p.slice(0, -2).join(' '), primer: p[p.length - 2], segundo: p[p.length - 1] };
  if (p.length === 2) return { nombres: p[0], primer: p[1], segundo: '' };
  return { nombres: p[0] ?? '', primer: '', segundo: '' };
}

/** "Jalisco, México" ↔ { nacionalidad: 'mexicana', lugar: 'Jalisco' } */
export function dividirLugar(lugar = '') {
  const m = lugar.match(/^(.*),\s*México$/);
  if (m) return { nacionalidad: 'mexicana' as const, lugar: m[1] };
  return lugar ? { nacionalidad: 'extranjera' as const, lugar } : { nacionalidad: 'mexicana' as const, lugar: '' };
}
