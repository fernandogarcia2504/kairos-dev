// Portal alumnos · rol aspirante (registro pasos 1 a 5).
const { Alumno } = require('../../models');
const env = require('../../config/env');
const aspirantes = require('../../services/aspirante.service');
const estadosAdmision = require('../../services/estadosAdmision.service');

module.exports = {
  // Público, desde la landing (sin sesión)
  async registrar(req, res) {
    res.status(201).json(await aspirantes.registrarDesdeLanding(req.body, { ip: req.ip }));
  },

  // Incluye el texto del estado (nombre, mensaje) y si faltan las condiciones vigentes (HU04, HU05, RF07).
  async miSolicitud(req, res) {
    const a = await Alumno.findById(req.user.id).select('folio nombre_completo expediente medios_contacto contacto_emergencia documentos solicitud');
    const estado = await estadosAdmision.obtener(a.solicitud?.estado);
    res.json({
      ...a.toObject(),
      estado_info: estado && { clave: estado.clave, nombre: estado.nombre, mensaje: estado.mensaje_aspirante, color: estado.color },
      condiciones: {
        version_vigente: env.CONDICIONES_INSCRIPCION_VERSION,
        aceptadas: aspirantes.condicionesVigentes(a),
        fecha_aceptacion: a.solicitud?.condiciones?.fecha_aceptacion ?? null,
      },
    });
  },
  async actualizarDatos(req, res) {
    const a = await aspirantes.actualizarDatos(req.user.id, req.body);
    res.json({ nombre_completo: a.nombre_completo, expediente: a.expediente, medios_contacto: a.medios_contacto, contacto_emergencia: a.contacto_emergencia });
  },
  async subirDocumento(req, res) {
    res.json(await aspirantes.subirDocumento(req.user.id, req.params.tipo, req.body.url));
  },
  async enviar(req, res) {
    res.json(await aspirantes.enviarSolicitud(req.user.id, req.body ?? {}, { ip: req.ip }));
  },
  async aceptarCondiciones(req, res) {
    res.json(await aspirantes.aceptarCondiciones(req.user.id, { ip: req.ip }));
  },
};
