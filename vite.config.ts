import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// The site is served from `/` locally and from `/<repository>/` on GitHub Pages. The Pages workflow passes the path
// from actions/configure-pages as BASE_PATH (e.g. "/neoc-pkgs"); unset, it is "/". The router is hash-based, so no
// server rewrite is involved.
const base = `/${(process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')

// https://vite.dev/config/
export default defineConfig({
  base,
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [tailwindcss(), svelte()],
  resolve: { alias: { $lib: path.resolve('./src/lib') } },
})
