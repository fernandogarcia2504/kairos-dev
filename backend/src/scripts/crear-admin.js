// Crea el primer administrador (nadie más puede crearlo porque /personal requiere ser admin).
// Uso: npm run crear-admin -- "Nombre Completo" correo@kairos.edu.mx
const { conectar, desconectar } = require('../config/db');
const { Personal } = require('../models');
const { hashPassword } = require('../services/auth.service');
const { passwordTemporal } = require('../utils/helpers');

(async () => {
  const [nombre, email] = process.argv.slice(2);
  if (!nombre || !email) {
    console.error('Uso: npm run crear-admin -- "Nombre Completo" correo@dominio');
    process.exit(1);
  }
  try {
    await conectar();
    if (await Personal.exists({ email: email.toLowerCase() })) throw new Error('Ya existe un usuario con ese correo');
    const password = passwordTemporal(14);
    await Personal.create({ nombre_completo: nombre, email, rol: 'admin', password_hash: await hashPassword(password), debe_cambiar_password: true });
    console.log(`✅ Admin creado: ${email}\n   Contraseña temporal: ${password}\n   (se pedirá cambiarla en el primer login)`);
  } catch (err) {
    console.error('❌', err.message);
    process.exitCode = 1;
  } finally {
    await desconectar();
  }
})();
