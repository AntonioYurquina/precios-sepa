import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { clasesBoton } from './components/ui';
import { ListaProvider } from './context/ListaContext';
import { useTitulo } from './hooks/useTitulo';
import { Buscar } from './pages/Buscar';
import { MiLista } from './pages/MiLista';
import { Producto } from './pages/Producto';

const Admin = lazy(() => import('./pages/Admin'));

function NoEncontrada() {
  useTitulo('Página no encontrada');
  return (
    <div className="py-10 text-center">
      <h1 className="text-2xl font-bold">No encontramos esa página</h1>
      <p className="mt-2 text-muted">Puede que el enlace esté roto o que ya no exista.</p>
      <Link to="/" className={clasesBoton('primario', 'md', 'mt-5')}>
        Volver a buscar
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ListaProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Buscar />} />
            <Route path="producto/:ean" element={<Producto />} />
            <Route path="lista" element={<MiLista />} />
            <Route path="admin" element={<Suspense fallback={null}><Admin /></Suspense>} />
            <Route path="*" element={<NoEncontrada />} />
          </Route>
        </Routes>
      </ListaProvider>
    </BrowserRouter>
  );
}
