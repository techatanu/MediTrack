import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, Plus, User } from 'lucide-react';
import ProfileSwitcher from './ProfileSwitcher';
import Sidebar from './Sidebar';
import './AppLayout.css';

/** The frame around every signed-in screen: menu, profile switcher, account and page title. */
const AppLayout = ({ title, actions, children }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="app">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="app-main">
        <header className="app-header">
          <button
            type="button"
            className="menu-button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={24} aria-hidden />
          </button>
          <ProfileSwitcher />
          <div className="app-header-actions">
            <Link to="/upload" className="header-add">
              <Plus size={20} aria-hidden /> Add record
            </Link>
            <Link to="/profile" className="header-account" aria-label="Your account">
              <User size={20} aria-hidden />
            </Link>
          </div>
        </header>
        <main id="content" className="app-content" tabIndex={-1}>
          {title && (
            <div className="page-head">
              <h1>{title}</h1>
              {actions && <div className="page-actions">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
