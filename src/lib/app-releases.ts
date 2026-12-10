/**
 * Which release of a neocloud app a visitor can install, and the rules for finding out.
 *
 * Pure functions shared by `scripts/sync-app-releases.ts` (which reads GitHub's release list at build time) and the
 * page (which shows what was synced); no I/O here. Everything shown is rebuilt from the curated slug and repository
 * and from a validated tag, never from a URL or a name a document supplies.
 *
 * A release counts only if all of this holds: it is not a draft, its tag is `vX.Y.Z` with an optional prerelease part
 * (no build metadata), it carries the exact asset `<slug>-<version>.tar.gz` that is uploaded and not empty, and
 * GitHub's own asset and release URLs equal the canonical ones for the fixed `flying-dice/<repo>`. The newest
 * stable release (by version, not by date or list order) wins; with no stable one the newest preview does. A release
 * is stable only when GitHub does not flag it as a prerelease *and* its tag has no prerelease part.
 */

import { OWNER } from './data/packages.ts'
import type { AppEntry } from './data/apps.ts'

type AppId = Pick<AppEntry, 'slug' | 'repo'>

const TAG = /^v(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:-([0-9A-Za-z-]{1,40}(?:\.[0-9A-Za-z-]{1,40}){0,7}))?$/
const SLUG = /^[a-z][a-z0-9-]{0,40}$/
const REPO = /^[A-Za-z0-9._-]+$/
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

export interface ParsedTag {
	version: string
	core: [number, number, number]
	pre: string[]
}

export function parseTag(tag: unknown): ParsedTag | null {
	if (typeof tag !== 'string') return null
	const m = TAG.exec(tag)
	if (!m) return null
	return { version: tag.slice(1), core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] }
}

/** Semantic-version precedence: a release outranks its own prereleases; numeric identifiers compare as numbers. */
export function compareVersions(a: ParsedTag, b: ParsedTag): number {
	for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i]! < b.core[i]! ? -1 : 1
	if (a.pre.length === 0 || b.pre.length === 0) return a.pre.length === 0 ? (b.pre.length === 0 ? 0 : 1) : -1
	for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
		const x = a.pre[i]
		const y = b.pre[i]
		if (x === undefined) return -1
		if (y === undefined) return 1
		if (x === y) continue
		const xn = /^\d+$/.test(x)
		const yn = /^\d+$/.test(y)
		if (xn && yn) return Number(x) < Number(y) ? -1 : 1
		if (xn !== yn) return xn ? -1 : 1
		return x < y ? -1 : 1
	}
	return 0
}

/** the release archive's name, as the app's release workflow publishes it */
export function archiveName(slug: string, version: string): string {
	return `${slug}-${version}.tar.gz`
}

/** GitHub's canonical download URL for an archive; null unless every part is well formed */
export function archiveUrl(app: AppId, tag: string): string | null {
	const parsed = parseTag(tag)
	if (!parsed || !SLUG.test(app.slug) || !REPO.test(app.repo)) return null
	return `https://github.com/${OWNER}/${app.repo}/releases/download/${tag}/${archiveName(app.slug, parsed.version)}`
}

/** the release's own page on GitHub */
export function releasePageUrl(app: AppId, tag: string): string | null {
	if (!parseTag(tag) || !REPO.test(app.repo)) return null
	return `https://github.com/${OWNER}/${app.repo}/releases/tag/${tag}`
}

export function releasesUrl(app: AppId): string {
	return `https://github.com/${OWNER}/${app.repo}/releases`
}

/** a release the site can offer; the archive and page URLs are derived from `tag`, never stored */
export interface AppRelease {
	tag: string
	version: string
	prerelease: boolean
	/** bytes of the uploaded archive, always above zero */
	size: number
	/** ISO time GitHub published the release, when it said */
	publishedAt: string | null
}

