// CRUD genérico: listar (con filtros y paginación), obtener, crear, actualizar, eliminar.
// Cada recurso declara qué campos se pueden escribir (lista blanca) y qué filtros acepta.
const AppError = require('../utils/AppError');
const { pick, paginacion } = require('../utils/helpers');
const bitacora = require('../services/bitacora.service');

/**
 * @param {import('mongoose').Model} Model
 * @param {object} op
 * @param {string[]} op.campos              Campos que se aceptan al crear.
 * @param {string[]} [op.camposActualizar]  Campos que se aceptan al actualizar (por defecto = campos).
 * @param {string[]} [op.filtros]           Parámetros de query permitidos como filtro (?estado=activo).
 * @param {string|object[]} [op.populate]
 * @param {object} [op.orden]
 * @param {string} [op.entidad]             Nombre para la bitácora (si se omite, no se registra).
 * @param {(req)=>Promise<object>|object} [op.alcance]  Filtro extra según quién pregunta (p. ej. docente solo sus cursos).
 * @param {(data, req)=>Promise<void>} [op.antesDeGuardar]  Reglas extra al crear/actualizar.
 * @param {(doc, req)=>Promise<void>} [op.antesDeEliminar] Para impedir borrar algo que está en uso.
 */
function crearCrud(Model, op) {
  const camposActualizar = op.camposActualizar || op.campos;
  const alcance = async (req) => (op.alcance ? await op.alcance(req) : {});

  const filtrosDeQuery = (query) => {
    const f = {};
    for (const k of op.filtros || []) {
      const v = query[k];
      if (typeof v === 'string' && v !== '') f[k] = v; // solo strings: nada de objetos tipo {$ne: …}
    }
    return f;
  };

  async function buscar(req) {
    const doc = await Model.findOne({ _id: req.params.id, ...(await alcance(req)) }).populate(op.populate || []);
    if (!doc) throw AppError.notFound(`${Model.modelName} no encontrado`);
    return doc;
  }

  return {
    async listar(req, res) {
      const { page, limit, skip } = paginacion(req.query);
      const filtro = { ...filtrosDeQuery(req.query), ...(await alcance(req)) };
      const [datos, total] = await Promise.all([
        Model.find(filtro).sort(op.orden || { createdAt: -1 }).skip(skip).limit(limit).populate(op.populate || []),
        Model.countDocuments(filtro),
      ]);
      res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
    },

    async obtener(req, res) {
      res.json(await buscar(req));
    },

    async crear(req, res) {
      const data = pick(req.body, op.campos);
      if (op.antesDeGuardar) await op.antesDeGuardar(data, req);
      const doc = await Model.create(data);
      if (op.entidad) {
        await bitacora.registrar({ entidad: op.entidad, entidad_id: doc._id, accion: `${op.entidad}_creado`, user: req.user });
      }
      res.status(201).json(doc);
    },

    async actualizar(req, res) {
      const doc = await buscar(req);
      const data = pick(req.body, camposActualizar);
      if (op.antesDeGuardar) await op.antesDeGuardar(data, req, doc);
      const antes = pick(doc.toObject(), Object.keys(data));
      doc.set(data);
      await doc.save(); // save (no findByIdAndUpdate) para que corran validadores y hooks
      const cambios = bitacora.diferencias(antes, pick(doc.toObject(), Object.keys(data)));
      if (op.entidad && cambios) {
        await bitacora.registrar({ entidad: op.entidad, entidad_id: doc._id, accion: `${op.entidad}_actualizado`, user: req.user, cambios });
      }
      res.json(doc);
    },

    async eliminar(req, res) {
      const doc = await buscar(req);
      if (op.antesDeEliminar) await op.antesDeEliminar(doc, req);
      await doc.deleteOne();
      if (op.entidad) {
        await bitacora.registrar({ entidad: op.entidad, entidad_id: doc._id, accion: `${op.entidad}_eliminado`, user: req.user, cambios: { antes: doc.toObject() } });
      }
      res.status(204).end();
    },
  };
}

module.exports = crearCrud;
