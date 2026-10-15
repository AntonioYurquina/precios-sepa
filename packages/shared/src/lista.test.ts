import { describe, expect, it } from 'vitest';
import {
  agregarItem,
  agregarItems,
  cambiarCantidad,
  claveItem,
  completarDescripciones,
  construirRequestComparar,
  crearItem,
  deserializarLista,
  descripcionVisible,
  firmaRequest,
  fusionarItems,
  indiceDeItem,
  insertarItem,
  quitarItem,
  resolverAmbiguo,
  serializarLista,
  type ItemLista,
} from './lista';

const leche: ItemLista = { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 2 };
const yerba: ItemLista = { ean: null, descripcion: 'Yerba mate 1 kg', cantidad: 1 };

describe('crearItem / claveItem', () => {
  it('sanea el ítem y exige EAN o descripción', () => {
    expect(crearItem({ ean: ' 111 ', descripcion: '  Leche   entera ', cantidad: 2 })).toEqual({
      ean: '111',
      descripcion: 'Leche entera',
      cantidad: 2,
    });
    expect(crearItem({ ean: '', descripcion: '  ' })).toBeNull();
    expect(crearItem({ ean: '111', cantidad: 0 })).toBeNull();
    expect(crearItem({ ean: '111' })?.cantidad).toBe(1);
  });

  it('identifica por EAN o por descripción normalizada', () => {
    expect(claveItem(leche)).toBe('ean:111');
    expect(claveItem({ ean: null, descripcion: 'Yerba  MATE' })).toBe(claveItem({ ean: null, descripcion: 'yerbá mate' }));
  });
});

describe('fusionarItems / agregarItem', () => {
  it('suma cantidades de duplicados y conserva el orden', () => {
    const r = fusionarItems([leche, yerba, { ...leche, cantidad: 3 }, { ...yerba, descripcion: 'YERBA MATE 1 KG' }]);
    expect(r).toEqual([
      { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 5 },
      { ean: null, descripcion: 'Yerba mate 1 kg', cantidad: 2 },
    ]);
  });

  it('completa la descripción vacía con la del duplicado', () => {
    const r = fusionarItems([{ ean: '9', descripcion: '', cantidad: 1 }, { ean: '9', descripcion: 'Algo', cantidad: 1 }]);
    expect(r).toEqual([{ ean: '9', descripcion: 'Algo', cantidad: 2 }]);
  });

  it('agregarItem no muta y suma si ya estaba', () => {
    const base = [leche];
    const nueva = agregarItem(base, { ean: '111', descripcion: 'Leche entera 1 L', cantidad: 1 });
    expect(base[0]?.cantidad).toBe(2);
    expect(nueva).toEqual([{ ...leche, cantidad: 3 }]);
    expect(agregarItem(base, { ean: '', descripcion: '' })).toEqual(base);
  });

  it('agregarItems fusiona un lote', () => {
    expect(agregarItems([leche], [leche, yerba])).toHaveLength(2);
  });
});

describe('quitarItem / cambiarCantidad', () => {
  it('quita por clave', () => {
    expect(quitarItem([leche, yerba], claveItem(leche))).toEqual([yerba]);
    expect(quitarItem([leche, yerba], claveItem(yerba))).toEqual([leche]);
  });

  it('cambia la cantidad y rechaza valores inválidos', () => {
    expect(cambiarCantidad([leche], claveItem(leche), 4)[0]?.cantidad).toBe(4);
    expect(cambiarCantidad([leche], claveItem(leche), 2.5)[0]?.cantidad).toBe(2.5);
    expect(cambiarCantidad([leche], claveItem(leche), 0)[0]?.cantidad).toBe(2);
    expect(cambiarCantidad([leche], claveItem(leche), Number.NaN)[0]?.cantidad).toBe(2);
  });
});

describe('resolverAmbiguo', () => {
  const ambiguo = { q: 'yerba mate 1 kg', cantidad: 1 };
  const elegido = { ean: '444', descripcion: 'Yerba Mate Playadito 1 kg' };

  it('reemplaza el ítem de texto libre por el EAN elegido y conserva la cantidad', () => {
    const lista: ItemLista[] = [leche, { ...yerba, cantidad: 3 }];
    expect(resolverAmbiguo(lista, ambiguo, elegido)).toEqual([
      leche,
      { ean: '444', descripcion: 'Yerba Mate Playadito 1 kg', cantidad: 3 },
    ]);
  });

  it('encuentra el ítem aunque cambien mayúsculas, tildes o espacios', () => {
    const lista: ItemLista[] = [{ ean: null, descripcion: 'YERBÁ  mate 1 KG', cantidad: 2 }];
    expect(resolverAmbiguo(lista, ambiguo, elegido)).toEqual([
      { ean: '444', descripcion: elegido.descripcion, cantidad: 2 },
    ]);
  });

  it('fusiona cantidades si el candidato ya estaba en la lista', () => {
    const lista: ItemLista[] = [yerba, { ean: '444', descripcion: 'Yerba Mate Playadito 1 kg', cantidad: 2 }];
    expect(resolverAmbiguo(lista, ambiguo, elegido)).toEqual([
      { ean: '444', descripcion: 'Yerba Mate Playadito 1 kg', cantidad: 3 },
    ]);
  });

  it('agrega el candidato si no encuentra el ítem original', () => {
    expect(resolverAmbiguo([leche], { q: 'otra cosa', cantidad: 2 }, elegido)).toEqual([
      leche,
      { ean: '444', descripcion: elegido.descripcion, cantidad: 2 },
    ]);
  });

  it('no toca ítems con EAN que casualmente tengan la misma descripción', () => {
    const lista: ItemLista[] = [{ ean: '999', descripcion: 'Yerba mate 1 kg', cantidad: 1 }];
    const r = resolverAmbiguo(lista, ambiguo, elegido);
    expect(r).toHaveLength(2);
    expect(r[0]?.ean).toBe('999');
  });
});

