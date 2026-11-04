// Dashboard de administración y acciones rápidas que salen de él.
const dashboard = require('../../services/dashboard.service');
const notificar = require('../../services/notificacion.service');
const bitacora = require('../../services/bitacora.service');
const { formatoMoneda } = require('../../utils/helpers');

module.exports = {
  async resumen(req, res) {
    res.json(await dashboard.resumen(typeof req.query.mes === 'string' ? req.query.mes : undefined));
  },

  // "Enviar recordatorio a los N": avisa a cada alumno con adeudo de más de 30 días.
  async recordatorioAdeudos(req, res) {
    const dias = Math.max(1, Math.min(365, Number(req.body?.dias) || 30));
    const lista = await dashboard.morosos(dias);
    await Promise.all(
      lista.map((d) =>
        notificar.enviar({
          canal: ['correo', 'whatsapp'],
          para: d.contacto?.email || d.contacto?.telefono,
          asunto: 'Recordatorio de pago',
          mensaje: `Hola ${d.nombre_completo.split(' ')[0]}, tienes un adeudo de ${formatoMoneda(d.total)} con ${d.dias} días de atraso. Puedes pagar en línea desde tu portal.`,
        })
      )
    );
    await bitacora.registrar({ entidad: 'cargo', entidad_id: req.user._id, accion: 'recordatorio_adeudos', descripcion: `Recordatorio enviado a ${lista.length} alumnos (>${dias} días)`, user: req.user });
    res.json({ enviados: lista.length });
  },
};
