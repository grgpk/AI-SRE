import * as React from "react";

interface ClusterCtx {
  clusterId: number | null;
  setClusterId: (id: number | null) => void;
}

const Ctx = React.createContext<ClusterCtx>({ clusterId: null, setClusterId: () => {} });

const KEY = "aisre.selectedCluster";

export function ClusterProvider({ children }: { children: React.ReactNode }) {
  const [clusterId, setClusterIdState] = React.useState<number | null>(() => {
    const raw = localStorage.getItem(KEY);
    return raw ? Number(raw) : null;
  });

  const setClusterId = React.useCallback((id: number | null) => {
    setClusterIdState(id);
    if (id === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(id));
  }, []);

  return <Ctx.Provider value={{ clusterId, setClusterId }}>{children}</Ctx.Provider>;
}

export function useSelectedCluster() {
  return React.useContext(Ctx);
}
