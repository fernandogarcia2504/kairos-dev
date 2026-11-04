// Arma la app de Express (sin levantar el servidor: así se puede probar con supertest).
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');

const env = require('./config/env');
const { porHost } = require('./middlewares/portal');
const { limiteGeneral } = require('./middlewares/rateLimit');
const { errorHandler, noEncontrado } = require('./middlewares/errorHandler');
const alumnosRoutes = require('./routes/alumnos.routes');
const adminRoutes = require('./routes/admin.routes');
const webhook = require('./controllers/webhook.controller');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY); // 1 si hay un Nginx/Caddy delante (para IP real y hostname)

app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
    credentials: true, // necesario para mandar las cookies de sesión
  })
);
if (!env.esProduccion) app.use(morgan('dev'));

// Webhook ANTES de express.json: necesita el body crudo para validar la firma.
app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), webhook.stripe);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(limiteGeneral);

app.get('/salud', (req, res) => res.json({ ok: true }));

// Un router por portal, elegido por el subdominio.
app.use(porHost(env.ALUMNOS_HOST, alumnosRoutes));
app.use(porHost(env.ADMIN_HOST, adminRoutes));

// Para desarrollo/Postman sin subdominios: http://localhost:3000/alumnos/... y /admin/...
if (env.PORTALES_POR_RUTA) {
  app.use('/alumnos', alumnosRoutes);
  app.use('/admin', adminRoutes);
}

app.use(noEncontrado);
app.use(errorHandler);

module.exports = app;
