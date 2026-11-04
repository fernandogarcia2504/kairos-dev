// Error con código HTTP. Lánzalo desde servicios o controladores; el errorHandler lo convierte en respuesta.
class AppError extends Error {
  constructor(status, mensaje, detalles) {
    super(mensaje);
    this.status = status;
    this.detalles = detalles;
  }

  static badRequest(m, d) { return new AppError(400, m, d); }
  static unauthorized(m = 'No autenticado') { return new AppError(401, m); }
  static forbidden(m = 'No tienes permiso para esta acción') { return new AppError(403, m); }
  static notFound(m = 'No encontrado') { return new AppError(404, m); }
  static conflict(m, d) { return new AppError(409, m, d); }
}

module.exports = AppError;
