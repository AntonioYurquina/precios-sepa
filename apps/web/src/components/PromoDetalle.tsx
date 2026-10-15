import { useState } from 'react';
import { describirVencimiento, fechaIsoLocal, recortarLeyenda } from '../api';
import { IconoReloj } from './icons';
import { cx, Insignia } from './ui';

interface Props {
  /** Leyenda de la promo (condiciones, medios de pago, vigencia). */
  desc?: string | null;
  /** Fecha ISO de vencimiento. */
  hasta?: string | null;
  className?: string;
}

/**
 * Condición y vencimiento de una promo, siempre visibles (sin hover, para mobile):
 * «vence el dd/mm» —destacado si faltan 7 días o menos— y la leyenda recortada con «Ver completa».
 */
export function PromoDetalle({ desc, hasta, className }: Props) {
  const [abierta, setAbierta] = useState(false);
  const vencimiento = describirVencimiento(hasta, fechaIsoLocal());
  const leyenda = desc?.trim() ? recortarLeyenda(desc) : null;
  if (!vencimiento && !leyenda) return null;

  return (
    <div className={cx('mt-1 space-y-1 text-xs', className)}>
      {vencimiento && (
        <Insignia
          tono={vencimiento.vencida ? 'peligro' : vencimiento.urgente ? 'alerta' : 'neutro'}
          className={cx(vencimiento.urgente && 'ring-1 ring-warn-line')}
        >
          <IconoReloj width={12} height={12} />
          {vencimiento.texto}
        </Insignia>
      )}
      {leyenda && (
        <p className="text-left break-words text-muted">
          {abierta ? leyenda.completo : leyenda.corto}
          {leyenda.truncada && (
            <>
              {' '}
              <button
                type="button"
                aria-expanded={abierta}
                onClick={() => setAbierta((v) => !v)}
                className="font-semibold text-brand-soft-fg underline underline-offset-2"
              >
                {abierta ? 'Ver menos' : 'Ver completa'}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
