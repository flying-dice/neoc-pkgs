/**
 * Source Luau packages: libraries you add to a project as Luau source, not native modules.
 *
 * Deliberately a separate, hand-written list with its own type. A source package has no ABI, no release archives,
 * no `.sha256`, no permission grant and no CI health report, so none of those fields exist here and nothing in
 * the native health, release or install paths ever reads this list. Every entry names the runtimes its own
 * repository documents (never one that was merely assumed), carries the install instructions its upstream
 * publishes for them (with a link to that exact source), and has its README synced at build time from the one
 * upstream repository listed here (see `$lib/readme-source`).
 *
 * Adding a package means adding an entry below, whose repository is then allowlisted for the README sync.
 */

export type RuntimeId = 'lute' | 'lune' | 'roblox' | 'neoc'

export interface Runtime {
	id: RuntimeId
	name: string
}

export const RUNTIMES: Record<RuntimeId, Runtime> = {
	lute: { id: 'lute', name: 'Lute' },
	lune: { id: 'lune', name: 'Lune' },
	roblox: { id: 'roblox', name: 'Roblox' },
	neoc: { id: 'neoc', name: 'neoc' },
}

/** A runtime the upstream repository itself says the package supports. */
export interface RuntimeClaim {
	id: RuntimeId
	/** the qualifier the upstream gives, when it has one (a runtime reached only through a service, say) */
	note?: string
}

export type LuauCategoryId = 'logging' | 'config' | 'web' | 'utilities'

export interface LuauCategory {
	id: LuauCategoryId
	name: string
	blurb: string
}

export const LUAU_CATEGORIES: LuauCategory[] = [
	{ id: 'logging', name: 'Logging', blurb: 'Structured logs that run on more than one Luau runtime.' },
	{ id: 'config', name: 'Configuration', blurb: 'Reading a project’s settings and environment.' },
	{ id: 'web', name: 'Web', blurb: 'Routing, middleware and serving HTTP from a Luau script.' },
	{ id: 'utilities', name: 'Utilities', blurb: 'Helpers for scripts: files, processes, the environment, logging and timing.' },
]

/** One upstream repository and the ref its README is read from and its relative links resolve against. */
export interface UpstreamRepo {
	owner: string
	repo: string
	/** the default branch, checked when the entry was written */
	ref: string
}

export type StepLanguage = 'sh' | 'luau' | 'json'

/** where a step comes from: the linked upstream page as written, or a step that was run here (see `Verification`) */
export type StepOrigin = 'upstream' | 'checked'

export interface InstallStep {
	title: string
	language: StepLanguage
	code: string
	origin: StepOrigin
}

/** What was actually run, so a page never claims more: one runtime on one platform, a sample import, not the whole package. */
export interface Verification {
	runtime: string
	platform: string
	/** ISO date */
	date: string
	/** the sample that ran, in one sentence */
	what: string
}

/**
 * What the upstream publishes for installing, in its own terms, plus what was checked. There is no universal Luau or
 * Lute command here: the packages document different generations of Lute's package configuration, so each entry
 * carries its own steps and the page links to the page they came from.
 */
export interface SourceInstall {
	/** the exact upstream page the documented steps come from */
	docsUrl: string
	docsLabel: string
	/** when a step was checked instead of taken as documented: the tagged source it was run against */
	sourceUrl?: string
	sourceLabel?: string
	/** why the steps differ from, or go beyond, the upstream page (only when they do) */
	note?: string
	steps: InstallStep[]
	/** the `require` line for the installed copy */
	requireLine?: string
	/** what must be in place first */
	requirements: string[]
	/** an optional extra with its own setup, described apart from the main steps and left to the upstream's instructions */
	optional?: { title: string; text: string; url: string; label: string }
}

export interface LuauExample {
	title: string
	language: 'luau'
	code: string
}

