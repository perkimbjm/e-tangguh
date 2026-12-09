import { createBrowserRouter } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { HomePage } from '../features/home/HomePage';
import { AppLayout } from './AppLayout';
import { RequireRole } from './RequireRole';

export const router = createBrowserRouter([
  { path: '/masuk', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <RequireRole>
        <AppLayout />
      </RequireRole>
    ),
    children: [{ index: true, element: <HomePage /> }],
  },
  { path: '*', element: <p className="p-6">Halaman tidak ditemukan.</p> },
]);
