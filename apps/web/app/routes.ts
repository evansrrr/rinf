import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  layout("routes/_feed.tsx", [
    index("routes/_index.tsx"),
    route("posts/:id", "routes/posts.$id.tsx"),
    route("users/:username", "routes/users.$username.tsx"),
  ]),
  route("posts/new", "routes/posts.new.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("logout", "routes/logout.tsx"),
  route("auth/request-code", "routes/auth.request-code.tsx"),
  route("auth/verify-code", "routes/auth.verify-code.tsx"),
  route("settings/profile", "routes/settings.profile.tsx"),
] satisfies RouteConfig;
