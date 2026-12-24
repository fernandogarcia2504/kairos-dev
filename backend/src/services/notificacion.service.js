// Punto único para avisar por correo / WhatsApp.
// Por ahora solo registra en consola; aquí conectas tu proveedor (SMTP, API de WhatsApp, etc.).
// Se llama DESPUÉS de guardar en BD: si falla el envío no se deshace la operación.
// R2: el log nunca lleva el cuerpo (contraseñas temporales, motivos, datos personales) y el destinatario va enmascarado.
// El personal recibe las contraseñas temporales en la respuesta de la API, no en la consola.
const enmascarar = (para) => {
  const v = String(para ?? '');
  if (v.includes('@')) return `${v[0] ?? ''}***@${v.split('@')[1]}`;
  return v.length > 4 ? `***${v.slice(-4)}` : v || '—';
};

async function enviar({ canal = ['correo'], para, asunto, mensaje }) {
  try {
    void mensaje; // aquí se pasa al proveedor real; nunca a los logs
    console.log(`[notificacion] ${canal.join('+')} → ${enmascarar(para)}: ${asunto}`);
  } catch (err) {
    console.error('[notificacion] fallo al enviar', err);
  }
}

module.exports = {
  credencialesAspirante: (alumno, username, password) =>
    enviar({
      canal: ['whatsapp'],
      para: alumno.medios_contacto?.telefono,
      asunto: 'Acceso a tu solicitud',
      mensaje: `Folio ${alumno.folio}. Usuario: ${username} · Contraseña temporal: ${password}`,
    }),
  documentoRechazado: (alumno, doc) =>
    enviar({
      canal: ['correo', 'whatsapp'],
      para: alumno.medios_contacto?.email || alumno.medios_contacto?.telefono,
      asunto: 'Documento por corregir',
      mensaje: `Tu ${doc.tipo} necesita corrección: ${doc.mensaje_para_aspirante || doc.motivo_rechazo}. Plazo: ${doc.fecha_limite_correccion?.toLocaleDateString('es-MX')}`,
    }),
  solicitudLista: (alumno) =>
    enviar({ canal: ['correo'], para: 'control-escolar', asunto: 'Solicitud lista para aceptar', mensaje: `Folio ${alumno.folio}` }),
  aspiranteAceptado: (alumno, password) =>
    enviar({
      canal: ['correo', 'whatsapp'],
      para: alumno.medios_contacto?.email || alumno.medios_contacto?.telefono,
      asunto: '¡Bienvenido a Kairos!',
      mensaje: `Tu matrícula es ${alumno.matricula}. Contraseña temporal: ${password}`,
    }),
  solicitudRechazada: (alumno) =>
    enviar({
      canal: ['correo', 'whatsapp'],
      para: alumno.medios_contacto?.email || alumno.medios_contacto?.telefono,
      asunto: 'Resultado de tu solicitud',
      mensaje: `Folio ${alumno.folio}: tu solicitud no fue aceptada. Entra al portal para ver el motivo.`,
    }),
  estadoSolicitud: (alumno, estado) =>
    enviar({
      canal: ['correo', 'whatsapp'],
      para: alumno.medios_contacto?.email || alumno.medios_contacto?.telefono,
      asunto: `Tu solicitud: ${estado?.nombre ?? alumno.solicitud?.estado}`,
      mensaje: estado?.mensaje_aspirante || `Folio ${alumno.folio}. Entra al portal para ver el detalle.`,
    }),
  reinscripcion: (alumno, estado, detalle = '') =>
    enviar({
      canal: ['correo'],
      para: alumno.medios_contacto?.email || alumno.medios_contacto?.telefono,
      asunto: `Reinscripción ${estado}`,
      mensaje: `Matrícula ${alumno.matricula}. ${detalle}`.trim(),
    }),
  calificacionesPublicadas: (curso, corte) =>
    enviar({ canal: ['correo'], para: `curso:${curso._id}`, asunto: 'Calificaciones publicadas', mensaje: corte }),
  enviar,
};