export interface AppReleaseFacts {
	/** the release to offer, or null when GitHub has no installable one: a definite "no package" */
	release: AppRelease | null
	/** with a stable release selected, a newer preview, if there is one */
	newerPreview: AppRelease | null
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The offerable release in one entry of GitHub's release list, or null if it fails any rule above. */
export function offerableRelease(item: unknown, app: AppId): AppRelease | null {
	if (!isRecord(item) || item.draft !== false || typeof item.prerelease !== 'boolean') return null
	const parsed = parseTag(item.tag_name)
	const tag = item.tag_name as string
	const canonicalPage = parsed ? releasePageUrl(app, tag) : null
	if (!parsed || !canonicalPage || item.html_url !== canonicalPage) return null
	const name = archiveName(app.slug, parsed.version)
	const canonical = archiveUrl(app, tag)
	const assets = Array.isArray(item.assets) ? item.assets : []
	const asset = assets.find((a) => isRecord(a) && a.name === name)
	if (!isRecord(asset) || asset.state !== 'uploaded' || asset.browser_download_url !== canonical) return null
	if (typeof asset.size !== 'number' || !Number.isSafeInteger(asset.size) || asset.size <= 0) return null
	const published = typeof item.published_at === 'string' && ISO.test(item.published_at) ? item.published_at : null
	return {
		tag,
		version: parsed.version,
		// both signals must say stable; a flagged release or a prerelease-looking tag is a preview
		prerelease: item.prerelease || parsed.pre.length > 0,
		size: asset.size,
		publishedAt: published,
	}
}

/**
 * The facts for one app from GitHub's release list (`GET /repos/flying-dice/<repo>/releases`). `null` means the
 * payload is not a list at all, which the sync treats as a failed read; an empty or unusable list is a definite
 * answer: no package.
 */
export function selectAppRelease(list: unknown, app: AppId): AppReleaseFacts | null {
	if (!Array.isArray(list)) return null
	const found = list.map((item) => offerableRelease(item, app)).filter((r): r is AppRelease => r !== null)
	const newest = (releases: AppRelease[]) =>
		releases.reduce<AppRelease | null>((best, r) => (best === null || compareVersions(parseTag(r.tag)!, parseTag(best.tag)!) > 0 ? r : best), null)
	const stable = newest(found.filter((r) => !r.prerelease))
	const preview = newest(found.filter((r) => r.prerelease))
	if (stable) {
		const newer = preview && compareVersions(parseTag(preview.tag)!, parseTag(stable.tag)!) > 0 ? preview : null
		return { release: stable, newerPreview: newer }
	}
	return { release: preview, newerPreview: null }
}

/** the cache the sync writes to `src/generated/app-releases.json` */
export interface AppReleaseCache {
	version: 1
	apps: Record<string, { checkedAt: string; facts: AppReleaseFacts }>
}

function validRelease(value: unknown): AppRelease | null {
	if (!isRecord(value)) return null
	const parsed = parseTag(value.tag)
	if (!parsed || value.version !== parsed.version || typeof value.prerelease !== 'boolean') return null
	if (parsed.pre.length > 0 && !value.prerelease) return null
	if (typeof value.size !== 'number' || !Number.isSafeInteger(value.size) || value.size <= 0) return null
	if (value.publishedAt !== null && !(typeof value.publishedAt === 'string' && ISO.test(value.publishedAt))) return null
	return { tag: value.tag as string, version: parsed.version, prerelease: value.prerelease, size: value.size, publishedAt: value.publishedAt }
}

/** A cache entry's facts, or null unless they are structurally valid and consistent. */
export function validFacts(value: unknown): AppReleaseFacts | null {
	if (!isRecord(value)) return null
	const release = value.release === null ? null : validRelease(value.release)
	if (value.release !== null && !release) return null
	const newer = value.newerPreview === null ? null : validRelease(value.newerPreview)
	if (value.newerPreview !== null && !newer) return null
	if (newer && (!newer.prerelease || !release || release.prerelease || compareVersions(parseTag(newer.tag)!, parseTag(release.tag)!) <= 0)) return null
	return { release, newerPreview: newer }
}

/**
 * One app's own cache file, `src/generated/app-releases/<slug>.json`: the facts and when GitHub last answered.
 * Each app is published on its own, so a run that fails, or is stale, can only leave another run's file alone.
 */
export interface AppReleaseEnvelope {
	version: 1
	slug: string
	checkedAt: string
	facts: AppReleaseFacts
}

/** The envelope for `app`, or null unless it is structurally valid, names this very app and holds consistent facts. */
export function parseAppReleaseEnvelope(raw: unknown, app: AppId): AppReleaseEnvelope | null {
	if (!isRecord(raw) || raw.version !== 1 || raw.slug !== app.slug) return null
	if (typeof raw.checkedAt !== 'string' || !Number.isFinite(Date.parse(raw.checkedAt))) return null
	const facts = validFacts(raw.facts)
	return facts ? { version: 1, slug: app.slug, checkedAt: raw.checkedAt, facts } : null
}

/**
 * The earlier single-file cache (`src/generated/app-releases.json`, every app in one document). It is only read
 * to carry a warm cache over to the per-app files; nothing writes it any more.
 */
export function parseAppReleaseCache(raw: unknown, apps: readonly AppId[]): AppReleaseCache {
	const empty: AppReleaseCache = { version: 1, apps: {} }
	if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.apps)) return empty
	const out: AppReleaseCache['apps'] = {}
	for (const app of apps) {
		const entry = Object.hasOwn(raw.apps, app.slug) ? raw.apps[app.slug] : undefined
		if (!isRecord(entry) || typeof entry.checkedAt !== 'string' || !Number.isFinite(Date.parse(entry.checkedAt))) continue
		const facts = validFacts(entry.facts)
		if (facts) out[app.slug] = { checkedAt: entry.checkedAt, facts }
	}
	return { version: 1, apps: out }
}

