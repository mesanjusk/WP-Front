import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const navLinkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
  }`;

export default function Layout() {
  const navigate = useNavigate();
  const { userName, clearAuth } = useAuth();
  const token = localStorage.getItem('token');

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    clearAuth();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-xl font-bold">MIS Core</h1>
            <p className="text-sm text-slate-500">Authentication + WhatsApp + Flow Builder</p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            <NavLink to="/home" className={navLinkClass}>Home</NavLink>
            <NavLink to="/whatsapp-cloud" className={navLinkClass}>WhatsApp</NavLink>
            <NavLink to="/flow-builder" className={navLinkClass}>Flow Builder</NavLink>
          </nav>

          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-600">{userName || 'Signed in'}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
