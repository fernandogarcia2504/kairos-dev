import { Toaster as Sonner, toast } from 'sonner';

/** Notificaciones (éxito / error) con los colores del sistema. Va una vez en la raíz de cada app. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      gap={10}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-[360px] items-start gap-3 rounded-[12px] border border-borde bg-superficie px-4 py-3.5 shadow-[0_12px_32px_rgb(0_0_0/0.12)] font-sans',
          title: 'text-cuerpo-fuerte text-texto',
          description: 'text-pequeno text-texto-2',
          success: '[&_[data-icon]]:text-marca',
          error: 'border-peligro-fondo [&_[data-icon]]:text-peligro',
          icon: 'mt-0.5',
        },
      }}
    />
  );
}

export const avisar = {
  exito: (titulo: string, descripcion?: string) => toast.success(titulo, { description: descripcion }),
  error: (titulo: string, descripcion?: string) => toast.error(titulo, { description: descripcion }),
  info: (titulo: string, descripcion?: string) => toast(titulo, { description: descripcion }),
};
