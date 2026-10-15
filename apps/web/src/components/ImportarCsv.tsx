import { useId, useRef, useState, type ChangeEvent } from 'react';
import {
  decodificarCsv,
  NOMBRE_PLANTILLA_CSV,
  parseListaCsv,
  PLANTILLA_CSV,
  pluralizar,
  type ResultadoCsv,
} from '../api';
import { useLista } from '../context/ListaContext';
import { descargarTexto } from '../lib/descarga';
import { IconoAlerta, IconoBajar, IconoCheck, IconoSubir } from './icons';
import { Boton, Tarjeta } from './ui';

const TAMANO_MAXIMO = 1024 * 1024; // 1 MB: una lista de compras no pesa más que eso.
const ERRORES_VISIBLES = 5;

interface Informe {
  tono: 'ok' | 'error';
  titulo: string;
  errores: string[];
  avisos: string[];
}

function armarInforme(r: ResultadoCsv, importados: number): Informe {
  const errores = r.errores.map((e) => (e.linea ? `Línea ${e.linea}: ${e.mensaje}` : e.mensaje));
  const detalleDup = r.duplicadosFusionados > 0 ? ` (juntamos ${r.duplicadosFusionados} repetidos)` : '';
  return {
    tono: importados > 0 ? 'ok' : 'error',
    titulo:
      importados > 0
        ? `Importamos ${pluralizar(importados, 'producto', 'productos')}${detalleDup}.`
        : 'No pudimos importar el archivo.',
    errores,
    avisos: r.avisos,
  };
}

/** Importar lista desde CSV y bajar la plantilla de ejemplo. */
export function ImportarCsv() {
  const idInput = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const { items, importar } = useLista();
  const [pendiente, setPendiente] = useState<ResultadoCsv | null>(null);
  const [informe, setInforme] = useState<Informe | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);

  const alElegirArchivo = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (archivo) void procesarArchivo(archivo);
  };

  const procesarArchivo = async (archivo: File) => {

    setPendiente(null);
    setInforme(null);
    if (archivo.size > TAMANO_MAXIMO) {
      setInforme({ tono: 'error', titulo: 'El archivo es demasiado grande (máximo 1 MB).', errores: [], avisos: [] });
      return;
    }

    setLeyendo(true);
    try {
      const resultado = parseListaCsv(decodificarCsv(await archivo.arrayBuffer()));
      if (resultado.items.length === 0) {
        setInforme(armarInforme(resultado, 0));
      } else if (items.length === 0) {
        importar(resultado.items, 'agregar');
        setInforme(armarInforme(resultado, resultado.items.length));
      } else {
        setPendiente(resultado);
      }
    } catch {
      setInforme({ tono: 'error', titulo: 'No pudimos leer el archivo.', errores: [], avisos: [] });
    } finally {
      setLeyendo(false);
    }
  };

  const confirmar = (modo: 'agregar' | 'reemplazar') => {
    if (!pendiente) return;
    importar(pendiente.items, modo);
    setInforme(armarInforme(pendiente, pendiente.items.length));
    setPendiente(null);
  };

  return (
    <Tarjeta
      className={`p-4 ${arrastrando ? 'border-brand bg-brand-soft ring-2 ring-brand' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastrando(true);
      }}
      onDragLeave={() => setArrastrando(false)}
      onDrop={(e) => {
        e.preventDefault();
        setArrastrando(false);
        const archivo = e.dataTransfer.files?.[0];
        if (archivo) void procesarArchivo(archivo);
      }}
    >
      <h2 className="text-lg font-bold">Importar tu lista mensual</h2>
      <p className="hidden text-sm font-semibold text-brand-soft-fg lg:block">
        {arrastrando ? 'Soltá el archivo acá' : 'También podés arrastrar el archivo CSV hasta esta tarjeta.'}
      </p>
      <p className="mt-1 text-sm text-muted">
        Subí un archivo CSV con las columnas <code className="rounded bg-surface-2 px-1 font-mono text-xs">ean</code>,{' '}
        <code className="rounded bg-surface-2 px-1 font-mono text-xs">descripcion</code> y{' '}
        <code className="rounded bg-surface-2 px-1 font-mono text-xs">cantidad</code>. Si no sabés el código de
        barras, alcanza con la descripción. Sirve con coma o punto y coma, y lo podés armar en Excel o Google Sheets.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={entrada}
          id={idInput}
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={alElegirArchivo}
          className="sr-only"
          tabIndex={-1}
          aria-label="Elegir archivo CSV"
        />
        <Boton variante="primario" onClick={() => entrada.current?.click()} disabled={leyendo}>
          <IconoSubir width={18} height={18} />
          {leyendo ? 'Leyendo…' : 'Importar CSV'}
        </Boton>
        <Boton variante="secundario" onClick={() => descargarTexto(NOMBRE_PLANTILLA_CSV, PLANTILLA_CSV)}>
          <IconoBajar width={18} height={18} />
          Descargar plantilla
        </Boton>
      </div>

      {pendiente && (
        <div role="group" aria-label="Qué hacer con la lista importada" className="mt-4 rounded-xl border border-warn-line bg-warn-soft p-3 text-warn-fg">
          <p className="font-semibold">
            El archivo trae {pluralizar(pendiente.items.length, 'producto', 'productos')} y tu lista ya tiene{' '}
            {pluralizar(items.length, 'producto', 'productos')}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton variante="primario" tamano="sm" onClick={() => confirmar('agregar')}>
              Sumar a mi lista
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => confirmar('reemplazar')}>
              Reemplazar mi lista
            </Boton>
            <Boton variante="fantasma" tamano="sm" onClick={() => setPendiente(null)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}

      {informe && (
        <div
          role="status"
          className={
            informe.tono === 'ok'
              ? 'mt-4 rounded-xl bg-brand-soft p-3 text-brand-soft-fg'
              : 'mt-4 rounded-xl bg-danger-soft p-3 text-danger-fg'
          }
        >
          <p className="flex items-start gap-2 font-semibold">
            {informe.tono === 'ok' ? (
              <IconoCheck className="mt-0.5 shrink-0" width={18} height={18} />
            ) : (
              <IconoAlerta className="mt-0.5 shrink-0" width={18} height={18} />
            )}
            {informe.titulo}
          </p>
          {informe.errores.length > 0 && (
            <div className="mt-2 text-sm">
              <p className="font-semibold">
                {informe.tono === 'ok' ? 'Estas filas no se importaron:' : 'Qué pasó:'}
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {informe.errores.slice(0, ERRORES_VISIBLES).map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
              {informe.errores.length > ERRORES_VISIBLES && (
                <p className="mt-1">…y {informe.errores.length - ERRORES_VISIBLES} más.</p>
              )}
            </div>
          )}
          {informe.avisos.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
              {informe.avisos.slice(0, ERRORES_VISIBLES).map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Tarjeta>
  );
}
