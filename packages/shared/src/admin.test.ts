import { describe, expect, it } from 'vitest';
import {
  clasificarErrorAdmin,
  describirProgramacion,
  detectarFinDeCorrida,
  etiquetaEstadoCorrida,
  etiquetaFase,
  etiquetaOrigen,
  intervaloPolling,
  mensajeErrorAdmin,
  porcentajeVisible,
  resumenCorrida,
  textoProgreso,
  type Corrida,
  type EstadoAdmin,
  type ProgresoActualizacion,
} from './admin';
import { ApiError } from './errors';

const corrida = (extra: Partial<Corrida> = {}): Corrida => ({
  id: 1,
  fecha_datos: '2026-10-15',
  estado: 'ok',
  origen: 'manual',
  filas_precios: 1234567,
  detalle: null,
  creado_en: '2026-10-15T13:30:00-03:00',
  finalizado_en: '2026-10-15T13:31:12-03:00',
  duracion_s: 72,
  ...extra,
});

const estado = (extra: Partial<EstadoAdmin> = {}): EstadoAdmin => ({
  en_curso: false,
  progreso: null,
  ultima: corrida(),
  ultima_exitosa: corrida(),
  historial: [corrida()],
  programacion: {
    automatica_activa: true,
    hora: '13:30',
    zona_horaria: 'America/Argentina/Salta',
    proxima: '2026-10-16T13:30:00-03:00',
    reintento_min: 30,
  },
  politica: { conservar_dias: 30 },
  totales: { sucursales: 43, productos: 12000, precios: 900000, fecha_datos: '2026-10-15' },
  ...extra,
});

describe('polling', () => {
  it('cada 2 s mientras corre y cada 30 s en reposo', () => {
    expect(intervaloPolling(true)).toBe(2000);
    expect(intervaloPolling(false)).toBe(30000);
  });
});

describe('etiquetas', () => {
  it('fases', () => {
    expect(etiquetaFase('consultando')).toBe('Consultando SEPA');
    expect(etiquetaFase('descargando')).toBe('Descargando los datos');
    expect(etiquetaFase('cargando')).toBe('Cargando los precios');
    expect(etiquetaFase('limpiando')).toBe('Limpiando datos viejos');
    expect(etiquetaFase('listo')).toBe('Listo');
  });
  it('estados de corrida', () => {
    expect(etiquetaEstadoCorrida('ok')).toEqual({ texto: 'Correcta', tono: 'ok' });
    expect(etiquetaEstadoCorrida('error').tono).toBe('error');
    expect(etiquetaEstadoCorrida('en_curso').tono).toBe('curso');
    expect(etiquetaEstadoCorrida('interrumpida').tono).toBe('aviso');
  });
  it('origen', () => {
    expect(etiquetaOrigen('manual')).toBe('Manual');
    expect(etiquetaOrigen('automatica')).toBe('Automática');
    expect(etiquetaOrigen(null)).toBe('—');
  });
});

describe('progreso', () => {
  const prog = (porcentaje: number | null): ProgresoActualizacion => ({
    fase: 'descargando',
    porcentaje,
    mensaje: '',
    iniciada_en: '2026-10-15T13:30:00-03:00',
    origen: 'manual',
  });

  it('porcentaje entero, acotado, o null si es indeterminado', () => {
    expect(porcentajeVisible(prog(44.6))).toBe(45);
    expect(porcentajeVisible(prog(120))).toBe(100);
    expect(porcentajeVisible(prog(-5))).toBe(0);
    expect(porcentajeVisible(prog(null))).toBeNull();
    expect(porcentajeVisible(null)).toBeNull();
    expect(porcentajeVisible(prog(Number.NaN))).toBeNull();
  });
  it('texto de progreso', () => {
    expect(textoProgreso(prog(45))).toBe('Descargando los datos · 45 %');
    expect(textoProgreso(prog(null))).toBe('Descargando los datos');
  });
});