export interface LuauEntry {
	kind: 'luau'
	/** the route key: `#/p/<slug>`; never equal to a native module's library name (a test checks) */
	slug: string
	name: string
	/** names a reader may search by, as the upstream documents them (require aliases, package names) */
	aliases: string[]
	summary: string
	category: LuauCategoryId
	tags: string[]
	runtimes: RuntimeClaim[]
	/** the latest tagged release when the upstream has one, else null (the source is the default branch) */
	version: string | null
	/** the full commit SHA of the default branch the instructions pin, for a package with no tagged release */
	commit?: string
	license: string
	source: UpstreamRepo
	install: SourceInstall
	/** a sample run on one runtime and platform; absent when none was */
	verified?: Verification
	/** examples taken from the upstream's own documentation; empty when it has none */
	examples: LuauExample[]
	notes: string[]
	/** ISO date the upstream's README, release and install pages were read */
	checked: string
}

const CHECKED = '2026-12-10'

/** the Lute build the install steps and imports below were run on */
const LUTE_NIGHTLY = 'Lute v1.0.1-nightly.20261210'

/** `.config.luau` with the `lpm` alias, in the nesting Lute reads; merged into an existing file, never replacing one */
const LPM_CONFIG = `return {
	luau = {
		aliases = {
			lpm = "./.lpm",
		},
	},
}`
const MERGE_CONFIG = 'Add the lpm alias under luau.aliases in .config.luau (merge it into an existing file; do not overwrite one)'

