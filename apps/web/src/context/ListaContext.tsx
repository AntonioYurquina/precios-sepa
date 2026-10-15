import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  agregarItem,
  agregarItems,
  cambiarCantidad,
  claveItem,
  completarDescripciones,
  deserializarLista,
  quitarItem,
  serializarLista,
  type CompararResponse,
  type EntradaItem,
  type ItemLista,
  type Lista,
} from '../api';
import { borrarStorage, escribirStorage, leerStorage } from '../lib/storage';

const CLAVE_LISTA = 'preciosya:lista:v1';
const CLAVE_LOCALIDAD = 'preciosya:localidad:v1';

/** Última comparación hecha en esta sesión (no se persiste: los precios cambian a diario). */
export interface ComparacionGuardada {
  respuesta: CompararResponse;
  /** Firma del request con el que se calculó (para detectar que la lista cambió). */
  firma: string;
}

interface ListaContextValue {
  items: Lista;
  localidad: string | null;
  comparacion: ComparacionGuardada | null;
  /** Suma el producto (si ya estaba, suma la cantidad). */
  agregar: (entrada: EntradaItem) => void;
  quitar: (clave: string) => void;
  setCantidad: (clave: string, cantidad: number) => void;
  /** Suma o reemplaza el contenido con los ítems importados. */
  importar: (nuevos: readonly ItemLista[], modo: 'agregar' | 'reemplazar') => void;
  reemplazarLista: (lista: Lista) => void;
  /** Completa descripciones vacías con las de una comparación. */
  aplicarResueltos: (respuesta: CompararResponse) => void;
  vaciar: () => void;
  setLocalidad: (localidad: string | null) => void;
  guardarComparacion: (comparacion: ComparacionGuardada | null) => void;
  /** Cantidad que hay en la lista de un EAN (0 si no está). */
  cantidadDeEan: (ean: string) => number;
}

const ListaContext = createContext<ListaContextValue | null>(null);

export function ListaProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Lista>(() => deserializarLista(leerStorage(CLAVE_LISTA)));
  const [localidad, setLocalidadState] = useState<string | null>(() => leerStorage(CLAVE_LOCALIDAD) || null);
  const [comparacion, setComparacion] = useState<ComparacionGuardada | null>(null);

  // Persistimos cada cambio. Si lo último que escribimos es lo que ya hay, no hacemos nada.
  const ultimoEscrito = useRef<string | null>(null);
  useEffect(() => {
    const serializada = serializarLista(items);
    if (serializada === ultimoEscrito.current) return;
    ultimoEscrito.current = serializada;
    escribirStorage(CLAVE_LISTA, serializada);
  }, [items]);

  useEffect(() => {
    if (localidad) escribirStorage(CLAVE_LOCALIDAD, localidad);
    else borrarStorage(CLAVE_LOCALIDAD);
  }, [localidad]);

  // Si la lista se edita en otra pestaña, la reflejamos acá.
  useEffect(() => {
    const alCambiar = (evento: StorageEvent) => {
      if (evento.key === CLAVE_LISTA) {
        ultimoEscrito.current = evento.newValue;
        setItems(deserializarLista(evento.newValue));
      } else if (evento.key === CLAVE_LOCALIDAD) {
        setLocalidadState(evento.newValue || null);
      }
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  const agregar = useCallback((entrada: EntradaItem) => setItems((l) => agregarItem(l, entrada)), []);
  const quitar = useCallback((clave: string) => setItems((l) => quitarItem(l, clave)), []);
  const setCantidad = useCallback(
    (clave: string, cantidad: number) => setItems((l) => cambiarCantidad(l, clave, cantidad)),
    [],
  );
  const importar = useCallback(
    (nuevos: readonly ItemLista[], modo: 'agregar' | 'reemplazar') =>
      setItems((l) => agregarItems(modo === 'reemplazar' ? [] : l, nuevos)),
    [],
  );
  const reemplazarLista = useCallback((lista: Lista) => setItems(lista), []);
  const aplicarResueltos = useCallback(
    (respuesta: CompararResponse) => setItems((l) => completarDescripciones(l, respuesta.resueltos)),
    [],
  );
  const vaciar = useCallback(() => {
    setItems([]);
    setComparacion(null);
  }, []);
  const setLocalidad = useCallback((valor: string | null) => setLocalidadState(valor?.trim() || null), []);

  const cantidadDeEan = useCallback(
    (ean: string) => items.find((i) => claveItem(i) === `ean:${ean}`)?.cantidad ?? 0,
    [items],
  );

  const valor = useMemo<ListaContextValue>(
    () => ({
      items,
      localidad,
      comparacion,
      agregar,
      quitar,
      setCantidad,
      importar,
      reemplazarLista,
      aplicarResueltos,
      vaciar,
      setLocalidad,
      guardarComparacion: setComparacion,
      cantidadDeEan,
    }),
    [
      items,
      localidad,
      comparacion,
      agregar,
      quitar,
      setCantidad,
      importar,
      reemplazarLista,
      aplicarResueltos,
      vaciar,
      setLocalidad,
      cantidadDeEan,
    ],
  );

  return <ListaContext.Provider value={valor}>{children}</ListaContext.Provider>;
}

export function useLista(): ListaContextValue {
  const ctx = useContext(ListaContext);
  if (!ctx) throw new Error('useLista tiene que usarse dentro de <ListaProvider>.');
  return ctx;
}
