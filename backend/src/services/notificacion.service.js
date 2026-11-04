// Punto único para avisar por correo / WhatsApp.
// Por ahora solo registra en consola; aquí conectas tu proveedor (SMTP, API de WhatsApp, etc.).
// Se llama DESPUÉS de guardar en BD: si falla el envío no se deshace la operación.
async function enviar({ canal = ['correo'], para, asunto, mensaje }) {
  try {
    console.log(`[notificacion] ${canal.join('+')} → ${para}: ${asunto}\n${mensaje}`);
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
  calificacionesPublicadas: (curso, corte) =>
    enviar({ canal: ['correo'], para: `curso:${curso._id}`, asunto: 'Calificaciones publicadas', mensaje: corte }),
  enviar,
};
