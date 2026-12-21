// @ts-check
/**
 * Where the extension's "open site" and "test deal" links go. Release builds always point at the
 * public site. A local address is only allowed with an explicit dev build:
 *   CHECKOUT_EXT_SITE=<local dev server URL> npm run build
 * (tools/build.mjs rewrites this file in dist/ and refuses localhost in a normal build).
 */
export const SITE = 'https://check-out-jbv6.onrender.com';
/** Sandbox deal flow on the site (simulation only, no real money). */
export const DEAL_PATH = '/#/pay';