describe('describirProgramacion', () => {
  const ahora = new Date('2026-10-15T15:00:00-03:00');
  it('arma la frase con hora, zona y próxima', () => {
    expect(describirProgramacion(estado().programacion, ahora)).toBe(
      'Se actualiza solo todos los días desde las 13:30 (America/Argentina/Salta); próxima: mañana a las 13:30. Si falla, reintenta cada 30 min.',
    );
  });
  it('sin próxima ni reintento', () => {
    const p = { ...estado().programacion, proxima: null, reintento_min: 0 };
    expect(describirProgramacion(p, ahora)).toBe(
      'Se actualiza solo todos los días desde las 13:30 (America/Argentina/Salta).',
    );
  });
  it('desactivada', () => {
    expect(describirProgramacion({ ...estado().programacion, automatica_activa: false }, ahora)).toBe(
      'La actualización automática está desactivada.',
    );
  });
});

describe('resumenCorrida', () => {
  it('éxito con filas y duración', () => {
    expect(resumenCorrida(corrida())).toBe('Precios actualizados: 1.234.567 precios en 1 min 12 s.');
  });
  it('éxito sin datos extra', () => {
    expect(resumenCorrida(corrida({ filas_precios: null, duracion_s: null }))).toBe('Precios actualizados: precios.');
  });
  it('error e interrumpida con detalle', () => {
    expect(resumenCorrida(corrida({ estado: 'error', detalle: 'timeout de CKAN' }))).toBe(
      'La actualización falló: timeout de CKAN',
    );
    expect(resumenCorrida(corrida({ estado: 'error' }))).toBe('La actualización falló.');
    expect(resumenCorrida(corrida({ estado: 'interrumpida', detalle: 'reinicio del servidor' }))).toBe(
      'La actualización se interrumpió: reinicio del servidor',
    );
  });
});

describe('detectarFinDeCorrida', () => {
  const corriendo = estado({ en_curso: true });
  it('detecta el paso de «en curso» a «en reposo» con éxito', () => {
    const fin = detectarFinDeCorrida(corriendo, estado())!;
    expect(fin.resultado).toBe('ok');
    expect(fin.mensaje).toMatch(/^Precios actualizados/);
  });
  it('y con error', () => {
    const fin = detectarFinDeCorrida(corriendo, estado({ ultima: corrida({ estado: 'error', detalle: 'boom' }) }))!;
    expect(fin.resultado).toBe('error');
    expect(fin.mensaje).toBe('La actualización falló: boom');
  });
  it('no avisa si no había estado previo, si seguía en curso o si no estaba en curso', () => {
    expect(detectarFinDeCorrida(null, estado())).toBeNull();
    expect(detectarFinDeCorrida(corriendo, corriendo)).toBeNull();
    expect(detectarFinDeCorrida(estado(), estado())).toBeNull();
  });
  it('sin corrida registrada igual avisa que terminó', () => {
    expect(detectarFinDeCorrida(corriendo, estado({ ultima: null }))!.mensaje).toBe('La actualización terminó.');
  });
});

describe('errores de administración', () => {
  it('clasifica por estado HTTP', () => {
    expect(clasificarErrorAdmin(new ApiError('x', 401))).toBe('token');
    expect(clasificarErrorAdmin(new ApiError('x', 403))).toBe('token');
    expect(clasificarErrorAdmin(new ApiError('x', 409))).toBe('en_curso');
    expect(clasificarErrorAdmin(new ApiError('x', 503))).toBe('deshabilitada');
    expect(clasificarErrorAdmin(new ApiError('x', 0))).toBe('red');
    expect(clasificarErrorAdmin(new ApiError('x', 500))).toBe('otro');
    expect(clasificarErrorAdmin(new Error('x'))).toBe('otro');
  });
  it('mensajes claros', () => {
    expect(mensajeErrorAdmin(new ApiError('Token inválido', 401))).toMatch(/token no es válido/);
    expect(mensajeErrorAdmin(new ApiError('Ya hay una', 409))).toMatch(/Ya hay una actualización en curso/);
    expect(mensajeErrorAdmin(new ApiError('Administración deshabilitada', 503))).toMatch(/ADMIN_TOKEN/);
    expect(mensajeErrorAdmin(new ApiError('Administración deshabilitada', 503))).toMatch(/Administración deshabilitada/);
    expect(mensajeErrorAdmin(new ApiError('conexión', 0))).toMatch(/No pudimos conectar/);
    expect(mensajeErrorAdmin(new ApiError('Se rompió', 500))).toBe('Se rompió');
  });
});