export const LUAU_PACKAGES: LuauEntry[] = [
	{
		kind: 'luau',
		slug: 'archivist',
		name: 'Archivist',
		aliases: ['@lpm/archivist', 'archivist'],
		summary: 'Structured logging for Luau: each call makes a record that sinks send to the console, a file or your own callback.',
		category: 'logging',
		tags: ['logging', 'structured logs', 'sinks'],
		runtimes: [{ id: 'lute' }, { id: 'roblox' }],
		version: 'v0.3.1',
		license: 'MIT',
		source: { owner: 'flipbook-labs', repo: 'archivist', ref: 'main' },
		install: {
			docsUrl: 'https://github.com/flipbook-labs/archivist#install',
			docsLabel: 'Archivist README: Install',
			steps: [
				{
					title: 'Add it to the dependencies table in pkg.luau',
					language: 'luau',
					code: `["archivist"] = {
	rev = "v0.3.1",
	sourceKind = "github",
	source = "https://github.com/flipbook-labs/archivist",
},`,
					origin: 'upstream',
				},
				{ title: 'Install it into the project', language: 'sh', code: 'lute pkg install --vendor', origin: 'upstream' },
				{ title: MERGE_CONFIG, language: 'luau', code: LPM_CONFIG, origin: 'checked' },
			],
			requireLine: 'local Archivist = require("@lpm/archivist@v0.3.1")',
			requirements: ['Lute 1.0.1-nightly.20261117 or newer'],
		},
		verified: { runtime: LUTE_NIGHTLY, platform: 'Windows', date: CHECKED, what: 'v0.3.1 installed with lute pkg install --vendor and loaded through the lpm alias.' },
		examples: [
			{
				title: 'A logger on Lute',
				language: 'luau',
				code: `local Archivist = require("@lpm/archivist@v0.3.1")

local logger = Archivist.createLogger("MyModule")
logger.info("loaded", 3, "stories") -- [info] loaded 3 stories

local request = logger.child("requests", { requestId = "abc123" })
request.info("handling request")`,
			},
		],
		notes: ['Pre-release: the upstream says its API may change before v1.', 'File sinks are Lute only; on Roblox they error.'],
		checked: CHECKED,
	},
	{
		kind: 'luau',
		slug: 'lute-dotenv',
		name: 'lute-dotenv',
		aliases: ['@dotenv', 'dotenv'],
		summary: 'Parse .env files, load them from disk, apply them to process.env and serialize them back to text.',
		category: 'config',
		tags: ['dotenv', 'env', 'config', 'environment'],
		runtimes: [{ id: 'lute' }],
		version: 'v0.1.2',
		license: 'MIT',
		source: { owner: 'erlcx', repo: 'lute-dotenv', ref: 'main' },
		install: {
			docsUrl: 'https://github.com/erlcx/lute-dotenv#install',
			docsLabel: 'lute-dotenv README: Install (the older loom.config.luau recipe)',
			sourceUrl: 'https://github.com/erlcx/lute-dotenv/tree/v0.1.2',
			sourceLabel: 'lute-dotenv at v0.1.2',
			note: 'The upstream README documents a loom.config.luau dependency and lute pkg install. On current Lute that fails, because it expects pkg.luau. The steps below clone the tag instead and were run on a current Lute.',
			steps: [
				{ title: 'Clone the tag into the project', language: 'sh', code: 'git clone --depth 1 --branch v0.1.2 https://github.com/erlcx/lute-dotenv.git lute-dotenv', origin: 'checked' },
			],
			requireLine: 'local dotenv = require("./lute-dotenv/src")',
			requirements: [],
		},
		verified: { runtime: LUTE_NIGHTLY, platform: 'Windows', date: CHECKED, what: 'the v0.1.2 clone was required and dotenv.parse("CATALOGUE_OK=yes") returned the key CATALOGUE_OK with the value yes.' },
		examples: [
			{
				title: 'Load .env into process.env (the upstream’s example, with the require line checked above)',
				language: 'luau',
				code: `local dotenv = require("./lute-dotenv/src")
local process = require("@std/process")

dotenv.config()
print(process.env.YOUR_ENV_VAR)`,
			},
		],
		notes: ['config() reads .env from the current working directory by default; parse, load, apply and serialize are there for finer control.', 'The README below still shows the upstream’s older install; use the steps above on a current Lute.'],
		checked: CHECKED,
	},
	{
		kind: 'luau',
		slug: 'lynx',
		name: 'Lynx',
		aliases: ['@lynx/lynx', 'lynx'],
		summary: 'A simple, fast web framework for Luau with a Hono-like API: routes, a radix-tree router and middleware.',
		category: 'web',
		tags: ['web', 'http', 'routing', 'middleware', 'framework'],
		runtimes: [{ id: 'lute' }, { id: 'lune' }],
		version: null,
		license: 'MIT',
		source: { owner: 'Nicell', repo: 'lynx', ref: 'main' },
		install: {
			docsUrl: 'https://lynx.luau.page/getting-started/#installation',
			docsLabel: 'Lynx documentation: Installation',
			steps: [
				{ title: 'Add the repository as a submodule', language: 'sh', code: 'git submodule add https://github.com/Nicell/lynx.git lynx', origin: 'upstream' },
				{
					title: 'Point the lynx alias at it in .luaurc (the documented way)…',
					language: 'json',
					code: `{
	"aliases": {
		"lynx": "./lynx/src"
	}
}`,
					origin: 'upstream',
				},
				{
					title: '…or, as an alternative and not both, under luau.aliases in .config.luau (merge it into an existing file)',
					language: 'luau',
					code: `return {
	luau = {
		aliases = {
			lynx = "./lynx/src",
		},
	},
}`,
					origin: 'checked',
				},
			],
			requireLine: 'local Lynx = require("@lynx/lynx")',
			requirements: [],
		},
		verified: { runtime: LUTE_NIGHTLY, platform: 'Windows', date: CHECKED, what: 'at commit a35d21b, route registration ran with the alias set in either file.' },
		examples: [
			{
				title: 'A route and a server',
				language: 'luau',
				code: `local Lynx = require("@lynx/lynx")

local app = Lynx.new()

app:get("/", function(c)
	return c:text("Hello, Lynx!")
end)

app:serve()`,
			},
		],
		notes: ['No tagged release: it is installed from the repository’s default branch, so pin the submodule to a commit you have read (the check above was at a35d21b).'],
		checked: CHECKED,
	},
	{
		kind: 'luau',
		slug: 'flipbook-batteries',
		name: 'FlipbookBatteries',
		aliases: ['@lpm/flipbook-batteries', 'flipbook-batteries', 'batteries'],
		summary: 'Run programs, work with files and folders, load .env files, log and time code.',
		category: 'utilities',
		tags: ['utilities', 'filesystem', 'process', 'env', 'logging', 'timing'],
		runtimes: [{ id: 'lute' }],
		version: 'v0.14.0',
		license: 'MIT',
		source: { owner: 'flipbook-labs', repo: 'flipbook-batteries', ref: 'main' },
		install: {
			docsUrl: 'https://github.com/flipbook-labs/flipbook-batteries#install',
			docsLabel: 'FlipbookBatteries README: Install',
			steps: [
				{
					title: 'Add it to the dependencies table in pkg.luau',
					language: 'luau',
					code: `["flipbook-batteries"] = {
	rev = "v0.14.0",
	sourceKind = "github",
	source = "https://github.com/flipbook-labs/flipbook-batteries",
},`,
					origin: 'upstream',
				},
				{ title: 'Install it into the project', language: 'sh', code: 'lute pkg install --vendor', origin: 'upstream' },
				{ title: MERGE_CONFIG, language: 'luau', code: LPM_CONFIG, origin: 'checked' },
			],
			requireLine: 'local FlipbookBatteries = require("@lpm/flipbook-batteries@v0.14.0")',
			requirements: ['Lute 1.0.1-nightly.20261117 or newer'],
		},
		verified: { runtime: LUTE_NIGHTLY, platform: 'Windows', date: CHECKED, what: 'v0.14.0 installed with lute pkg install --vendor and loaded through the lpm alias.' },
		examples: [
			{
				title: 'Log, then run a program',
				language: 'luau',
				code: `local FlipbookBatteries = require("@lpm/flipbook-batteries@v0.14.0")

local createLogger = FlipbookBatteries.createLogger
local run = FlipbookBatteries.run

local log = createLogger("format")

log.info("Checking formatting")
run("stylua", { "--check", "src" })`,
			},
		],
		notes: ['A library of modules you require from a Lute script, not a standalone program.', 'mkdir and rmdir are deprecated upstream: use createDirectory and removeDirectory from Lute’s @std/fs.'],
		checked: CHECKED,
	},
	{
		kind: 'luau',
		slug: 'rc',
		name: 'rc',
		aliases: ['neoc-rc', '@rc', '@rc/simd', 'rc'],
		summary: 'App configuration merged from defaults, config files, environment variables and command-line flags, reading JSON and INI, the way Node’s rc does.',
		category: 'config',
		tags: ['rc', 'config', 'env', 'ini', 'json', 'arguments'],
		runtimes: [{ id: 'lute' }, { id: 'neoc' }],
		version: null,
		commit: '7c95ac434aea60690c2df17f87e2737b513eba48',
		license: 'MIT',
		source: { owner: 'flying-dice', repo: 'neoc-rc', ref: 'main' },
		verified: {
			runtime: 'neoc v0.3.2 and ' + LUTE_NIGHTLY,
			platform: 'Windows',
			date: CHECKED,
			what: 'this archive, unpacked as above with the README example, printed 9000, configured and @std/json, including a JSON config file that overrode a default and kept the other nested defaults.',
		},
		install: {
			docsUrl: 'https://github.com/flying-dice/neoc-rc/blob/7c95ac434aea60690c2df17f87e2737b513eba48/README.md#installing',
			docsLabel: 'neoc-rc README at the pinned commit: Installing',
			sourceUrl: 'https://github.com/flying-dice/neoc-rc/tree/7c95ac434aea60690c2df17f87e2737b513eba48',
			sourceLabel: 'neoc-rc at 7c95ac4',
			note: 'The upstream has no tag yet (its README describes a future v0.1.0), so this pins a commit of main by its full SHA. The steps below unpack that commit’s source archive, which leaves out the repository’s development .luaurc. The upstream README’s own recipe, Loom with a loom.config.luau, is at the first link; a newer Lute that expects pkg.luau may not read it.',
			steps: [
				{
					title: 'Download the pinned source archive (curl.exe on Windows)',
					language: 'sh',
					code: 'curl -fsSL https://codeload.github.com/flying-dice/neoc-rc/tar.gz/7c95ac434aea60690c2df17f87e2737b513eba48 -o rc.tar.gz',
					origin: 'checked',
				},
				{
					title: 'Unpack it into vendor/rc',
					language: 'sh',
					code: `mkdir -p vendor/rc
tar -xf rc.tar.gz --strip-components=1 -C vendor/rc`,
					origin: 'checked',
				},
				{
					title: 'Merge the rc alias into .luaurc (add it to an existing file’s aliases; do not replace the file)',
					language: 'json',
					code: '{ "aliases": { "rc": "./vendor/rc" } }',
					origin: 'checked',
				},
				{
					title: 'Run it: Lute grants nothing, neoc needs these three grants',
					language: 'sh',
					code: `lute run main.luau
neoc run --allow @lute/fs,@lute/process,@lute/system main.luau`,
					origin: 'upstream',
				},
			],
			requireLine: 'local rc = require("@rc")',
			requirements: ['curl and tar'],
			optional: {
				title: '@rc/simd on neoc',
				text: 'require("@rc/simd") reads JSON with simd_json instead, a native module, so it also needs simd_json’s library for your machine, its alias and its grant. The upstream README has the steps.',
				url: 'https://github.com/flying-dice/neoc-rc/blob/7c95ac434aea60690c2df17f87e2737b513eba48/README.md#rcsimd-on-neoc',
				label: 'neoc-rc README: @rc/simd on neoc',
			},
		},
		examples: [
			{
				title: 'Defaults, files, environment and flags in one table',
				language: 'luau',
				code: `local rc = require("@rc")

local conf = rc("myapp", {
	port = 8080,
	db = { host = "localhost" },
})
print(conf.port, conf.db.host)`,
			},
		],
		notes: [
			'No tagged release yet: this page pins a commit of main, and the upstream README’s v0.1.0 is not released.',
			'Also run on WSL with neoc v0.3.3 (same values), where @rc/simd with simd_json v0.1.0’s checksum-verified library gave the same values with the simd_json decoder.',
			'Later sources win and tables merge key by key: defaults, then config files, then $myapp_config and --config, then myapp_ environment variables, then command-line arguments. A file is JSON when it starts with {, INI otherwise.',
		],
		checked: CHECKED,
	},
]

