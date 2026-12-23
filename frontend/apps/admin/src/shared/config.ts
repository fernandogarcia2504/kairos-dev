const cicloActual = (d = new Date()) => {
  const a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}–${a + 1}`;
};

export const ESCUELA = {
  nombre: 'Instituto Kairos Online',
  // El ciclo empieza en agosto (semestres Ago–Ene y Feb–Jul, ver backend/src/services/periodo.service.js).
  ciclo: `Ciclo escolar ${cicloActual()}`,
  telefonoControlEscolar: '55 5951 8331',
};
