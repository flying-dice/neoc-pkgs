/**
 * The storefront's state: the curated list, plus whatever GitHub says about the native modules.
 *
 * Live reads are per repository, cached in `localStorage`, and never block the
 * page: cards render from the curated data and fill in stars, releases and CI
 * as the answers arrive. Only native modules are read live; the source Luau packages are curated data
 * (version, install, README at build time) and cost the visitor no GitHub request.
 */

import { sortCatalog } from '$lib/browse'
import { ALL_ENTRIES, catalogTags, matchCatalog, type AnyCategoryId, type CatalogEntry } from '$lib/data/catalogue'
import { OWNER, PACKAGES, type PackageEntry } from '$lib/data/packages'
import { EMPTY, GithubError, latestRelease, repoInfo, type RepoLive } from '$lib/github'
import type { SortId } from './route.svelte'

let live = $state.raw<Record<string, RepoLive>>({})
let loading = $state(false)
/** How many live reads failed, and whether GitHub told us to stop asking. */
let failures = $state({ rateLimited: 0, other: 0 })

function noteFailure(err: unknown) {
	const status = err instanceof GithubError ? err.status : 0
	if (status === 403 || status === 429) failures = { ...failures, rateLimited: failures.rateLimited + 1 }
	else failures = { ...failures, other: failures.other + 1 }
}

function patch(library: string, next: Partial<RepoLive>) {
	live = { ...live, [library]: { ...EMPTY, ...live[library], ...next } }
}

async function loadOne(entry: PackageEntry) {
	const repo = entry.repo
	const [info, release] = await Promise.all([
		repoInfo(OWNER, repo).catch((err) => {
			noteFailure(err)
			return null
		}),
		latestRelease(OWNER, repo).catch((err) => {
			noteFailure(err)
			return null
		}),
	])
	patch(entry.library, { info, release })
}

export const catalog = {
	/** Every curated package: native modules and source Luau packages. */
	get all(): readonly CatalogEntry[] {
		return ALL_ENTRIES
	},
	/** The native modules alone: the ones with live GitHub facts and release health. */
	get native(): PackageEntry[] {
		return PACKAGES
	},
	get live(): Record<string, RepoLive> {
		return live
	},
	get isLoading(): boolean {
		return loading
	},
	get errorCount(): number {
		return failures.rateLimited + failures.other
	},
	/** GitHub answers 403 or 429 once an address has spent its unauthenticated hour. */
	get rateLimited(): boolean {
		return failures.rateLimited > 0
	},
	for(entry: PackageEntry): RepoLive {
		return live[entry.library] ?? EMPTY
	},

	/** GitHub facts for one package, unless they are already here or on their way. */
	ensure(entry: PackageEntry) {
		if (!live[entry.library]) void loadOne(entry)
	},

	/** Fetch the GitHub facts for every package, quietly, at most once per session. */
	loadAll() {
		if (loading) return
		loading = true
		// a small concurrency, so an unauthenticated visitor is not shouted at
		const queue = [...PACKAGES]
		const worker = async () => {
			const next = queue.shift()
			if (!next) return
			await loadOne(next)
			return worker()
		}
		void Promise.all([worker(), worker(), worker(), worker()]).finally(() => {
			loading = false
		})
	},

	/** Search over the curated haystack, sorted by the caller's choice. */
	search(query: string, sort: SortId = 'curated'): CatalogEntry[] {
		return sortCatalog(matchCatalog(query), sort, {
			stars: (entry) => live[entry.library]?.info?.stars ?? 0,
			pushed: (entry) => live[entry.library]?.info?.pushedAt ?? '',
		})
	},

	countByCategory(id: AnyCategoryId): number {
		return ALL_ENTRIES.filter((entry) => entry.category === id).length
	},

	/** Every tag in the catalogue, with how many packages carry it. */
	tags(): { tag: string; count: number }[] {
		return catalogTags()
	},

	starTotal(): number {
		return Object.values(live).reduce((sum, entry) => sum + (entry.info?.stars ?? 0), 0)
	},
}
