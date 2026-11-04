// Subida (URL prefirmada) y descarga (URL temporal) de archivos en S3. Se usa en los dos portales.
const archivos = require('../services/archivo.service');

module.exports = {
  async subir(req, res) {
    res.status(201).json(await archivos.urlSubida(req.user, req.body));
  },
  async url(req, res) {
    const q = req.validQuery;
    res.json(await archivos.urlDescarga(req.user, q.ref, { descargar: q.descargar === 'true', nombre: q.nombre }));
  },
};
