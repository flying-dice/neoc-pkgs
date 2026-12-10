/**
 * The install incantation, generated the way the packages themselves document
 * it: fetch the archive for your machine, check it against its `.sha256`, and
 * only then unpack the library and its declarations.
 */

import { OWNER, TARGETS, type PackageEntry, type TargetId } from './packages.ts'

export function assetName(library: string, version: string, triple: string): string {
	return `neoc-${library}-${version}-${triple}.tar.gz`
}

/**
 * The targets a release really offers: those with both the archive and its `.sha256` among
 * the release's asset names, under the exact name for this library and version.
 */
export function archiveTargets(library: string, version: string, assets: Iterable<string>): TargetId[] {
	const names = new Set(assets)
	return TARGETS.filter((t) => {
		const archive = assetName(library, version, t.triple)
		return names.has(archive) && names.has(`${archive}.sha256`)
	}).map((t) => t.id)
}

export function releaseBase(repo: string, version: string): string {
	return `https://github.com/${OWNER}/${repo}/releases/download/v${version}`
}

/** The neoc that has `neoc install`; the first release carrying it. */
export const INSTALL_CMD_SINCE = '0.4.0-alpha.1'

/** Numeric comparison of two dotted versions; a version with no prerelease is newer than one with a prerelease of the same core. */
function versionAtLeast(version: string, since: string): boolean {
	const core = (v: string) => v.split('-')[0]!.split('.').map(Number)
	const pre = (v: string) => v.includes('-')
	const [a, b, c] = core(version)
	const [x, y, z] = core(since)
	if (a !== x) return a > x
	if (b !== y) return b > y
	if (c !== z) return c > z
	return !pre(version) // equal cores: a prerelease precedes its release
}

/**
 * The command neoc resolves, verifies and installs in one step (story 040). The `--target`
 * value is neoc's own target name; a target neoc install never offers (Intel Mac) has none.
 */
export function installOneLiner(pkg: PackageEntry, target: TargetId, version: string): string {
	const t = TARGETS.find((entry) => entry.id === target) ?? TARGETS[0]!
	const flag = t.target === null ? '' : ` --target ${t.target}`
	return `neoc install ${OWNER}/${pkg.repo}@v${version}${flag}`
}

/**
 * The command a reader pastes into a shell: the managed install when the neoc that runs it
 * has `neoc install` (the module's own neoc build is the CLI it is tested against), the
 * manual fetch-and-untar otherwise.
 */
export function installCommand(pkg: PackageEntry, target: TargetId, version: string): string {
	const t = TARGETS.find((entry) => entry.id === target) ?? TARGETS[0]!
	const archive = assetName(pkg.library, version, t.triple)
	const base = releaseBase(pkg.repo, version)
	if (versionAtLeast(pkg.neoc, INSTALL_CMD_SINCE)) return installOneLiner(pkg, target, version)
	return [
		'# fetch the archive for this target by hand:',
		`v=${version} t=${t.triple} e=${t.ext}`,
		`a=${archive}`,
		`u=${base}`,
		`curl -fsSLO "$u/$a" && curl -fsSLO "$u/$a.sha256" && shasum -a 256 -c "$a.sha256" && \\`,
		`  mkdir -p native && tar xzf "$a" -C native "neoc-${pkg.library}.$e" "types/${pkg.library}.d.luau" && \\`,
		`  mv "native/neoc-${pkg.library}.$e" "native/${pkg.library}.$e" && rm "$a" "$a.sha256"`,
	].join('\n')
}

export function luaurcSnippet(library: string): string {
	return `{ "aliases": { "${library}": "./native/${library}" } }`
}

export function grantSnippet(library: string): string {
	return `{ "allow": ["${library}"] }`
}

export function runCommand(library: string, extra: string[] = []): string {
	const allow = [library, ...extra].join(',')
	return `neoc run --allow ${allow} main.luau`
}

/** Best guess at the reader's own target, from the browser. */
export function detectTarget(): TargetId | null {
	if (typeof navigator === 'undefined') return null
	const ua = (navigator as { userAgentData?: unknown }).userAgentData
	const platform = (ua as { platform?: string } | undefined)?.platform ?? navigator.platform ?? ''
	const isAppleSilicon = /arm|aarch64/i.test((ua as unknown as { architectures?: string[] })?.architectures?.[0] ?? '')
	const mac = /mac|ios/i.test(platform)
	const linux = /linux|linux x86_64|linux aarch64/i.test(platform)
	if (!mac && !linux) return null
	if (mac) return isAppleSilicon ? 'macos-arm64' : null // Intel Macs are not a supported native target
	return isAppleSilicon ? 'linux-arm64' : 'linux-x64'
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function relativeDate(iso: string): string {
	if (!iso) return '—'
	const then = new Date(iso).getTime()
	if (Number.isNaN(then)) return '—'
	const days = Math.round((Date.now() - then) / 86_400_000)
	if (days <= 0) return 'today'
	if (days === 1) return 'yesterday'
	if (days < 30) return `${days} days ago`
	const months = Math.round(days / 30)
	if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`
	const years = Math.round(months / 12)
	return `${years} year${years === 1 ? '' : 's'} ago`
}