// Valida req.body / req.params con un esquema zod antes de llegar al controlador.
// En Express 5 req.query es de solo lectura, por eso la query validada se deja en req.validQuery.
const validate =
  (schemas = {}) =>
  (req, res, next) => {
    if (schemas.params) req.params = schemas.params.parse(req.params);
    if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
    if (schemas.query) req.validQuery = schemas.query.parse(req.query);
    next();
  };

module.exports = validate;
