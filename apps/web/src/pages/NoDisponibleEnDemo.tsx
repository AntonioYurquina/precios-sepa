import { Link } from 'react-router-dom';
import { clasesBoton } from '../components/ui';
import { useTitulo } from '../hooks/useTitulo';

/** La administración necesita servidor y token: en la versión de prueba no existe. */
export default function NoDisponibleEnDemo() {
  useTitulo('No disponible en la versión de prueba');
  return (
    <div className="py-10 text-center">
      <h1 className="text-2xl font-bold">Esta sección no está en la versión de prueba</h1>
      <p className="mt-2 text-muted">
        La administración actualiza los precios desde SEPA y necesita un servidor; esta es una captura congelada.
      </p>
      <Link to="/" className={clasesBoton('primario', 'md', 'mt-5')}>
        Volver a buscar
      </Link>
    </div>
  );
}
