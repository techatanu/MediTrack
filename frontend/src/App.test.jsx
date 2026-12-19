// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { FamilyProvider } from './contexts/FamilyContext';
import { ToastProvider } from './contexts/ToastContext';
import api from './utils/api';
import { clearSession, getToken } from './utils/session';

// Every request goes through the shared axios client, so faking its adapter keeps tests offline.
const originalAdapter = api.defaults.adapter;
let respond;

const renderAt = (path) => {
  window.history.pushState({}, '', path);
  return render(
    <BrowserRouter>
      <AuthProvider>
        <FamilyProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </FamilyProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

const reply = (config, status, data) => {
  const response = { status, data, statusText: '', headers: {}, config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(Object.assign(new Error(`status ${status}`), { response, config }));
};
const session = { data: { user: { firstName: 'Asha' }, token: 'new-token' } };

// A returning visitor: the browser remembers there was a session and the server accepts its cookie.
const signIn = (handlers = {}) => {
  localStorage.setItem('hasSession', '1');
  respond = (config) => {
    const key = `${config.method} ${config.url}`;
    if (handlers[key]) return handlers[key](config);
    if (key === 'post /users/refresh') return reply(config, 200, session);
    return new Promise(() => {});
  };
};
const requestsTo = (url) => api.defaults.adapter.mock.calls.filter(([c]) => c.url === url);

beforeEach(() => {
  localStorage.clear();
  clearSession();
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
    '/reports/abc123/edit',
    '/family',
    '/share',
    '/trends',
    '/visit',
    '/reports/abc123/review',
    '/access-history',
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

  it('keeps a signed-in user on a protected page after a reload', async () => {
    signIn();
    renderAt('/reports');
    await waitFor(() => expect(requestsTo('/reports')).toHaveLength(1));
    expect(window.location.pathname).toBe('/reports');
  });

  it('requests the report named in the URL', async () => {
    signIn();
    renderAt('/reports/abc123');
    await waitFor(() => expect(requestsTo('/reports/abc123').length).toBeGreaterThan(0));
  });

  it('shows the public home page without signing in', () => {
    renderAt('/');
    expect(window.location.pathname).toBe('/');
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('logs in and lands on the dashboard', async () => {
    respond = (config) =>
      config.url.includes('login')
        ? reply(config, 200, session)
        : new Promise(() => {});
    renderAt('/login');
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter Password'), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  });
});

describe('signup', () => {
  it('takes a new user to complete their profile', async () => {
    respond = (c) => (c.url === '/users/signup' ? reply(c, 201, session) : new Promise(() => {}));
    renderAt('/signup');
    fireEvent.change(screen.getByPlaceholderText('Enter first name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter password'), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(requestsTo('/users/signup')).toHaveLength(0); // not before accepting the privacy notice
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    await waitFor(() => expect(getToken()).toBe('new-token'));
    // Let any competing redirect finish before checking where we ended up.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(window.location.pathname).toBe('/complete-profile');
  });
});

describe('session', () => {
  const logIn = async () => {
    signIn({ 'post /users/login': (c) => reply(c, 200, session) });
    localStorage.clear();
    renderAt('/login');
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter Password'), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  };

  it('never writes the token or name to browser storage', async () => {
    await logIn();
    expect(getToken()).toBe('new-token');
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage });
    expect(stored).not.toContain('new-token');
    expect(stored).not.toContain('Asha');
  });

  it('removes the token older versions left in localStorage', () => {
    localStorage.setItem('token', 'old-jwt');
    localStorage.setItem('firstName', 'Asha');
    renderAt('/');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('firstName')).toBeNull();
  });

  // 404: the API is an older version that has no refresh route.
  it.each([401, 404])('goes to login when the session cannot be restored (%i)', async (status) => {
    signIn({ 'post /users/refresh': (c) => reply(c, status, {}) });
    renderAt('/reports');
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(localStorage.getItem('hasSession')).toBeNull();
  });

  it('offers a retry, not a logout, when the server is down', async () => {
    let up = false;
    signIn({ 'post /users/refresh': (c) => (up ? reply(c, 200, session) : reply(c, 503, '')) });
    renderAt('/reports');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(window.location.pathname).toBe('/reports');

    up = true;
    fireEvent.click(retry);
    await waitFor(() => expect(requestsTo('/reports')).toHaveLength(1));
  });

  it('logging out ends the session on the server', async () => {
    signIn({
      'get /users/profile': (c) => reply(c, 200, { data: { firstName: 'Asha', email: 'asha@example.com' } }),
      'get /users/sessions': (c) => reply(c, 200, { data: [] }),
      'post /users/logout': (c) => reply(c, 204, ''),
    });
    renderAt('/profile');
    fireEvent.click(await screen.findByRole('button', { name: 'Logout' }));
    await waitFor(() => expect(requestsTo('/users/logout')).toHaveLength(1));
    await waitFor(() => expect(getToken()).toBeNull());
    expect(localStorage.getItem('hasSession')).toBeNull();
  });
});

describe('signed-in devices', () => {
  const laptop = {
    id: 's1',
    current: true,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    createdAt: '2026-12-01T10:00:00Z',
    lastUsedAt: '2026-12-17T10:00:00Z',
  };
  const phone = {
    ...laptop,
    id: 's2',
    current: false,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  };

  const openProfile = (handlers) => {
    signIn({
      'get /users/profile': (c) => reply(c, 200, { data: { firstName: 'Asha', email: 'asha@example.com' } }),
      'get /users/sessions': (c) => reply(c, 200, { data: [laptop, phone] }),
      ...handlers,
    });
    renderAt('/profile');
  };

  it('lists devices and signs one out', async () => {
    const end = vi.fn((c) => reply(c, 204, ''));
    openProfile({ 'delete /users/sessions/s2': end });
    expect(await screen.findByText('Chrome on Mac')).toBeTruthy();
    expect(screen.getByText('This device')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out Safari on iPhone' }));
    await waitFor(() => expect(screen.queryByText('Safari on iPhone')).toBeNull());
    expect(end).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Chrome on Mac')).toBeTruthy();
  });

  it('keeps the device listed if signing it out fails', async () => {
    openProfile({ 'delete /users/sessions/s2': (c) => reply(c, 500, {}) });
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out Safari on iPhone' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Safari on iPhone')).toBeTruthy();
  });

  it('logs out of all devices', async () => {
    const endAll = vi.fn((c) => reply(c, 204, ''));
    openProfile({ 'delete /users/sessions': endAll });
    fireEvent.click(await screen.findByRole('button', { name: 'Log out of all devices' }));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(endAll).toHaveBeenCalledTimes(1);
    expect(getToken()).toBeNull();
  });
});

describe('two-step login', () => {
  const setUp = { secret: 'ABCDEFGHIJKLMNOPABCDEFGHIJKLMNOP', uri: 'otpauth://totp/MediTrack:asha?secret=ABC' };
  const openProfile = (twoFactorEnabled, handlers) => {
    signIn({
      'get /users/profile': (c) => reply(c, 200, { data: { firstName: 'Asha', twoFactorEnabled } }),
      'get /users/sessions': (c) => reply(c, 200, { data: [] }),
      ...handlers,
    });
    renderAt('/profile');
  };
  const type = async (label, value) =>
    fireEvent.change(await screen.findByLabelText(label), { target: { value } });

  it('asks for a code after the password, then signs in', async () => {
    const bodies = [];
    respond = (c) => {
      if (c.url !== '/users/login') return new Promise(() => {});
      const body = JSON.parse(c.data);
      bodies.push(body);
      if (!body.code) return reply(c, 200, { data: { twoFactorRequired: true } });
      if (body.code !== '123456') return reply(c, 401, { error: { message: 'That code is incorrect or was already used' } });
      return reply(c, 200, session);
    };
    renderAt('/login');
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter Password'), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await type('Login code', '000000');
    expect(getToken()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText(/code is incorrect/)).toBeTruthy();

    await type('Login code', '123456');
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
    expect(bodies.at(-1)).toEqual({ email: 'asha@example.com', password: 'a-long-password', code: '123456' });
  });

  it('turns on after confirming a code and shows the recovery codes once', async () => {
    openProfile(false, {
      'post /users/2fa/setup': (c) => reply(c, 200, { data: setUp }),
      'post /users/2fa/enable': (c) => reply(c, 200, { data: { recoveryCodes: ['aaaaa-bbbbb', 'ccccc-ddddd'] } }),
    });
    await type('Your password', 'a-long-password');
    fireEvent.click(screen.getByRole('button', { name: 'Set up two-step login' }));

    const qr = await screen.findByRole('img', { name: /QR code/ });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg/);
    expect(screen.getByText(setUp.secret)).toBeTruthy();

    await type('6-digit code', '123456');
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText('aaaaa-bbbbb')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'I have saved these codes' }));
    expect(screen.queryByText('aaaaa-bbbbb')).toBeNull();
    expect(screen.getByRole('button', { name: 'Turn off two-step login' })).toBeTruthy();
  });

  it('turns off with the password and a code', async () => {
    const disable = vi.fn((c) => reply(c, 204, ''));
    openProfile(true, { 'post /users/2fa/disable': disable });
    await type('Your password', 'a-long-password');
    await type('Login or recovery code', '123456');
    fireEvent.click(screen.getByRole('button', { name: 'Turn off two-step login' }));
    expect(await screen.findByRole('button', { name: 'Set up two-step login' })).toBeTruthy();
    expect(JSON.parse(disable.mock.calls[0][0].data)).toEqual({ currentPassword: 'a-long-password', code: '123456' });
  });
});

describe('email links', () => {
  const token = 'a'.repeat(43);
  const type = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
  const lastBody = (url) => JSON.parse(requestsTo(url).at(-1)[0].data);

  it('asks for a reset link from the login page', async () => {
    respond = (c) => reply(c, 202, { data: { message: 'If that email has an account, we sent a link.' } });
    renderAt('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
    await screen.findByRole('button', { name: 'Send reset link' });
    type('Email address', 'asha@example.com');
    click('Send reset link');
    expect(await screen.findByText(/If that email has an account/)).toBeTruthy();
    expect(lastBody('/users/forgot-password')).toEqual({ email: 'asha@example.com' });
  });

  it('sets a new password and removes the token from the address bar', async () => {
    respond = (c) => reply(c, 204, '');
    renderAt(`/reset-password#token=${token}`);
    await waitFor(() => expect(window.location.hash).toBe(''));
    type('New password', 'a-new-password');
    type('Confirm new password', 'different-password');
    click('Set new password');
    expect(await screen.findByText(/do not match/)).toBeTruthy();
    expect(requestsTo('/users/reset-password')).toHaveLength(0);

    type('Confirm new password', 'a-new-password');
    click('Set new password');
    expect(await screen.findByText(/password has been changed/i)).toBeTruthy();
    expect(lastBody('/users/reset-password')).toEqual({ token, newPassword: 'a-new-password' });
  });

  it('explains an expired reset link and offers a new one', async () => {
    respond = (c) => reply(c, 400, { error: { message: 'This link has expired or was already used.' } });
    renderAt(`/reset-password#token=${token}`);
    type('New password', 'a-new-password');
    type('Confirm new password', 'a-new-password');
    click('Set new password');
    expect(await screen.findByText(/has expired/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toBeTruthy();
  });

  it('confirms an email address', async () => {
    respond = (c) => reply(c, 204, '');
    renderAt(`/verify-email#token=${token}`);
    click('Confirm my email');
    expect(await screen.findByText(/email is confirmed/i)).toBeTruthy();
    expect(lastBody('/users/verify-email')).toEqual({ token });
  });

  const unverified = { data: { user: { firstName: 'Asha', emailVerified: false }, token: 'new-token' } };

  it('reminds an unverified user and can send the email again', async () => {
    signIn({
      'post /users/refresh': (c) => reply(c, 200, unverified),
      'post /users/verify-email/resend': (c) => reply(c, 204, ''),
    });
    renderAt('/dashboard');
    fireEvent.click(await screen.findByRole('button', { name: 'Send the email again' }));
    expect(await screen.findByText(/Email sent/)).toBeTruthy();
  });

  it('shows no reminder to a verified user', async () => {
    const verified = { data: { user: { firstName: 'Asha', emailVerified: true }, token: 'new-token' } };
    signIn({ 'post /users/refresh': (c) => reply(c, 200, verified) });
    renderAt('/dashboard');
    await waitFor(() => expect(getToken()).toBe('new-token'));
    await waitFor(() => expect(requestsTo('/reports')).toHaveLength(1));
    expect(screen.queryByText(/confirm your email/i)).toBeNull();
  });
});