describe('completarDescripciones', () => {
  it('llena las descripciones vacías con las de los resueltos', () => {
    const lista: ItemLista[] = [{ ean: '111', descripcion: '', cantidad: 1 }, yerba];
    const r = completarDescripciones(lista, [{ ean: '111', descripcion: 'Leche', cantidad: 1 }]);
    expect(r[0]?.descripcion).toBe('Leche');
  });
  it('devuelve la misma referencia si no hay cambios', () => {
    const lista: ItemLista[] = [leche];
    expect(completarDescripciones(lista, [{ ean: '111', descripcion: 'Otra', cantidad: 1 }])).toBe(lista);
  });
});

describe('descripcionVisible', () => {
  it('cae al EAN si no hay descripción', () => {
    expect(descripcionVisible({ ean: '111', descripcion: '' })).toBe('Producto 111');
    expect(descripcionVisible(leche)).toBe('Leche entera 1 L');
  });
});

describe('construirRequestComparar', () => {
  it('manda ean si existe y q si no, con la localidad', () => {
    expect(construirRequestComparar([leche, yerba], 'Salta')).toEqual({
      items: [
        { ean: '111', cantidad: 2 },
        { q: 'Yerba mate 1 kg', cantidad: 1 },
      ],
      localidad: 'Salta',
      incluir_promos: true,
    });
  });

  it('manda incluir_promos siempre explícito (true por defecto, false si se pide)', () => {
    expect(construirRequestComparar([leche]).incluir_promos).toBe(true);
    expect(construirRequestComparar([leche], null, true).incluir_promos).toBe(true);
    expect(construirRequestComparar([leche], null, false).incluir_promos).toBe(false);
  });

  it('usa localidad null cuando está vacía o ausente', () => {
    expect(construirRequestComparar([leche], '  ').localidad).toBeNull();
    expect(construirRequestComparar([leche]).localidad).toBeNull();
    expect(construirRequestComparar([leche], null).localidad).toBeNull();
  });

  it('la firma cambia si cambia la lista, la cantidad o la localidad', () => {
    const a = firmaRequest(construirRequestComparar([leche], null));
    expect(firmaRequest(construirRequestComparar([leche], null))).toBe(a);
    expect(firmaRequest(construirRequestComparar([{ ...leche, cantidad: 3 }], null))).not.toBe(a);
    expect(firmaRequest(construirRequestComparar([leche], 'Salta'))).not.toBe(a);
    expect(firmaRequest(construirRequestComparar([leche, yerba], null))).not.toBe(a);
    expect(firmaRequest(construirRequestComparar([leche], null, false))).not.toBe(a);
    expect(firmaRequest(construirRequestComparar([leche], null, true))).toBe(a);
  });
});

describe('serialización', () => {
  it('ida y vuelta', () => {
    const lista = [leche, yerba];
    expect(deserializarLista(serializarLista(lista))).toEqual(lista);
  });

  it('es tolerante con basura y datos incompletos', () => {
    expect(deserializarLista(null)).toEqual([]);
    expect(deserializarLista('')).toEqual([]);
    expect(deserializarLista('{no es json')).toEqual([]);
    expect(deserializarLista('{"v":1,"items":"nada"}')).toEqual([]);
    expect(
      deserializarLista(
        JSON.stringify({ v: 1, items: [null, 5, { ean: 1 }, { descripcion: 'Pan', cantidad: -1 }, { descripcion: 'Pan', cantidad: 2 }, { ean: '7', descripcion: 'Sal' }] }),
      ),
    ).toEqual([
      { ean: null, descripcion: 'Pan', cantidad: 2 },
      { ean: '7', descripcion: 'Sal', cantidad: 1 },
    ]);
  });

  it('acepta un array plano (formato viejo)', () => {
    expect(deserializarLista(JSON.stringify([leche]))).toEqual([leche]);
  });
});

describe('deshacer: indiceDeItem / insertarItem', () => {
  const pan: ItemLista = { ean: '5', descripcion: 'Pan', cantidad: 1 };

  it('devuelve el ítem a su posición original', () => {
    const lista = [leche, pan, yerba];
    const clave = claveItem(pan);
    const indice = indiceDeItem(lista, clave);
    expect(indice).toBe(1);
    const sinPan = quitarItem(lista, clave);
    expect(sinPan).toEqual([leche, yerba]);
    expect(insertarItem(sinPan, pan, indice)).toEqual(lista);
  });

  it('acota la posición a los límites de la lista', () => {
    expect(insertarItem([leche], pan, 99)).toEqual([leche, pan]);
    expect(insertarItem([leche], pan, -4)).toEqual([pan, leche]);
  });

  it('si ya hay un ítem igual, suma en vez de duplicar', () => {
    expect(insertarItem([{ ...pan, cantidad: 2 }], pan, 0)).toEqual([{ ...pan, cantidad: 3 }]);
  });

  it('indiceDeItem devuelve -1 si no está', () => {
    expect(indiceDeItem([leche], 'ean:999')).toBe(-1);
  });
});
