// Portal alumnos · rol aspirante (registro pasos 1 a 5).
const { Alumno } = require('../../models');
const aspirantes = require('../../services/aspirante.service');

module.exports = {
  // Público, desde la landing (sin sesión)
  async registrar(req, res) {
    res.status(201).json(await aspirantes.registrarDesdeLanding(req.body));
  },

  async miSolicitud(req, res) {
    const a = await Alumno.findById(req.user.id).select('folio nombre_completo expediente medios_contacto contacto_emergencia documentos solicitud');
    res.json(a);
  },
  async actualizarDatos(req, res) {
    const a = await aspirantes.actualizarDatos(req.user.id, req.body);
    res.json({ nombre_completo: a.nombre_completo, expediente: a.expediente, medios_contacto: a.medios_contacto, contacto_emergencia: a.contacto_emergencia });
  },
  async subirDocumento(req, res) {
    res.json(await aspirantes.subirDocumento(req.user.id, req.params.tipo, req.body.url));
  },
  async enviar(req, res) {
    res.json(await aspirantes.enviarSolicitud(req.user.id));
  },
};
