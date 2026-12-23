// Avisos. Admin: cualquier alcance. Docente: solo a sus cursos (alcance = curso).
const { Aviso, Curso } = require('../../models');
const crearCrud = require('../crud.factory');
const AppError = require('../../utils/AppError');
const { asegurarRefEnPrefijo } = require('../../services/archivo.service');

module.exports = crearCrud(Aviso, {
  campos: ['titulo', 'mensaje', 'adjuntos', 'imagen_url', 'destinatarios', 'prioridad', 'estado', 'fecha_publicacion', 'fecha_limite'],
  filtros: ['estado', 'prioridad'],
  orden: { fecha_publicacion: -1, createdAt: -1 },
  populate: [{ path: 'autor_id', select: 'nombre_completo' }],
  entidad: 'aviso',
  // Un docente solo ve y edita sus avisos
  alcance: (req) => (req.user.rol === 'docente' ? { autor_id: req.user._id } : {}),
  antesDeGuardar: async (data, req, doc) => {
    // Los archivos subidos a S3 para avisos deben vivir en avisos/
    if (data.imagen_url) asegurarRefEnPrefijo(data.imagen_url, 'avisos/');
    for (const a of data.adjuntos || []) asegurarRefEnPrefijo(a.url, 'avisos/');
    if (!doc) {
      // autor_* nunca vienen del cliente
      data.autor_id = req.user._id;
      data.autor_rol = req.user.rol;
    }
    if (data.estado === 'publicado') {
      data.fecha_publicacion = data.fecha_publicacion ? new Date(data.fecha_publicacion) : new Date();
      if (data.fecha_publicacion > new Date()) data.estado = 'programado';
    }
    // RF16: cada segmento necesita sus datos (qué periodo, qué semestre, qué situación…)
    if (data.destinatarios) {
      const d = data.destinatarios;
      if (['periodo', 'grupo', 'curso'].includes(d.alcance) && !d.ids?.length) throw AppError.badRequest(`Elige al menos un ${d.alcance}`);
      if (d.alcance === 'semestre' && !d.niveles?.length) throw AppError.badRequest('Elige al menos un semestre');
      if (d.alcance === 'situacion' && !d.situaciones?.length) throw AppError.badRequest('Elige al menos una situación escolar');
    }
    if (req.user.rol === 'docente' && data.destinatarios) {
      const ids = data.destinatarios.ids || [];
      if (data.destinatarios.alcance !== 'curso') throw AppError.forbidden('Los docentes solo pueden enviar avisos a sus cursos');
      const propios = await Curso.countDocuments({ _id: { $in: ids }, docente_id: req.user._id });
      if (!ids.length || propios !== ids.length) throw AppError.forbidden('Algún curso no es tuyo');
    }
  },
});
