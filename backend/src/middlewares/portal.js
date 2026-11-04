// Enruta según el subdominio: alumnos.kairos… → router de alumnos; admin.kairos… → router de admin.
const porHost = (host, router) => (req, res, next) => (req.hostname === host ? router(req, res, next) : next());

module.exports = { porHost };
