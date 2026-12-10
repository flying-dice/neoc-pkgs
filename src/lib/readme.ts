/**
 * The synced README of a native module, a neocloud app or a source Luau package, loaded only when its page is opened.
 *
 * `scripts/sync-readme.ts` writes one JSON file per README to the generated, git-ignored
 * `src/generated/readmes/<key>.json` (Markdown, ETag and check time together; the key is `readmeKey`: a bare
 * `flying-dice` repository name, or `owner@repo` for an allowlisted upstream). Each is its own lazy chunk, and so
 * is the Markdown renderer, so neither is in the first load and nothing is requested until a package or app page asks.
 * Only those files are read, and only if structurally valid for that key; with none the loader returns `null`.
 */

import { parseCacheFile, readmeKey, resolveSource, type ReadmeRef } from '$lib/readme-source'

// bundled as raw text, not as JSON modules, so a cache file that is not even JSON cannot fail the build: each is parsed
// and validated on its own when its page opens, and one that is malformed counts as "no README" for that package only
const files = import.meta.glob<string>('../generated/readmes/*.json', { query: '?raw', import: 'default' })

/** the rendered README of `ref` (a repository name under flying-dice, or an allowlisted upstream), or null when none was synced or it cannot be rendered */
export async function loadReadme(ref: ReadmeRef): Promise<string | null> {
	const source = resolveSource(ref)
	if (!source) return null
	const key = readmeKey(source)
	const path = `../generated/readmes/${key}.json`
	const load = Object.hasOwn(files, path) ? files[path] : undefined
	if (!load) return null
	try {
		const cached = parseCacheFile(await load(), key)
		if (!cached) return null
		const { renderMarkdown } = await import('$lib/markdown')
		return await renderMarkdown(cached.text, source)
	} catch {
		return null
	}
}
