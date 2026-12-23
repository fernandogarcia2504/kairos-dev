const { Actividad, Tarea, Examen } = require('./Actividad');

module.exports = {
  Alumno: require('./Alumno'),
  Personal: require('./Personal'),
  Periodo: require('./Periodo'),
  Materia: require('./Materia'),
  Grupo: require('./Grupo'),
  Curso: require('./Curso'),
  Actividad,
  Tarea,
  Examen,
  Entrega: require('./Entrega'),
  Inscripcion: require('./Inscripcion'),
  ConceptoPago: require('./ConceptoPago'),
  Cargo: require('./Cargo'),
  Pago: require('./Pago'),
  Aviso: require('./Aviso'),
  Bitacora: require('./Bitacora'),
  EstadoAdmision: require('./EstadoAdmision'),
  Reinscripcion: require('./Reinscripcion'),
  ...require('./Contador'),
};
