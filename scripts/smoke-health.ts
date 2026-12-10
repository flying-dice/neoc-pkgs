/**
 * Optional local browser smoke for the release-health panel.
 *
 *   bun scripts/smoke-health.ts [--port 4173]
 *
 * Builds an isolated copy of the site and serves it with `vite preview`. The copy lives in a fresh
 * directory under the OS temp dir: the sources are copied there, `tests/fixtures/health-manifest.json`
 * (historical test data, never production data) is written as its `src/generated/health.json`, and
 * `node_modules` is a link back to this project's. Nothing in the project tree is written, so the real
 * `src/generated/health.json` and `dist/` are never touched and a concurrent or killed run cannot leak
 * fixture data into a normal build. The temp directory is removed on exit.
 * Open `#/p/serde_json` (CI failure, two architectures) and `#/p/simd_json` (no CI snapshot,
 * one platform pair), at 360px and desktop width, in both themes. Needs no network for health.
 */

import { spawn } from 'node:child_process'
import { cp, lstat, mkdir, mkdtemp, realpath, rm, symlink, unlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'health-manifest.json')
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const PREFIX = 'neoc-smoke-health-'
const port = process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1]! : '4173'

// Everything the build reads, except generated output and dependencies.
const COPY = ['src', 'public', 'index.html', 'package.json', 'vite.config.ts', 'svelte.config.js', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'components.json']

const TMP = await mkdtemp(path.join(await realpath(os.tmpdir()), PREFIX))
const SITE = path.join(TMP, 'site')
const LINK = path.join(SITE, 'node_modules')
let children: ReturnType<typeof spawn>[] = []
let cleaned = false

/** Removes the staging directory, and only that: the dependency link is unlinked first so it is never followed. */
async function cleanup() {
	if (cleaned) return
	cleaned = true
	for (const c of children) c.kill()
	if (path.dirname(TMP) !== (await realpath(os.tmpdir())) || !path.basename(TMP).startsWith(PREFIX)) return
	try {
		if ((await lstat(LINK)).isSymbolicLink()) await unlink(LINK)
	} catch {
		// never linked
	}
	await rm(TMP, { recursive: true, force: true })
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
	process.on(sig, () => void cleanup().finally(() => process.exit(1)))

const run = (...args: string[]) =>
	new Promise<number>((resolve) => {
		const child = spawn(process.execPath, [VITE, ...args], { cwd: SITE, stdio: 'inherit' })
		children.push(child)
		child.on('exit', (code) => resolve(code ?? 1))
	})

let code = 1
try {
	await mkdir(path.join(SITE, 'src', 'generated'), { recursive: true })
	for (const name of COPY) await cp(path.join(ROOT, name), path.join(SITE, name), { recursive: true, filter: (s) => !s.includes(`${path.sep}generated`) })
	await cp(FIXTURE, path.join(SITE, 'src', 'generated', 'health.json'))
	await symlink(path.join(ROOT, 'node_modules'), LINK, 'junction')

	if ((await run('build', '--outDir', 'dist', '--emptyOutDir')) !== 0) throw new Error('vite build failed')
	console.log(`[smoke] fixture build ready; http://localhost:${port}/#/p/serde_json and #/p/simd_json`)
	code = await run('preview', '--outDir', 'dist', '--port', port, '--strictPort', '--bypass-lock')
} catch (e) {
	console.error(e)
} finally {
	await cleanup()
}
process.exit(code)
