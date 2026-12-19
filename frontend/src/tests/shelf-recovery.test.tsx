import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyRecord } from '../api/models';
import { server } from '../mocks/server';
import { Library } from '../pages/Library';
import { guestStore } from '../storage/guest';
import { AppProvider, useApp } from '../store/AppProvider';

const user = { id: 'shelf-user', name: 'Bạn thử kệ', email: 'shelf@example.com', role: 'user' as const };
const existing = {
  ...emptyRecord('dao-may'),
  played: true,
  owned: true,
  rating: 5,
  notes: 'Giữ ghi chú cũ',
};

function ShelfActions({ onError }: { onError: (error: unknown) => void }) {
  const { authenticate, update, sessionLoading, shelfLoading, notice } = useApp();
  return (
    <>
      <button
        disabled={sessionLoading || shelfLoading}
        onClick={() =>
          void authenticate('login', { email: user.email, password: 'sample123' }).catch(onError)
        }
      >
        Đăng nhập thử
      </button>
      <button onClick={() => void update('dao-may', { wishlist: true }).catch(onError)}>
        Lưu thử
      </button>
      <button onClick={() => void update('dao-may', emptyRecord('dao-may')).catch(onError)}>
        Gỡ thử khỏi kệ
      </button>
      {notice && <p>{notice}</p>}
      <Library />
    </>
  );
}

function renderShelf(onError = vi.fn()) {
  render(
    <MemoryRouter>
      <AppProvider>
        <ShelfActions onError={onError} />
      </AppProvider>
    </MemoryRouter>,
  );
  return onError;
}

beforeEach(async () => {
  sessionStorage.clear();
  await guestStore.clear();
});

it('blocks overwriting account data after a 503 and retries the shelf before allowing an update', async () => {
  let loggedIn = false;
  let shelfOnline = false;
  const save = vi.fn();
  server.use(
    http.get('*/api/me', () =>
      loggedIn ? HttpResponse.json(user) : new HttpResponse(null, { status: 401 }),
    ),
    http.post('*/api/auth/login', () => {
      loggedIn = true;
      return HttpResponse.json(user);
    }),
    http.get('*/api/me/games', () =>
      shelfOnline
        ? HttpResponse.json([existing])
        : HttpResponse.json({ message: 'Tải kệ thất bại' }, { status: 503 }),
    ),
    http.put('*/api/me/games/dao-may', async ({ request }) => {
      const body = await request.json();
      save(body);
      return HttpResponse.json(body);
    }),
  );
  const onError = renderShelf();
  const clicker = userEvent.setup();
  const login = screen.getByRole('button', { name: 'Đăng nhập thử' });
  await waitFor(() => expect(login).toBeEnabled());
  await clicker.click(login);
  expect(await screen.findByText('Tải kệ thất bại')).toBeVisible();

  await clicker.click(screen.getByRole('button', { name: 'Lưu thử' }));
  await waitFor(() => expect(onError).toHaveBeenCalled());
  expect(save).not.toHaveBeenCalled();

  shelfOnline = true;
  await clicker.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText(existing.notes)).toBeVisible();
  await clicker.click(screen.getByRole('button', { name: 'Lưu thử' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...existing, wishlist: true }),
  );
});

it('loads and saves the IndexedDB guest shelf when the session service fails', async () => {
  const guest = { ...emptyRecord('dao-may'), rating: 3, notes: 'Ghi chú khách' };
  await guestStore.save(guest);
  const accountWrite = vi.fn();
  server.use(
    http.get('*/api/me', () => HttpResponse.json({ message: 'Phiên tạm lỗi' }, { status: 503 })),
    http.put('*/api/me/games/:id', () => {
      accountWrite();
      return new HttpResponse(null, { status: 500 });
    }),
  );

  renderShelf();
  expect(await screen.findByText(guest.notes)).toBeVisible();
  expect(screen.getByText(/Bạn đang dùng kệ khách/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Muốn thử Đảo Mây' }));
  await waitFor(async () => expect(await guestStore.all()).toEqual([{ ...guest, wishlist: true }]));
  expect(accountWrite).not.toHaveBeenCalled();
});

it('removes a guest game from IndexedDB when its last shelf status is cleared', async () => {
  await guestStore.save({ ...emptyRecord('dao-may'), wishlist: true });
  server.use(
    http.get('*/api/me', () => new HttpResponse(null, { status: 401 })),
  );

  renderShelf();
  await userEvent.click(await screen.findByRole('button', { name: 'Gỡ thử khỏi kệ' }));

  await waitFor(async () => expect(await guestStore.all()).toEqual([]));
  expect(await screen.findByText('Kệ game đang chờ chiếc hộp đầu tiên')).toBeVisible();
});
