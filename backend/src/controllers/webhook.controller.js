const pagos = require('../services/pago.service');

module.exports = {
  // Stripe necesita el body CRUDO (Buffer) para verificar la firma: la ruta usa express.raw, no express.json.
  async stripe(req, res) {
    await pagos.procesarWebhook(req.body, req.headers['stripe-signature']);
    res.json({ recibido: true });
  },
};
