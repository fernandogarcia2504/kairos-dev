import { motion } from 'motion/react';
import { Alerta, Button, aparecer } from '@kairos/ui';
import { usePaso } from '../contexto';
import { Acciones, Progreso, TituloPaso } from '../components/Formulario';
import { TarjetaDocumento } from '../components/TarjetaDocumento';
import { enviada } from '../pasos';

export default function PasoDocumentos() {
  const { solicitud, numero, siguiente, anterior } = usePaso('documentos');
  const faltan = solicitud.documentos.filter((d) => !d.url).length;
  return (
    <div className="flex w-full flex-col gap-7">
      <Progreso paso={numero} />
      <TituloPaso titulo="Documentos" descripcion="Sube cada documento en el formato indicado. Control Escolar los revisará y te mandaremos el estatus por correo electrónico." />
      <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.05 } } }} className="grid w-full grid-cols-2 gap-4">
        {solicitud.documentos.map((d) => (
          <motion.div key={d.tipo} variants={aparecer}>
            <TarjetaDocumento doc={d} enviada={enviada(solicitud)} className="h-full" />
          </motion.div>
        ))}
      </motion.div>
      {faltan > 0 && (
        <Alerta tipo="info">
          Te {faltan === 1 ? 'falta 1 documento' : `faltan ${faltan} documentos`}. Puedes guardar tu avance y regresar después: lo que ya subiste no se pierde.
        </Alerta>
      )}
      <Acciones>
        <Button variante="secundario" onClick={anterior}>
          Regresar
        </Button>
        <Button onClick={siguiente} disabled={faltan > 0} title={faltan > 0 ? 'Sube todos los documentos para continuar' : undefined}>
          Continuar a revisión y envío →
        </Button>
      </Acciones>
    </div>
  );
}
