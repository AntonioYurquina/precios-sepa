import { LISTA_EJEMPLO_CSV, parseListaCsv } from '../../api';
import { ES_DEMO, LISTA_EJEMPLO_DEMO_CSV } from '../../demo';
import { useLista } from '../../context/ListaContext';
import { Boton, Tarjeta } from '../ui';

const PASOS = [
  { titulo: 'Armá tu lista', texto: 'Importá tu CSV mensual, buscá productos o escribí los nombres.' },
  { titulo: 'Elegí opciones', texto: 'Tu localidad y si querés que cuenten las promociones.' },
  { titulo: 'Mirá dónde comprar', texto: 'Te decimos qué súper te conviene y a qué tienda online ir.' },
];

/** Pantalla vacía de «Mi lista»: explica el flujo y ofrece una lista de ejemplo. */
export function Onboarding() {
  const { importar } = useLista();
  const probarEjemplo = () => importar(parseListaCsv(ES_DEMO ? LISTA_EJEMPLO_DEMO_CSV : LISTA_EJEMPLO_CSV).items, 'reemplazar');

  return (
    <Tarjeta className="space-y-4 p-4">
      <div>
        <h2 className="text-lg font-bold">¿Cómo funciona?</h2>
        <p className="text-sm text-muted">Con tu compra del mes, comparamos precios SEPA de los súper de Salta.</p>
      </div>
      <ol className="space-y-3">
        {PASOS.map((p, i) => (
          <li key={p.titulo} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-fg"
            >
              {i + 1}
            </span>
            <p className="text-sm">
              <span className="block font-semibold">{p.titulo}</span>
              <span className="text-muted">{p.texto}</span>
            </p>
          </li>
        ))}
      </ol>
      <Boton variante="primario" tamano="lg" className="w-full" onClick={probarEjemplo}>
        Probar con una lista de ejemplo
      </Boton>
    </Tarjeta>
  );
}
