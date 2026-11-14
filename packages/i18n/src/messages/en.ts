/**
 * English copy. This file is the source of truth for the key set: every other
 * locale is typed as `Record<MessageKey, string>`, so a missing or misspelled
 * key is a compile error rather than a `undefined` on screen.
 *
 * Conventions:
 * - keys are `namespace.thing`, flat (no nested objects) so they stay greppable;
 * - placeholders use `{name}` and are filled by `format()`;
 * - no HTML — copy is plain text and React escapes it.
 */
export const en = {
  // Shared labels reused across the shell.
  "common.home": "Home",
  "common.newPost": "New post",
  "common.bookmarks": "Bookmarks",
  "common.subscriptions": "Subscriptions",
  "common.notifications": "Notifications",
  "common.settings": "Settings",
  "common.dashboard": "Dashboard",
  "common.profile": "Profile",
  "common.createPost": "Create Post",
  "common.signIn": "Log in",
  "common.signOut": "Sign Out",
  "common.createAccount": "Create account",
  "common.backHome": "Back to home",
  "common.reload": "Reload page",
  "common.search": "Search",
  "common.searchPlaceholder": "Search…",
  "common.accountMenu": "Account menu",
  "common.openMenu": "Open menu",
  "common.closeMenu": "Close menu",
  "common.language": "Language",
  "common.notificationsUnread": "Notifications, {count} unread",
  "common.skipToContent": "Skip to content",

  // Feed.
  "home.title": "Home",
  "home.description": "The latest posts from the community.",
  "home.prompt": "What's on your mind?",
  "home.emptyTitle": "No posts yet",
  "home.emptyBody": "Be the first to share something with your community.",
  "home.emptyCta": "Write the first post",
  "home.previous": "Previous",
  "home.next": "Next",
  "home.page": "Page {page}",

  // Right sidebar.
  "sidebar.joinTitle": "Join the community",
  "sidebar.joinBody": "Share ideas, ask questions, and connect with your school community.",
  "sidebar.joinCta": "Create a post",
  "sidebar.aboutTitle": "About rinf",
  "sidebar.aboutBody": "A lightweight community platform for schools — forum, bulletin board, and confession wall.",

  // Post page.
  "post.anonymous": "Anonymous",
  "post.minRead": "{minutes} min read",
  "post.report": "Report",
  "post.edit": "Edit",
  "post.delete": "Delete",
  "post.awaitingReview": "This post is awaiting moderation and is not yet publicly visible.",
  "post.removedNotice": "This post was removed after a report.",
  "post.appeal": "Appeal this decision",
  "comment.rateLimited": "You're commenting too quickly. Please wait a few minutes.",

  // Error boundary.
  "error.401Title": "Sign in required",
  "error.401Body": "You need to be signed in to view this page.",
  "error.403Title": "Access denied",
  "error.403Body": "Your account doesn't have permission to view this page.",
  "error.404Title": "Page not found",
  "error.404Body": "This page doesn't exist, or it was removed.",
  "error.500Title": "Something went wrong",
  "error.500Body": "An unexpected error occurred. Please try again in a moment.",
  "error.otherTitle": "Request failed",
  "error.otherBody": "The request could not be completed.",

  // Search.
  "search.title": "Search",
  "search.placeholder": "Search posts by title or content…",
  "search.intro": "Type a query to search posts.",
  "search.resultOne": "1 result for “{query}”",
  "search.resultMany": "{count} results for “{query}”",
  "search.noResultsTitle": "No results",
  "search.noResultsBody": "No posts match “{query}”. Try different keywords.",

  // Settings.
  "settings.title": "Settings",
  "settings.tab.profile": "Profile",
  "settings.tab.email": "Email",
  "settings.tab.password": "Password",
  "settings.tab.sessions": "Sessions",
  "settings.tab.account": "Account",

  // Admin.
  "admin.title": "Admin",
  "admin.description": "Site administration and moderation.",
  "admin.signedInAs": "Signed in as @{username}",
  "admin.nav.dashboard": "Dashboard",
  "admin.nav.roles": "Roles",
  "admin.nav.users": "Users",
  "admin.nav.moderation": "Moderation",
  "admin.nav.reports": "Reports",
  "admin.nav.appeals": "Appeals",
  "admin.nav.settings": "Settings",
} as const;
