// Validador de Mongoose para campos que guardan un enlace (material, adjuntos, imágenes, aula virtual).
// Solo archivos subidos (s3:clave) o http(s). Nunca `javascript:`, `data:` ni otros esquemas (R16).
const REGEX = /^(s3:[\w\-./]+|https?:\/\/\S+)$/i;

const urlSegura = {
  validator: (v) => v == null || v === '' || REGEX.test(v),
  message: (p) => `${p.path}: solo se aceptan archivos subidos o enlaces http(s)`,
};

module.exports = { urlSegura, REGEX_URL_SEGURA: REGEX };
