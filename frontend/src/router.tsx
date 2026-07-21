import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { Layout } from "@/components/layout";
import { LoginPage } from "@/routes/login";
import { DashboardPage } from "@/routes/dashboard";
import { ClustersPage } from "@/routes/clusters";
import { InventoryPage } from "@/routes/inventory";
import { GraphPage } from "@/routes/graph";

const rootRoute = createRootRoute({ component: Outlet });

// Login sits outside the authenticated Layout.
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

// Authenticated shell: everything below renders inside <Layout/>.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  component: Layout,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  component: DashboardPage,
});
const clustersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/clusters",
  component: ClustersPage,
});
const inventoryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/inventory",
  component: InventoryPage,
});
const graphRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/graph",
  component: GraphPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  appRoute.addChildren([dashboardRoute, clustersRoute, inventoryRoute, graphRoute]),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
