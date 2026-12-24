// Una Materia impartida a un Grupo en un Periodo, con su docente ("Pensamiento matemático III · Grupo 3A").
const { Schema, model, Types } = require('mongoose');
const { DIAS } = require('../config/constantes');
const { urlSegura } = require('./urlSegura');

const materialSchema = new Schema({
  unidad: Number,
  tipo: { type: String, enum: ['video', 'documento', 'presentacion', 'enlace'], required: true },
  titulo: { type: String, required: true },
  descripcion: String,
  url: { type: String, required: true, validate: urlSegura },
  duracion: String,
  tamano: String,
  permitir_descarga: { type: Boolean, default: true },
  cuenta_para_avance: { type: Boolean, default: true },
  estado: { type: String, enum: ['borrador', 'programado', 'publicado'], default: 'borrador' },
  fecha_publicacion: Date,
});

const cursoSchema = new Schema(
  {
    materia_id: { type: Types.ObjectId, ref: 'Materia', required: true },
    grupo_id: { type: Types.ObjectId, ref: 'Grupo', required: true },
    periodo_id: { type: Types.ObjectId, ref: 'Periodo', required: true },
    docente_id: { type: Types.ObjectId, ref: 'Personal', index: true },
    horario: [
      {
        _id: false,
        dia: { type: String, enum: DIAS },
        hora_inicio: String, // "10:00"
        hora_fin: String,
      },
    ],
    aula_virtual_url: { type: String, validate: urlSegura },
    cupo_maximo: { type: Number, min: 1 },
    ponderacion: {
      examenes: { type: Number, default: 50, min: 0, max: 100 },
      tareas: { type: Number, default: 40, min: 0, max: 100 },
      participacion: { type: Number, default: 10, min: 0, max: 100 },
    },
    descripcion_alumnos: String,
    visible: { type: Boolean, default: true },
    estado: { type: String, enum: ['activo', 'cerrado'], default: 'activo' },
    unidades: [{ _id: false, numero: Number, titulo: String, fecha_inicio: Date, fecha_fin: Date }],
    material: [materialSchema],
  },
  { timestamps: true }
);

cursoSchema.index({ grupo_id: 1, materia_id: 1 }, { unique: true });

cursoSchema.pre('validate', function () {
  const p = this.ponderacion || {};
  const total = (p.examenes ?? 0) + (p.tareas ?? 0) + (p.participacion ?? 0);
  if (total !== 100) this.invalidate('ponderacion', `La ponderación debe sumar 100 (actual: ${total})`);
});

module.exports = model('Curso', cursoSchema, 'cursos');
