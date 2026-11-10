import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/_index.tsx"),
  route("posts/new", "routes/posts.new.tsx"),
  route("posts/:id", "routes/posts.$id.tsx"),
] satisfies RouteConfig;
