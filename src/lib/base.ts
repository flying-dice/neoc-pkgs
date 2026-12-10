/**
 * The URL of a file in `public/`, under wherever the site is served from: `/` locally, `/neoc-pkgs/` on GitHub Pages
 * (Vite's `base`). Only for browser code; the data modules keep their root-relative paths so the Bun tests can import them.
 */
export const publicUrl = (path: string): string => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
