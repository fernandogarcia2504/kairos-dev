// Mismo controlador para los dos portales; cambia el modelo contra el que se autentica.
const auth = require('../services/auth.service');
const { COOKIE_REFRESH } = require('../services/token.service');

const crearAuthController = (portal) => ({
  async login(req, res) {
    res.json(await auth.login(portal, req.body.usuario, req.body.password, res));
  },
  async refrescar(req, res) {
    res.json(await auth.refrescar(portal, req.cookies?.[COOKIE_REFRESH(portal)], res));
  },
  async logout(req, res) {
    await auth.logout(portal, req.user.id, res);
    res.status(204).end();
  },
  async cambiarPassword(req, res) {
    res.json(await auth.cambiarPassword(portal, req.user.id, req.body.actual, req.body.nueva, res));
  },
  async yo(req, res) {
    res.json(await auth.perfil(portal, req.user.id));
  },
});

module.exports = crearAuthController;
