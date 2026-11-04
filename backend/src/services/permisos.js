// Tercer nivel de seguridad: la PROPIEDAD del dato.
// El rol dice "eres docente"; esto dice "y este curso es tuyo".
const AppError = require('../utils/AppError');
const { Curso, Inscripcion } = require('../models');

async function asegurarDocenteDelCurso(user, cursoId) {
  const curso = await Curso.findById(cursoId);
  if (!curso) throw AppError.notFound('Curso no encontrado');
  if (user.rol === 'admin') return curso;
  if (user.rol !== 'docente' || !curso.docente_id?.equals(user._id)) {
    throw AppError.forbidden('Este curso no te pertenece');
  }
  return curso;
}

async function asegurarInscrito(alumnoId, cursoId) {
  const insc = await Inscripcion.findOne({ alumno_id: alumnoId, curso_id: cursoId, estado: { $ne: 'baja' } });
  if (!insc) throw AppError.forbidden('No estás inscrito en este curso');
  return insc;
}

// Filtro para listados: un docente solo ve sus cursos; admin ve todo.
async function filtroCursosVisibles(user) {
  if (user.rol === 'admin') return {};
  const ids = await Curso.find({ docente_id: user._id }).distinct('_id');
  return { curso_id: { $in: ids } };
}

module.exports = { asegurarDocenteDelCurso, asegurarInscrito, filtroCursosVisibles };
