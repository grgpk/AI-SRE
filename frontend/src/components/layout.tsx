import * as React from "react";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, ChevronDown, LayoutGrid, LogOut, Radar, Server, Waypoints } from "lucide-react";
import { api, type Cluster } from "@/lib/api";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { Select } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSelectedCluster } from "@/components/cluster-context";
import { ThemeToggle } from "@/components/theme";
import { timeAgo } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutGrid, exact: true },
  { to: "/clusters", label: "Clusters", icon: Server, exact: false },
  { to: "/inventory", label: "Inventory", icon: Boxes, exact: false },
  { to: "/graph", label: "Topology", icon: Waypoints, exact: false },
] as const;

const PAGE = {
  "/": { title: "Overview", note: "Live health across the selected cluster" },
  "/clusters": { title: "Clusters", note: "Connect and sync your fleet" },
  "/inventory": { title: "Inventory", note: "Every object the collector discovered" },
  "/graph": { title: "Topology", note: "How resources depend on one another" },
} as const;

function statusTone(status: string): "ok" | "crit" | "warn" | "dim" {
  if (status === "connected") return "ok";
  if (status === "error") return "crit";
  if (status === "pending") return "warn";
  return "dim";
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5 px-4">
      <span className="flex h-8 w-8 items-center justify-center rounded-md border border-signal/30 bg-signal/10">
        <Radar className="h-4 w-4 text-signal" />
      </span>
      <div className="leading-none">
        <div className="font-display text-sm font-semibold tracking-tight">AI SRE</div>
        <div className="eyebrow mt-1">SRE // Console</div>
      </div>
    </div>
  );
}

/** Live rollup of the cluster fleet, shown in the rail. */
function FleetStatus({ clusters }: { clusters: Cluster[] | undefined }) {
  if (!clusters || clusters.length === 0) return null;
  const connected = clusters.filter((c) => c.status === "connected").length;
  const errored = clusters.filter((c) => c.status === "error").length;
  return (
    <div className="mx-3 rounded-lg border border-hairline bg-elevated/40 p-3">
      <div className="eyebrow mb-2 flex items-center justify-between">
        Fleet
        <span className="font-mono text-muted">{clusters.length}</span>
      </div>
      <div className="flex flex-col gap-1.5 font-mono text-xs">
        <span className="flex items-center gap-2 text-muted">
          <StatusDot tone="ok" /> {connected} connected
        </span>
        {errored > 0 ? (
          <span className="flex items-center gap-2 text-crit">
            <StatusDot tone="crit" pulse /> {errored} unreachable
          </span>
        ) : null}
      </div>
    </div>
  );
}

function ClusterSelect({ clusters }: { clusters: Cluster[] | undefined }) {
  const { clusterId, setClusterId } = useSelectedCluster();

  React.useEffect(() => {
    if (clusterId === null && clusters && clusters.length > 0) setClusterId(clusters[0].id);
  }, [clusterId, clusters, setClusterId]);

  const current = clusters?.find((c) => c.id === clusterId);
  if (!clusters || clusters.length === 0) return null;

  return (
    <Select
      ariaLabel="Selected cluster"
      value={clusterId != null ? String(clusterId) : ""}
      onValueChange={(v) => setClusterId(Number(v))}
      options={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
      leading={<StatusDot tone={current ? statusTone(current.status) : "dim"} />}
      className="min-w-[168px]"
    />
  );
}

function UserMenu({
  user,
  onLogout,
}: {
  user: { display_name: string | null; email: string | null; avatar_url: string | null };
  onLogout: () => void;
}) {
  const initial = (user.display_name ?? user.email ?? "?").charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="mx-3 flex items-center gap-2.5 rounded-lg border border-transparent px-2 py-2 text-left outline-none transition-colors hover:border-hairline hover:bg-elevated/50 focus-visible:border-hairline data-[state=open]:border-hairline data-[state=open]:bg-elevated/50">
        {user.avatar_url ? (
          <img src={user.avatar_url} alt="" className="h-7 w-7 rounded-full border border-hairline" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-elevated text-xs font-medium">
            {initial}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-xs text-muted">
          {user.display_name ?? user.email}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-dim" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-[210px]">
        <DropdownMenuLabel>
          <div className="text-sm text-foreground">{user.display_name}</div>
          <div className="truncate font-mono text-xs text-dim">{user.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout} className="text-crit data-[highlighted]:text-crit">
          <LogOut className="h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Layout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { clusterId } = useSelectedCluster();

  const { data: user, isLoading, isError } = useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    retry: false,
  });
  const { data: clusters } = useQuery({ queryKey: ["clusters"], queryFn: api.listClusters });
  const currentCluster = clusters?.find((c) => c.id === clusterId);
  const page = PAGE[pathname as keyof typeof PAGE] ?? { title: "Console", note: "" };

  React.useEffect(() => {
    if (isError) navigate({ to: "/login" });
  }, [isError, navigate]);

  if (isLoading)
    return (
      <div className="flex h-full items-center justify-center text-muted">
        <Spinner className="h-6 w-6 text-signal" />
      </div>
    );
  if (!user) return null;

  async function logout() {
    await api.logout();
    queryClient.clear();
    navigate({ to: "/login" });
  }

  return (
    <div className="grid h-full grid-cols-[248px_1fr] overflow-hidden">
      {/* Console rail */}
      <aside className="flex min-h-0 flex-col gap-6 overflow-y-auto border-r border-hairline bg-panel/50 py-5">
        <BrandMark />
        <nav className="flex flex-col gap-0.5 px-3">
          {NAV.map(({ to, label, icon: Icon, exact }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact }}
              className="group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted transition-colors hover:bg-elevated/60 hover:text-foreground [&.active]:bg-elevated [&.active]:text-foreground"
            >
              <span className="absolute left-0 top-1/2 h-0 w-[3px] -translate-y-1/2 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)] transition-all duration-200 group-[.active]:h-5" />
              <Icon className="h-4 w-4 text-dim transition-colors group-hover:text-muted group-[.active]:text-signal" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-4">
          <FleetStatus clusters={clusters} />
          <div className="border-t border-hairline pt-3">
            <UserMenu user={user} onLogout={logout} />
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-hairline bg-bg/70 px-8 py-4 backdrop-blur">
          <div>
            <h1 className="font-display text-lg font-semibold leading-tight tracking-tight">
              {page.title}
            </h1>
            <p className="mt-0.5 text-xs text-dim">{page.note}</p>
          </div>
          <div className="flex items-center gap-4">
            {currentCluster ? (
              <div className="hidden items-center gap-2 md:flex">
                <span className="eyebrow">Synced</span>
                <span className="font-mono text-xs text-muted">
                  {timeAgo(currentCluster.last_synced_at)}
                </span>
              </div>
            ) : null}
            <ClusterSelect clusters={clusters} />
            <div className="h-5 w-px bg-hairline" />
            <ThemeToggle />
          </div>
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-auto px-8 py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
