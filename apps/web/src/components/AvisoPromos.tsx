import { contarPromos, DIAS_VENCE_PRONTO, describirVencimiento, fechaIsoLocal, textoConteoPromos } from '../api';
import { IconoAlerta } from './icons';

interface ItemConPromo {
  es_promo: boolean;
  promo_hasta?: string | null;
}

/**
 * «X de Y productos están en promoción; revisá las condiciones…». No muestra nada si el total
 * no incluye promos.
 */
export function AvisoPromos({ items }: { items: readonly ItemConPromo[] }) {
  const conteo = contarPromos(items);
  if (conteo.enPromo === 0) return null;

  const hoy = fechaIsoLocal();
  const porVencer = items.filter(
    (i) => i.es_promo && describirVencimiento(i.promo_hasta, hoy)?.urgente,
  ).length;

  return (
    <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-fg">
      <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
      <span>
        {textoConteoPromos(conteo)}; revisá las condiciones y que sigan vigentes cuando compres.
        {porVencer > 0 && (
          <strong className="block">
            {porVencer === 1 ? 'Una promo vence' : `${porVencer} promos vencen`} en {DIAS_VENCE_PRONTO} días o menos.
          </strong>
        )}
      </span>
    </p>
  );
}
