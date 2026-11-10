import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  layout("routes/_feed.tsx", [
    index("routes/_index.tsx"),
    route("posts/:id", "routes/posts.$id.tsx"),
  ]),
  route("posts/new", "routes/posts.new.tsx"),
] satisfies RouteConfig;
