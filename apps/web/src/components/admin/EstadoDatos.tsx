import {
  describirProgramacion,
  etiquetaEstadoCorrida,
  etiquetaOrigen,
  formatDuracion,
  formatFechaHora,
  tiempoRelativo,
  type Corrida,
  type EstadoAdmin,
  type TonoCorrida,
} from '../../api';
import { Insignia, Tarjeta } from '../ui';

const NUMERO = new Intl.NumberFormat('es-AR');

export const TONO_INSIGNIA: Record<TonoCorrida, 'marca' | 'peligro' | 'solida' | 'alerta'> = {
  ok: 'marca',
  error: 'peligro',
  curso: 'solida',
  aviso: 'alerta',
};

/** «2026-10-15» a «15/10/2026» sin pasar por Date (evita el corrimiento por zona horaria). */
export function formatFechaDatos(fecha: string | null | undefined): string {
  if (!fecha) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : fecha;
}

export function formatNumero(n: number | null | undefined): string {
  return typeof n === 'number' ? NUMERO.format(n) : '—';
}

export function EstadoChip({ estado }: { estado: Corrida['estado'] }) {
  const e = etiquetaEstadoCorrida(estado);
  return <Insignia tono={TONO_INSIGNIA[e.tono]}>{e.texto}</Insignia>;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{etiqueta}</dt>
      <dd className="mt-0.5 break-words font-semibold">{children}</dd>
    </div>
  );
}

function BloqueCorrida({ corrida, ahora }: { corrida: Corrida; ahora: number }) {
  const cuando = corrida.finalizado_en ?? corrida.creado_en;
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        <EstadoChip estado={corrida.estado} />
        <span>{tiempoRelativo(cuando, ahora)}</span>
        <span className="text-sm font-normal text-muted">({formatFechaHora(cuando)})</span>
      </p>
      <p className="text-sm text-muted">
        Origen: {etiquetaOrigen(corrida.origen)} · Duración: {formatDuracion(corrida.duracion_s)} · Filas:{' '}
        {formatNumero(corrida.filas_precios)}
      </p>
      {corrida.estado !== 'ok' && corrida.detalle && (
        <p className="break-words text-sm text-danger-fg">{corrida.detalle}</p>
      )}
    </div>
  );
}

export function EstadoDatos({ estado, ahora }: { estado: EstadoAdmin; ahora: number }) {
  const { totales, ultima, ultima_exitosa, programacion, politica } = estado;
  const mostrarExitosa = ultima_exitosa && ultima && ultima_exitosa.id !== ultima.id;

  return (
    <Tarjeta className="p-4 sm:p-5">
      <h2 className="text-lg font-bold">Estado de los datos</h2>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Dato etiqueta="Fecha de los datos">{formatFechaDatos(totales.fecha_datos)}</Dato>
        <Dato etiqueta="Sucursales">{formatNumero(totales.sucursales)}</Dato>
        <Dato etiqueta="Productos">{formatNumero(totales.productos)}</Dato>
        <Dato etiqueta="Precios">{formatNumero(totales.precios)}</Dato>
      </dl>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-muted">Última actualización</h3>
        <div className="mt-1.5">
          {ultima ? (
            <BloqueCorrida corrida={ultima} ahora={ahora} />
          ) : (
            <p className="text-muted">Todavía no se hizo ninguna actualización.</p>
          )}
        </div>
        {mostrarExitosa && (
          <div className="mt-3">
            <h3 className="text-sm font-semibold text-muted">Última correcta</h3>
            <div className="mt-1.5">
              <BloqueCorrida corrida={ultima_exitosa} ahora={ahora} />
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-line pt-4 text-sm">
        <p>{describirProgramacion(programacion, ahora)}</p>
        <p className="mt-1 text-muted">
          {politica.conservar_dias === 0
            ? 'Se conservan todas las fechas de precios (sin purga).'
            : politica.conservar_dias === 1
              ? 'Cada actualización reemplaza los precios anteriores: solo se conserva el día más reciente.'
              : `Se conservan los precios de los últimos ${politica.conservar_dias} días.`}
        </p>
      </div>
    </Tarjeta>
  );
}
