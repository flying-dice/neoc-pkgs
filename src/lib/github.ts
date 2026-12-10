/**
 * Live GitHub reads. The catalogue in `$lib/data/packages.ts` is the curated
 * half of the store; everything volatile is fetched from here and cached in
 * `localStorage`, so a repeat visit costs nothing and an unauthenticated
 * visitor stays well inside GitHub's 60 requests per hour.
 */


export interface RepoInfo {
	name: string
	fullName: string
	description: string
	stars: number
	forks: number
	watches: number
	openIssues: number
	license: string | null
	pushedAt: string
	createdAt: string
	defaultBranch: string
	topics: string[]
	url: string
}

export interface ReleaseAsset {
	name: string
	size: number
	downloads: number
	url: string
}

export interface Release {
	tag: string
	name: string
	publishedAt: string
	url: string
	assets: ReleaseAsset[]
}

export interface RepoLive {
	info: RepoInfo | null
	release: Release | null
	error: string | null
}

export const EMPTY: RepoLive = { info: null, release: null, error: null }

const CACHE_PREFIX = 'neoc-pkgs:v1:'
const TTL = 1000 * 60 * 60 * 6 // six hours

interface CacheEntry<T> {
	at: number
	value: T
}

function cacheGet<T>(key: string): T | null {
	try {
		const raw = localStorage.getItem(CACHE_PREFIX + key)
		if (!raw) return null
		const entry = JSON.parse(raw) as CacheEntry<T>
		if (Date.now() - entry.at > TTL) {
			localStorage.removeItem(CACHE_PREFIX + key)
			return null
		}
		return entry.value
	} catch {
		return null
	}
}

function cacheSet(key: string, value: unknown) {
	try {
		localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value }))
	} catch {
		// quota, private mode: the page still works, it just refetches
	}
}

/** Thrown for anything GitHub answers with a status we care about. */
export class GithubError extends Error {
	status: number
	constructor(status: number, message: string) {
		super(message)
		this.status = status
	}
}

async function getJson<T>(url: string, key: string): Promise<T> {
	const cached = cacheGet<T>(key)
	if (cached !== null) return cached
	const res = await fetch(url, { headers: { accept: 'application/vnd.github+json' } })
	if (!res.ok) throw new GithubError(res.status, `${res.status} for ${url}`)
	const value = (await res.json()) as T
	cacheSet(key, value)
	return value
}

interface RawRepo {
	name: string
	full_name: string
	description: string | null
	stargazers_count: number
	forks_count: number
	subscribers_count: number
	open_issues_count: number
	license: { spdx_id: string | null } | null
	pushed_at: string
	created_at: string
	default_branch: string
	topics?: string[]
	html_url: string
}

function toRepoInfo(raw: RawRepo): RepoInfo {
	return {
		name: raw.name,
		fullName: raw.full_name,
		description: raw.description ?? '',
		stars: raw.stargazers_count,
		forks: raw.forks_count,
		watches: raw.subscribers_count,
		openIssues: raw.open_issues_count,
		license: raw.license?.spdx_id && raw.license.spdx_id !== 'NOASSERTION' ? raw.license.spdx_id : null,
		pushedAt: raw.pushed_at,
		createdAt: raw.created_at,
		defaultBranch: raw.default_branch,
		topics: raw.topics ?? [],
		url: raw.html_url,
	}
}

export function repoInfo(owner: string, repo: string): Promise<RepoInfo | null> {
	return getJson<RawRepo>(`https://api.github.com/repos/${owner}/${repo}`, `repo:${owner}/${repo}`)
		.then(toRepoInfo)
		.catch((err) => (err instanceof GithubError && err.status === 404 ? null : Promise.reject(err)))
}

interface RawRelease {
	tag_name: string
	name: string | null
	published_at: string | null
	html_url: string
	assets: { name: string; size: number; download_count: number; browser_download_url: string }[]
}

function toRelease(raw: RawRelease): Release {
	return {
		tag: raw.tag_name,
		name: raw.name || raw.tag_name,
		publishedAt: raw.published_at ?? '',
		url: raw.html_url,
		assets: raw.assets.map((a) => ({ name: a.name, size: a.size, downloads: a.download_count, url: a.browser_download_url })),
	}
}

export function latestRelease(owner: string, repo: string): Promise<Release | null> {
	return getJson<RawRelease>(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, `release:${owner}/${repo}`)
		.then(toRelease)
		.catch((err) => (err instanceof GithubError && err.status === 404 ? null : Promise.reject(err)))
}
