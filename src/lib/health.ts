/**
 * Module-health reports, as synced at build/dev start by `scripts/sync-health.ts`.
 * They are static data in a generated, git-ignored manifest, so the page makes no
 * GitHub request for them. The sync has already validated each report against
 * the contract; here the repository and tag are checked once more and every link
 * is rebuilt from them. A missing manifest means "no reports".
 */

import { isTag, linksFor, type HealthLinks, type HealthReport } from '$lib/health-contract'
import { OWNER, type PackageEntry } from '$lib/data/packages'
import { verifyPackages } from '$lib/health-view'

interface Stored {
	tag?: unknown
	report?: HealthReport
}

const files = import.meta.glob<{ default: { version?: unknown; repos?: Record<string, Stored> } }>('../generated/health.json', { eager: true })
const manifest = Object.values(files)[0]?.default
const repos = manifest?.version === 2 ? (manifest.repos ?? {}) : {}

export interface ModuleHealthData {
	report: HealthReport
	links: HealthLinks
}

export function healthFor(entry: PackageEntry): ModuleHealthData | null {
	const stored = Object.hasOwn(repos, entry.repo) ? repos[entry.repo] : null
	const report = stored?.report
	if (!report || !isTag(stored.tag) || report.version !== stored.tag || report.repository !== `${OWNER}/${entry.repo}`) return null
	// the sync checked the pairs against the release's assets; the names are checked again here
	if (!verifyPackages(report, entry).ok) return null
	const links = linksFor(report)
	return links ? { report, links } : null
}
