import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAdmin } from './RequireAdmin';

const { mockUseApp } = vi.hoisted(() => ({ mockUseApp: vi.fn() }));
vi.mock('../store/AppProvider', () => ({ useApp: mockUseApp }));

function renderGate() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route
          path="/admin"
          element={<RequireAdmin><p>Admin controls</p></RequireAdmin>}
        />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAdmin', () => {
  beforeEach(() => {
    mockUseApp.mockReset();
  });

  it('waits until the session check finishes', () => {
    mockUseApp.mockReturnValue({ user: null, sessionLoading: true });

    renderGate();

    expect(screen.getByRole('status')).toHaveTextContent('Đang kiểm tra quyền truy cập');
  });

  it('redirects guests to login', () => {
    mockUseApp.mockReturnValue({ user: null, sessionLoading: false });

    renderGate();

    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('denies a regular user and renders admin content for an admin', () => {
    mockUseApp.mockReturnValue({
      user: { id: 'user-id', name: 'Boardgame User', email: 'user@example.com', role: 'user' },
      sessionLoading: false,
    });
    const regularUser = renderGate();
    expect(screen.getByRole('alert')).toHaveTextContent('không có quyền quản trị');
    regularUser.unmount();

    mockUseApp.mockReturnValue({
      user: { id: 'admin-id', name: 'Boardgame Admin', email: 'admin@example.com', role: 'admin' },
      sessionLoading: false,
    });
    renderGate();
    expect(screen.getByText('Admin controls')).toBeInTheDocument();
  });
});
