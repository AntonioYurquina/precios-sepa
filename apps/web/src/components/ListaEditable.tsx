import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { claveItem, descripcionVisible, pluralizar, type ItemLista } from '../api';
import { useLista } from '../context/ListaContext';
import { CantidadStepper } from './CantidadStepper';
import { IconoCarrito, IconoMas, IconoPapelera } from './icons';
import { Boton, EstadoVacio, Tarjeta } from './ui';

/** Alta rápida «a mano»: el texto se resuelve en el servidor al comparar. */
function AgregarPorNombre() {
  const id = useId();
  const { agregar } = useLista();
  const [texto, setTexto] = useState('');

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    agregar({ ean: null, descripcion: texto, cantidad: 1 });
    setTexto('');
  };

  return (
    <form onSubmit={enviar} className="border-t border-line p-4">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        Agregar un producto por nombre
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: mermelada arcor ciruela"
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 placeholder:text-muted/80"
        />
        <Boton type="submit" variante="secundario" disabled={!texto.trim()}>
          <IconoMas width={18} height={18} />
          Agregar
        </Boton>
      </div>
      <p className="mt-1 text-xs text-muted">
        Buscamos la mejor coincidencia al comparar; si hay dudas, te dejamos elegir.
      </p>
    </form>
  );
}

/** Lista editable: cantidades, quitar, vaciar con confirmación y alta por nombre. */
export function ListaEditable() {
  const { items, quitar, setCantidad, vaciar, reemplazarLista } = useLista();
  const [confirmando, setConfirmando] = useState(false);
  const [quitado, setQuitado] = useState<{ item: ItemLista; indice: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const quitarConDeshacer = (item: ItemLista) => {
    setQuitado({ item, indice: items.findIndex((i) => claveItem(i) === claveItem(item)) });
    quitar(claveItem(item));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setQuitado(null), 8000);
  };
  const deshacer = () => {
    if (!quitado) return;
    const i = Math.min(Math.max(quitado.indice, 0), items.length);
    reemplazarLista([...items.slice(0, i), quitado.item, ...items.slice(i)]);
    setQuitado(null);
  };

  return (
    <Tarjeta className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 p-4">
        <h2 className="text-lg font-bold">
          Tu lista <span className="font-normal text-muted">({pluralizar(items.length, 'producto', 'productos')})</span>
        </h2>
        {items.length > 0 &&
          (confirmando ? (
            <div role="group" aria-label="Confirmar que querés vaciar la lista" className="flex items-center gap-2">
              <span className="hidden text-sm sm:inline">¿Vaciar todo?</span>
              <Boton
                variante="peligro"
                tamano="sm"
                onClick={() => {
                  vaciar();
                  setConfirmando(false);
                }}
              >
                Sí, vaciar
              </Boton>
              <Boton variante="secundario" tamano="sm" onClick={() => setConfirmando(false)}>
                Cancelar
              </Boton>
            </div>
          ) : (
            <Boton variante="fantasma" tamano="sm" onClick={() => setConfirmando(true)}>
              <IconoPapelera width={16} height={16} />
              Vaciar lista
            </Boton>
          ))}
      </div>

      {items.length === 0 ? (
        <div className="px-4 pb-4">
          <EstadoVacio icono={<IconoCarrito width={24} height={24} />} titulo="Tu lista está vacía">
            Buscá productos y sumalos con «Agregar a mi lista», importá tu lista mensual en CSV o escribí los nombres
            abajo.
          </EstadoVacio>
        </div>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {items.map((item) => {
            const clave = claveItem(item);
            const nombre = descripcionVisible(item);
            return (
              <li key={clave} className="p-4">
                <p className="font-semibold leading-snug break-words">{nombre}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {item.ean ? (
                    <>
                      EAN <span className="font-mono">{item.ean}</span>
                    </>
                  ) : (
                    'Sin código: lo buscamos por nombre al comparar'
                  )}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <CantidadStepper
                    valor={item.cantidad}
                    onCambio={(n) => setCantidad(clave, n)}
                    etiqueta={`Cantidad de ${nombre}`}
                  />
                  <Boton variante="fantasma" tamano="sm" onClick={() => quitarConDeshacer(item)} aria-label={`Quitar ${nombre} de la lista`}>
                    <IconoPapelera width={16} height={16} />
                    Quitar
                  </Boton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AgregarPorNombre />

      <div role="status" aria-live="polite" className={quitado ? 'border-t border-line bg-surface-2 p-3' : 'sr-only'}>
        {quitado && (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">Quitamos «{descripcionVisible(quitado.item)}».</span>
            <Boton variante="secundario" tamano="sm" onClick={deshacer}>
              Deshacer
            </Boton>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}
