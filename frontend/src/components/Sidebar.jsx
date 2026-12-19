import { useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { ChartLine, ClipboardList, FileText, LayoutDashboard, Share2, Stethoscope, User, Users, X } from 'lucide-react';
import { useFamily } from '../contexts/FamilyContext';
import './Sidebar.css';

const Sidebar = ({ open, onClose }) => {
  const { enabled } = useFamily();
  const items = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/reports', label: 'Records', icon: FileText },
    ...(enabled ? [{ to: '/family', label: 'Family', icon: Users }] : []),
    ...(enabled
      ? [
          { to: '/trends', label: 'Lab results', icon: ChartLine },
          { to: '/visit', label: 'Doctor visit', icon: ClipboardList },
          { to: '/share', label: 'Share', icon: Share2 },
        ]
      : []),
    { to: '/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/profile', label: 'Account', icon: User },
  ];

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-top">
          <Link to="/" className="sidebar-logo">
            <img src="/icon-192.png" alt="" width="40" height="40" />
            MediTrack
          </Link>
          <button type="button" className="sidebar-close" aria-label="Close menu" onClick={onClose}>
            <X size={24} aria-hidden />
          </button>
        </div>
        <nav aria-label="Main">
          <ul>
            {items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className="nav-item" onClick={onClose}>
                  <Icon size={20} aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
};

export default Sidebar;
