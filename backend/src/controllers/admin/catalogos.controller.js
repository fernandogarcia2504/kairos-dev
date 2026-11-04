// CRUD de catálogos: periodos, materias, grupos y conceptos de pago.
const { Periodo, Materia, Grupo, Curso, ConceptoPago, Cargo, Alumno } = require('../../models');
const crearCrud = require('../crud.factory');
const AppError = require('../../utils/AppError');
const escolar = require('../../services/escolar.service');

const enUso = (mensaje) => {
  throw AppError.conflict(mensaje);
};

const periodos = crearCrud(Periodo, {
  campos: ['nombre', 'ciclo', 'fecha_inicio', 'fecha_fin', 'estado'],
  filtros: ['estado', 'ciclo'],
  orden: { fecha_inicio: -1 },
  entidad: 'periodo',
  antesDeEliminar: async (doc) => {
    if (await Grupo.exists({ periodo_id: doc._id })) enUso('El periodo tiene grupos');
  },
});
periodos.cerrar = async (req, res) => res.json(await escolar.cerrarPeriodo(req.params.id, req.user));

const materias = crearCrud(Materia, {
  campos: ['clave', 'nombre', 'nivel', 'descripcion', 'imagen_url', 'activa'],
  filtros: ['nivel', 'activa'],
  orden: { nivel: 1, nombre: 1 },
  entidad: 'materia',
  antesDeEliminar: async (doc) => {
    if (await Curso.exists({ materia_id: doc._id })) enUso('La materia ya se imparte en cursos; desactívala en lugar de borrarla');
  },
});

const grupos = crearCrud(Grupo, {
  campos: ['nombre', 'nivel', 'periodo_id', 'cupo_maximo', 'docente_titular_id'],
  filtros: ['periodo_id', 'nivel'],
  orden: { nivel: 1, nombre: 1 },
  populate: [{ path: 'docente_titular_id', select: 'nombre_completo' }],
  entidad: 'grupo',
  antesDeEliminar: async (doc) => {
    if (await Curso.exists({ grupo_id: doc._id })) enUso('El grupo tiene cursos');
    if (await Alumno.exists({ 'academico.grupo_actual_id': doc._id })) enUso('El grupo tiene alumnos');
  },
});
// Lugares ocupados (para el popup "Aceptar aspirante")
grupos.ocupacion = async (req, res) => {
  const grupo = await Grupo.findById(req.params.id);
  if (!grupo) throw AppError.notFound();
  const ocupados = await Alumno.countDocuments({ estado: 'estudiante', 'academico.grupo_actual_id': grupo._id });
  res.json({ cupo_maximo: grupo.cupo_maximo, ocupados, disponibles: grupo.cupo_maximo - ocupados });
};

const conceptos = crearCrud(ConceptoPago, {
  campos: ['nombre', 'tipo', 'monto', 'recurrente', 'num_mensualidades', 'dia_vencimiento', 'activo'],
  filtros: ['tipo', 'activo'],
  orden: { nombre: 1 },
  entidad: 'concepto_pago',
  antesDeEliminar: async (doc) => {
    if (await Cargo.exists({ concepto_id: doc._id })) enUso('El concepto tiene cargos; desactívalo en lugar de borrarlo');
  },
});

module.exports = { periodos, materias, grupos, conceptos };
