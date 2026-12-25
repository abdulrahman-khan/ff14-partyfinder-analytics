import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/dashboard.tsx"),
  route("pipeline", "routes/pipeline.tsx"),
  route("about", "routes/about.tsx"),
  route("health", "routes/health.ts"),
] satisfies RouteConfig;
