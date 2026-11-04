import { motion } from 'motion/react';
import type { Material } from '@kairos/api';
import { formato } from '@kairos/api';
import { EstadoVacio, Escalonado, aparecer, iconoDescargar } from '@kairos/ui';
import { abrir } from '@/shared/archivos';
import { colorExtension, extension } from '../util';

/** Figma "Material": tarjetas de archivo en 2 columnas con insignia de tipo y botón de descarga. */
export function SeccionMaterial({ material }: { material: Material[] }) {
  const docs = material.filter((m) => m.tipo === 'documento' || m.tipo === 'presentacion');
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-titulo-tarjeta text-texto">Material</h2>
        <p className="text-pequeno text-texto-2">Lecturas, presentaciones y formatos · Ábrelos aquí o descárgalos</p>
      </div>
      {docs.length === 0 ? (
        <div className="w-[732px] rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
          <EstadoVacio titulo="Sin material por ahora" descripcion="Cuando tu docente suba lecturas o presentaciones, aparecerán aquí." />
        </div>
      ) : (
        <Escalonado className="grid w-[732px] grid-cols-2 gap-x-4 gap-y-3">
          {docs.map((m) => {
            const ext = extension(m);
            return (
              <motion.div
                key={m._id}
                variants={aparecer}
                whileHover={{ y: -2 }}
                className="flex items-center gap-3.5 rounded-tarjeta border border-borde bg-superficie p-3.5 shadow-tarjeta"
              >
                <button type="button" onClick={() => abrir(m.url)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                  <span className={`flex h-12 w-11 shrink-0 items-center justify-center rounded-[8px] text-chip ${colorExtension[ext]}`}>{ext}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 text-cuerpo-fuerte text-texto">{m.titulo}</span>
                    <span className="text-pequeno text-texto-2">{formato.fecha(m.fecha_publicacion ?? m.createdAt)}</span>
                  </span>
                </button>
                {m.permitir_descarga && (
                  <button
                    type="button"
                    aria-label={`Descargar ${m.titulo}`}
                    onClick={() => abrir(m.url, { descargar: true, nombre: m.titulo })}
                    className="flex size-10 shrink-0 items-center justify-center rounded-control border border-borde bg-superficie transition-colors hover:border-borde-fuerte hover:bg-sutil"
                  >
                    <img src={iconoDescargar} width={16} height={16} alt="" />
                  </button>
                )}
              </motion.div>
            );
          })}
        </Escalonado>
      )}
    </>
  );
}
