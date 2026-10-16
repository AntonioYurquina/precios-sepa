import { lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ListaProvider } from './context/ListaContext';
import { ES_DEMO } from './demo';
import { Buscar } from './pages/Buscar';
import { NoEncontrada } from './pages/NoEncontrada';

// Cada pantalla (salvo la portada) se carga bajo demanda: la administración, por ejemplo, no pesa al abrir la app.
const cargarProducto = () => import('./pages/Producto').then((m) => ({ default: m.Producto }));
const cargarMiLista = () => import('./pages/MiLista').then((m) => ({ default: m.MiLista }));
const Producto = lazy(cargarProducto);
const MiLista = lazy(cargarMiLista);
const Admin = lazy(() => (ES_DEMO ? import('./pages/NoDisponibleEnDemo') : import('./pages/Admin')));

/** Con el navegador ocioso, baja las pantallas que casi seguro se van a usar para que abran al instante. */
function usePrecargarPantallas() {
  useEffect(() => {
    const precargar = () => {
      void cargarProducto();
      void cargarMiLista();
    };
    const id = window.setTimeout(precargar, 1500);
    return () => window.clearTimeout(id);
  }, []);
}

export default function App() {
  usePrecargarPantallas();

  return (
    <ErrorBoundary>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <ListaProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Buscar />} />
              <Route path="producto/:ean" element={<Producto />} />
              <Route path="lista" element={<MiLista />} />
              <Route path="admin" element={<Admin />} />
              <Route path="*" element={<NoEncontrada />} />
            </Route>
          </Routes>
        </ListaProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
