// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import api from './utils/api';

// Every request goes through the shared axios client, so faking its adapter keeps tests offline.
const originalAdapter = api.defaults.adapter;
let respond;

const renderAt = (path) => {
  window.history.pushState({}, '', path);
  return render(
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  );
};

const signIn = () => {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('firstName', 'Asha');
};

beforeEach(() => {
  localStorage.clear();
  respond = () => new Promise(() => {}); // leave page data loading; these tests are about routing
  api.defaults.adapter = vi.fn((config) => respond(config));
});

afterEach(() => {
  cleanup();
  api.defaults.adapter = originalAdapter;
});

describe('routing', () => {
  it.each([
    '/dashboard',
    '/upload',
    '/reports',
    '/reports/abc123',
    '/doctors',
    '/profile',
    '/complete-profile',
  ])('sends a signed-out visitor from %s to login', async (path) => {
    renderAt(path);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.getByRole('heading', { name: 'Login' })).toBeTruthy();
    expect(api.defaults.adapter).not.toHaveBeenCalled();
  });

  it.each(['/login', '/signup'])('sends a signed-in user from %s to the dashboard', async (path) => {
    signIn();
    renderAt(path);
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  });

  it('keeps a signed-in user on a protected page', () => {
    signIn();
    renderAt('/reports');
    expect(window.location.pathname).toBe('/reports');
  });

  it('requests the report named in the URL', async () => {
    signIn();
    renderAt('/reports/abc123');
    await waitFor(() => expect(api.defaults.adapter).toHaveBeenCalled());
    expect(api.defaults.adapter.mock.calls[0][0].url).toContain('abc123');
  });

  it('shows the public home page without signing in', () => {
    renderAt('/');
    expect(window.location.pathname).toBe('/');
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('logs in and lands on the dashboard', async () => {
    respond = (config) =>
      config.url.includes('login')
        ? Promise.resolve({
            data: { data: { user: { firstName: 'Asha' }, token: 'new-token' } },
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
          })
        : new Promise(() => {});
    renderAt('/login');
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter Password'), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  });
});
