import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Shuffle,
  Gift,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { api, type AdminInfo, type EventConfig } from '../services/api';
import { useToast } from '../components/Toast';

export function AdminLayout() {
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [event, setEvent] = useState<EventConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/admin/me'), api.get('/admin/dashboard')])
      .then(([meRes, dashRes]) => {
        if (!active) return;
        setAdmin(meRes.data.admin);
        setEvent(dashRes.data.event);
      })
      .catch(() => {
        if (active) navigate('/admin/login');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleLogout = async () => {
    await api.post('/admin/logout');
    showToast('Logged out', 'info');
    navigate('/admin/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fdfaf5]">
        <div className="text-red-700 font-semibold animate-pulse">Loading Admin Panel...</div>
      </div>
    );
  }

  const navItems = [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/participants', label: 'Participants & WhatsApp', icon: Users },
    { to: '/admin/assignments', label: 'Assignments', icon: Shuffle },
    { to: '/admin/gifts', label: 'Gift Tracking', icon: Gift },
    { to: '/admin/settings', label: 'Reset & Settings', icon: Settings },
  ];

  const publicUrl = `/secret-santa/${event?.slug || 'christmas2026'}`;

  return (
    <div className="min-h-screen bg-[#fdfaf5] flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden bg-[#14532d] text-white px-4 py-3 flex items-center justify-between shadow">
        <div className="flex items-center gap-2 font-bold">
          <Gift className="w-5 h-5 text-amber-300" />
          <span>Secret Santa Admin</span>
        </div>
        <button onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle menu">
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } md:block w-full md:w-64 bg-[#14532d] text-emerald-50 flex flex-col justify-between shrink-0`}
      >
        <div>
          <div className="hidden md:flex items-center gap-2.5 px-6 py-5 border-b border-emerald-800/80">
            <div className="w-9 h-9 rounded-xl bg-red-700 text-amber-300 flex items-center justify-center shadow">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white leading-tight">Secret Santa</div>
              <div className="text-xs text-amber-300">2026 Admin</div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-red-700 text-white shadow'
                      : 'text-emerald-100 hover:bg-emerald-800/60'
                  }`
                }
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-emerald-800/80 space-y-2">
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-800/60 hover:bg-emerald-800 text-xs font-medium text-amber-200 transition"
          >
            <span>Open Public Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <div className="px-3 py-1 text-xs text-emerald-300 truncate">
            Signed in as <strong className="text-white">{admin?.username}</strong>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-red-200 hover:bg-red-900/40 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
