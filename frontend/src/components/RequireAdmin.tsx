import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useApp } from '../store/AppProvider';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, sessionLoading } = useApp();

  if (sessionLoading) {
    return <p role="status" className="content-page">Đang kiểm tra quyền truy cập…</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') {
    return (
      <section className="content-page" role="alert">
        <h1>Không đủ quyền truy cập</h1>
        <p>Tài khoản này không có quyền quản trị.</p>
      </section>
    );
  }
  return children;
}
