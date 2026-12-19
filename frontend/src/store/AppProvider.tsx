import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, errorMessage } from '../api/client';
import { emptyRecord, isActiveRecord, type User, type UserGame } from '../api/models';
import { guestStore } from '../storage/guest';

type Context = {
  user: User | null;
  sessionLoading: boolean;
  shelfLoading: boolean;
  records: UserGame[];
  guestsToMerge: UserGame[];
  notice: string;
  shelfError: string;
  toast: string;
  update: (gameId: string, patch: Partial<Omit<UserGame, 'gameId'>>) => Promise<void>;
  authenticate: (
    mode: 'login' | 'register',
    body: { name?: string; email: string; password: string },
  ) => Promise<void>;
  logout: () => Promise<void>;
  merge: () => Promise<void>;
  dismissMerge: () => void;
  notify: (message: string) => void;
  reload: () => Promise<void>;
};
type Shelf = { status: 'loading' | 'ready' | 'error'; records: UserGame[]; error?: string };

const AppContext = createContext<Context | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [shelf, setShelf] = useState<Shelf>({ status: 'loading', records: [] });
  const currentShelf = useRef(shelf);
  function publishShelf(next: Shelf) {
    currentShelf.current = next;
    setShelf(next);
  }
  const [guestsToMerge, setGuestsToMerge] = useState<UserGame[]>([]);
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState('');
  const epoch = useRef(0);
  const locked = useRef(new Set<string>());
  const notify = (message: string) => setToast(message);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function loadShelf(account: User | null, generation: number) {
    if (generation !== epoch.current) return;
    publishShelf({ status: 'loading', records: [] });
    try {
      const records = account ? await api.shelf() : await guestStore.all();
      if (generation === epoch.current) publishShelf({ status: 'ready', records });
      return generation === epoch.current;
    } catch (error) {
      if (generation !== epoch.current) return;
      if (account && error instanceof ApiError && error.status === 401) {
        await useGuestShelf(generation, 'Phiên đã hết hạn. Bạn đang dùng kệ khách.');
        return;
      }
      publishShelf({ status: 'error', records: [], error: errorMessage(error) });
    }
  }

  async function useGuestShelf(generation: number, message = '') {
    if (generation !== epoch.current) return;
    setUser(null);
    setGuestsToMerge([]);
    setNotice(message);
    await loadShelf(null, generation);
  }

  async function loadAccountShelf(account: User, generation: number) {
    if (generation !== epoch.current) return;
    setUser(account);
    setGuestsToMerge([]);
    if (!(await loadShelf(account, generation))) return;
    try {
      const guest = (await guestStore.all()).filter(isActiveRecord);
      if (generation === epoch.current) setGuestsToMerge(guest);
    } catch {
      if (generation === epoch.current) setNotice('Chưa đọc được kệ khách để gộp vào tài khoản.');
    }
  }

  async function reload() {
    if (locked.current.size) return;
    const generation = ++epoch.current;
    publishShelf({ status: 'loading', records: [] });
    setSessionLoading(true);
    setNotice('');
    try {
      const account = await api.me();
      if (account) await loadAccountShelf(account, generation);
      else await useGuestShelf(generation);
    } catch {
      await useGuestShelf(generation, 'Chưa kiểm tra được phiên đăng nhập. Bạn đang dùng kệ khách.');
    } finally {
      if (generation === epoch.current) setSessionLoading(false);
    }
  }
  useEffect(() => {
    void reload();
    return () => {
      epoch.current++;
    };
  }, []);
  async function update(gameId: string, patch: Partial<Omit<UserGame, 'gameId'>>) {
    if (currentShelf.current.status !== 'ready') {
      throw new ApiError('Hãy tải lại kệ trước khi lưu game.');
    }
    if (locked.current.has(gameId)) return;
    locked.current.add(gameId);
    const generation = epoch.current;
    const next = {
      ...(currentShelf.current.records.find((record) => record.gameId === gameId) ?? emptyRecord(gameId)),
      ...patch,
      gameId,
    };
    try {
      let saved: UserGame | undefined;
      if (isActiveRecord(next)) {
        if (user) saved = await api.save(next);
        else {
          await guestStore.save(next);
          saved = next;
        }
      } else if (user) {
        await api.removeFromShelf(gameId);
      } else {
        await guestStore.remove(gameId);
      }
      if (generation === epoch.current) {
        const records = currentShelf.current.records.filter((record) => record.gameId !== gameId);
        publishShelf({ status: 'ready', records: saved ? [...records, saved] : records });
        notify(saved ? 'Đã cập nhật kệ game của bạn.' : 'Đã gỡ game khỏi kệ.');
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && generation === epoch.current) {
        const guestGeneration = ++epoch.current;
        await useGuestShelf(guestGeneration, 'Phiên đã hết hạn. Bạn đang dùng kệ khách.');
        setSessionLoading(false);
      }
      throw error;
    } finally {
      locked.current.delete(gameId);
    }
  }
  async function authenticate(
    mode: 'login' | 'register',
    body: { name?: string; email: string; password: string },
  ) {
    const account = await api.authenticate(mode, body);
    const generation = ++epoch.current;
    setNotice('');
    setSessionLoading(false);
    await loadAccountShelf(account, generation);
  }
  async function logout() {
    await api.logout();
    const generation = ++epoch.current;
    await useGuestShelf(generation);
    if (generation === epoch.current) {
      setSessionLoading(false);
      notify('Bạn đã đăng xuất.');
    }
  }
  async function merge() {
    const generation = epoch.current;
    const merged = await api.merge(guestsToMerge);
    if (generation !== epoch.current) return;
    // A different tab may have updated the guest shelf since it was read.
    await guestStore.removeMerged(guestsToMerge);
    if (generation !== epoch.current) return;
    publishShelf({ status: 'ready', records: merged });
    setGuestsToMerge([]);
    notify('Đã gộp kệ khách vào tài khoản.');
  }
  return (
    <AppContext.Provider
      value={{
        user,
        sessionLoading,
        shelfLoading: shelf.status === 'loading',
        shelfError: shelf.error ?? '',
        records: shelf.records,
        guestsToMerge,
        notice,
        toast,
        update,
        authenticate,
        logout,
        merge,
        dismissMerge: () => setGuestsToMerge([]),
        notify,
        reload,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppProvider is required');
  return context;
};