export const LUAU_BY_SLUG = new Map(LUAU_PACKAGES.map((p) => [p.slug, p]))

export function findLuau(slug: string): LuauEntry | undefined {
	return LUAU_BY_SLUG.get(slug)
}

export function luauCategoryOf(id: LuauCategoryId): LuauCategory {
	return LUAU_CATEGORIES.find((c) => c.id === id) ?? LUAU_CATEGORIES[0]!
}

export const hasRuntime = (entry: LuauEntry, id: RuntimeId): boolean => entry.runtimes.some((r) => r.id === id)

/** the upstream repository on GitHub, built from the curated owner and name only */
export const luauRepoUrl = (entry: LuauEntry): string => `https://github.com/${entry.source.owner}/${entry.source.repo}`

/** the pinned commit's page; null when the entry pins none */
export const luauCommitUrl = (entry: LuauEntry): string | null => (entry.commit ? `${luauRepoUrl(entry)}/commit/${entry.commit}` : null)

/** the release page of a tagged entry; null for one with no release */
export function luauReleaseUrl(entry: LuauEntry): string | null {
	return entry.version ? `${luauRepoUrl(entry)}/releases/tag/${entry.version}` : null
}

/** Lower-cased haystack for the search: names, require aliases, runtimes, category, tags, repository identity. */
export function luauSearchIndex(p: LuauEntry): string {
	return [
		p.name,
		p.slug,
		...p.aliases,
		p.summary,
		luauCategoryOf(p.category).name,
		p.category,
		...p.tags,
		...p.runtimes.map((r) => RUNTIMES[r.id].name),
		`${p.source.owner}/${p.source.repo}`,
	]
		.join(' ')
		.toLowerCase()
}
