import { createRequestHandler } from "react-router";

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: {
      env: Env;
      ctx: ExecutionContext;
    };
    /**
     * Per-request CSP nonce. Generated here, mirrored into the
     * `Content-Security-Policy` header and into every inline script the document
     * renders (React Router's `<Scripts />` / `<ScrollRestoration />` and our own
     * theme bootstrap script).
     */
    nonce: string;
  }
}

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // Serve avatar uploads stored in R2.
    if (url.pathname.startsWith("/avatars/")) {
      if (request.method !== "GET") {
        return new Response("Method Not Allowed", { status: 405 });
      }

      // The bucket is an optional binding: a deployment that has not created the
      // R2 bucket simply has no avatars. Without this guard the request throws
      // (`undefined.get`) and every avatar turns into a 500.
      const bucket = env.AVATARS as R2Bucket | undefined;
      if (!bucket) {
        return new Response("Not Found", { status: 404 });
      }

      const key = url.pathname.slice("/avatars/".length);
      const object = await bucket.get(key);
      if (!object) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(object.body, {
        headers: {
          // The content type is forced, so `nosniff` stops a browser from
          // second-guessing it and treating an upload as anything but an image.
          "Content-Type": object.httpMetadata?.contentType ?? "image/jpeg",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    return requestHandler(request, {
      cloudflare: { env, ctx },
      nonce: crypto.randomUUID().replace(/-/g, ""),
    });
  },
} satisfies ExportedHandler<Env>;
