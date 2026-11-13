import { useRouteLoaderData } from "react-router";

/**
 * Hidden CSRF input to drop into every mutating `<Form>` (or `<form>`). Reads
 * the token from the root layout loader, which mirrors the HttpOnly cookie.
 */
export function CsrfField() {
  const data = useRouteLoaderData<{ csrf?: string }>("root");
  return <input type="hidden" name="csrf" value={data?.csrf ?? ""} />;
}
