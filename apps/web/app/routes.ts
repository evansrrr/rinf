import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  layout("routes/_feed.tsx", [
    index("routes/_index.tsx"),
    route("posts/:id", "routes/posts.$id.tsx"),
    route("users/:username", "routes/users.$username.tsx"),
  ]),
  route("posts/new", "routes/posts.new.tsx"),
  route("posts/:id/comments", "routes/posts.$id.comments.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("logout", "routes/logout.tsx"),
  route("auth/request-code", "routes/auth.request-code.tsx"),
  route("auth/verify-code", "routes/auth.verify-code.tsx"),
  route("auth/reset-password", "routes/auth.reset-password.tsx"),
  route("settings", "routes/_settings.tsx", [
    route("profile", "routes/settings.profile.tsx"),
    route("email", "routes/settings.email.tsx"),
    route("password", "routes/settings.password.tsx"),
    route("sessions", "routes/settings.sessions.tsx"),
    route("account", "routes/settings.account.tsx"),
  ]),
] satisfies RouteConfig;
