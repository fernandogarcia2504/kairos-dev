// Stripe en modo prueba SIMULADO: ninguna llamada sale a internet.
// Se conserva la librería real (incluida la verificación de firmas del webhook) y solo se
// reemplaza paymentIntents.create. Debe cargarse ANTES de src/app.
const crypto = require('crypto');

const ruta = require.resolve('stripe');
const Real = require('stripe');

// `cancelarFalla = true` simula un PaymentIntent que ya se está procesando y Stripe no deja cancelar.
const estado = { instancia: null, llamadas: [], canceladas: [], cancelarFalla: false };

function StripeFalso(key, ...resto) {
  const s = Real(key, ...resto);
  s.paymentIntents.create = async (params, opciones = {}) => {
    estado.llamadas.push({ ...params, _opciones: opciones });
    const id = `pi_test_${crypto.randomBytes(6).toString('hex')}`;
    return { id, amount: params.amount, status: 'requires_payment_method', client_secret: `${id}_secret_prueba` };
  };
  s.paymentIntents.cancel = async (id) => {
    if (estado.cancelarFalla) throw new Error('This PaymentIntent could not be canceled (processing)');
    estado.canceladas.push(id);
    return { id, status: 'canceled' };
  };
  estado.instancia = s;
  return s;
}

require.cache[ruta].exports = StripeFalso;

// Firma un evento con el secreto de prueba, igual que lo haría Stripe.
function firmar(payload) {
  return Real.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
}

module.exports = { estado, firmar };
