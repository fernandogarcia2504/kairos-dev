// Tercer nivel de seguridad: la PROPIEDAD del dato.
// El rol dice "eres docente"; esto dice "y este curso es tuyo".
// También aplica RN06: un curso cerrado o de un periodo cerrado es solo histórico (nadie lo modifica).
const AppError = require('../utils/AppError');
const { Curso, Inscripcion, Periodo } = require('../models');

const MENSAJE_HISTORICO = 'El periodo está cerrado: este curso es solo histórico y no se puede modificar';

// RN06: lanza 409 si el curso está cerrado o su periodo está cerrado.
async function asegurarCursoAbierto(cursoOId) {
  const curso = cursoOId?.estado !== undefined ? cursoOId : await Curso.findById(cursoOId).select('estado periodo_id');
  if (!curso) throw AppError.notFound('Curso no encontrado');
  if (curso.estado === 'cerrado') throw AppError.conflict(MENSAJE_HISTORICO);
  const periodo = await Periodo.findById(curso.periodo_id).select('estado');
  if (periodo?.estado === 'cerrado') throw AppError.conflict(MENSAJE_HISTORICO);
  return curso;
}

// RN06 para catálogos: lanza 409 si el periodo está cerrado.
async function asegurarPeriodoAbierto(periodoId) {
  if (!periodoId) return;
  const periodo = await Periodo.findById(periodoId).select('estado');
  if (periodo?.estado === 'cerrado') throw AppError.conflict('El periodo está cerrado: solo es histórico');
}

// `editar: true` en toda operación que modifica algo del curso (RN06).
async function asegurarDocenteDelCurso(user, cursoId, { editar = false } = {}) {
  const curso = await Curso.findById(cursoId);
  if (!curso) throw AppError.notFound('Curso no encontrado');
  if (user.rol !== 'admin' && (user.rol !== 'docente' || !curso.docente_id?.equals(user._id))) {
    throw AppError.forbidden('Este curso no te pertenece');
  }
  if (editar) await asegurarCursoAbierto(curso);
  return curso;
}

async function asegurarInscrito(alumnoId, cursoId, { editar = false } = {}) {
  const insc = await Inscripcion.findOne({ alumno_id: alumnoId, curso_id: cursoId, estado: { $ne: 'baja' } });
  if (!insc) throw AppError.forbidden('No estás inscrito en este curso');
  if (editar) await asegurarCursoAbierto(cursoId);
  return insc;
}

// Filtro para listados: un docente solo ve sus cursos; admin ve todo.
async function filtroCursosVisibles(user) {
  if (user.rol === 'admin') return {};
  const ids = await Curso.find({ docente_id: user._id }).distinct('_id');
  return { curso_id: { $in: ids } };
}

module.exports = { asegurarDocenteDelCurso, asegurarInscrito, asegurarCursoAbierto, asegurarPeriodoAbierto, filtroCursosVisibles, MENSAJE_HISTORICO };
