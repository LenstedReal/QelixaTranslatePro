import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export type RouteName =
  | 'home'
  | 'tools'
  | 'settings'
  | 'history'
  | 'saved'
  | 'offline'
  | 'glossary'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'engine'
  | 'batch'
  | 'document'
  | 'conversation'
  | 'url';

export const TAB_ROOTS: readonly RouteName[] = ['home', 'tools', 'settings'];

export interface Route {
  key: string;
  name: RouteName;
}

interface RouterValue {
  stack: Route[];
  route: Route;
  canGoBack: boolean;
  navigate: (name: RouteName) => void;
  /** Opens a page from the side menu: keeps Home underneath so "back" returns to it. */
  open: (name: RouteName) => void;
  reset: (name: RouteName) => void;
  back: () => boolean;
}

const RouterCtx = createContext<RouterValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const seq = useRef(0);
  const make = (name: RouteName): Route => ({ key: `${name}-${seq.current++}`, name });
  const [stack, setStack] = useState<Route[]>(() => [make('home')]);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const navigate = useCallback((name: RouteName) => {
    setStack((s) => (s[s.length - 1]?.name === name ? s : [...s, make(name)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = useCallback((name: RouteName) => {
    setStack((s) => (s.length === 1 && s[0]?.name === name ? s : [make(name)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = useCallback((name: RouteName) => {
    setStack((s) => {
      if (name === 'home') return s.length === 1 && s[0]?.name === 'home' ? s : [make('home')];
      const home = s[0]?.name === 'home' ? s[0] : make('home');
      return [home, make(name)];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const back = useCallback(() => {
    if (stackRef.current.length <= 1) {
      const only = stackRef.current[0];
      if (only && only.name !== 'home') {
        setStack([make('home')]);
        return true;
      }
      return false;
    }
    setStack((s) => s.slice(0, -1));
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<RouterValue>(
    () => ({
      stack,
      route: stack[stack.length - 1] as Route,
      canGoBack: stack.length > 1 || stack[0]?.name !== 'home',
      navigate,
      open,
      reset,
      back,
    }),
    [stack, navigate, open, reset, back],
  );
  // Development-only hook for the automated screen tests (Metro strips it from release builds).
  if (process.env.NODE_ENV !== 'production') {
    (globalThis as { __qxNav?: Pick<RouterValue, 'navigate' | 'open' | 'reset' | 'back'> }).__qxNav = { navigate, open, reset, back };
  }
  return <RouterCtx.Provider value={value}>{children}</RouterCtx.Provider>;
}

export function useRouter(): RouterValue {
  const r = useContext(RouterCtx);
  if (!r) throw new Error('useRouter must be used inside RouterProvider');
  return r;
}
