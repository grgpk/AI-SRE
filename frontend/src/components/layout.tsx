import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Boxes, LayoutDashboard, LogOut } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useSelectedCluster } from "@/components/cluster-context";
import { cn } from "@/lib/utils";
import * as React from "react";

function ClusterPicker() {
  const { clusterId, setClusterId } = useSelectedCluster();
  const { data: clusters } = useQuery({ queryKey: ["clusters"], queryFn: api.listClusters });

  React.useEffect(() => {
    if (clusterId === null && clusters && clusters.length > 0) setClusterId(clusters[0].id);
  }, [clusterId, clusters, setClusterId]);

  if (!clusters || clusters.length === 0) return null;
  return (
    <select
      className="h-9 rounded-md border border-border bg-background px-2 text-sm"
      value={clusterId ?? ""}
      onChange={(e) => setClusterId(Number(e.target.value))}
    >
      {clusters.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}

function NavLink({ to, icon: Icon, label }: { to: string; icon: typeof Activity; label: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground [&.active]:bg-muted [&.active]:text-foreground"
      activeOptions={{ exact: to === "/" }}
    >
      <Icon className="h-4 w-4" />
      {label}
    </Link>
  );
}

export function Layout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: user, isLoading, isError } = useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    retry: false,
  });

  React.useEffect(() => {
    if (isError) navigate({ to: "/login" });
  }, [isError, navigate]);

  if (isLoading)
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  if (!user) return null;

  async function logout() {
    await api.logout();
    queryClient.clear();
    navigate({ to: "/login" });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-4 border-b border-border bg-background px-6 py-3">
        <span className="flex items-center gap-2 font-semibold">
          <Activity className="h-5 w-5" /> AI SRE
        </span>
        <nav className="flex items-center gap-1">
          <NavLink to="/" icon={LayoutDashboard} label="Dashboard" />
          <NavLink to="/clusters" icon={Boxes} label="Clusters" />
          <NavLink to="/inventory" icon={Activity} label="Inventory" />
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <ClusterPicker />
          <span className={cn("text-sm text-muted-foreground")}>
            {user.display_name ?? user.email}
          </span>
          <Button variant="ghost" size="icon" onClick={logout} title="Log out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>
      <main className="flex-1 overflow-auto p-6">
        <Outlet />
      </main>
    </div>
  );
}
