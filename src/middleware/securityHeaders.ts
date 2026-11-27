import helmet from "helmet";

// This API only answers JSON, so the page policy can be the strictest possible:
// nothing may be loaded, and nobody may put an API answer inside a frame.
// helmet also removes the "X-Powered-By: Express" header and adds nosniff, HSTS and more.
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  // The React site is on another origin and reads our answers with CORS. CORS (not this header)
  // decides who may read them, so we do not block cross-origin use here.
  crossOriginResourcePolicy: { policy: "cross-origin" },
  referrerPolicy: { policy: "no-referrer" },
});