/** `release` and `preview` can be installed; `source` and `planned` cannot; `unknown` is "not checked", never "none" */
export type AppStatus = 'release' | 'preview' | 'source' | 'planned' | 'unknown'

export const STATUS_LABELS: Record<AppStatus, string> = {
	release: 'Release',
	preview: 'Preview',
	source: 'Source only',
	planned: 'Planned',
	unknown: 'Unconfirmed',
}

/** the order an app list reads in: what you can install first */
export const STATUS_ORDER: AppStatus[] = ['release', 'preview', 'source', 'planned', 'unknown']

export interface AppReleaseView {
	status: AppStatus
	/** what can be installed, with every URL rebuilt from the curated repo and the validated tag */
	install: {
		release: AppRelease
		channel: 'stable' | 'preview'
		archive: string
		archiveUrl: string
		releaseUrl: string
		newerPreview: (AppRelease & { releaseUrl: string }) | null
	} | null
	/** when GitHub last answered, from the cache; null when it was never read */
	checkedAt: string | null
}

/** The status and install facts of one app, from what was synced for it (or `undefined` when nothing was). */
export function resolveApp(app: Pick<AppEntry, 'slug' | 'repo' | 'stage'>, synced: AppReleaseCache['apps'][string] | undefined): AppReleaseView {
	if (!synced) return { status: app.stage === 'planned' ? 'planned' : 'unknown', install: null, checkedAt: null }
	const { release, newerPreview } = synced.facts
	const url = release ? archiveUrl(app, release.tag) : null
	const page = release ? releasePageUrl(app, release.tag) : null
	if (!release || !url || !page) {
		return { status: app.stage === 'planned' ? 'planned' : 'source', install: null, checkedAt: synced.checkedAt }
	}
	const newerPage = newerPreview ? releasePageUrl(app, newerPreview.tag) : null
	return {
		status: release.prerelease ? 'preview' : 'release',
		install: {
			release,
			channel: release.prerelease ? 'preview' : 'stable',
			archive: archiveName(app.slug, release.version),
			archiveUrl: url,
			releaseUrl: page,
			newerPreview: newerPreview && newerPage ? { ...newerPreview, releaseUrl: newerPage } : null,
		},
		checkedAt: synced.checkedAt,
	}
}
