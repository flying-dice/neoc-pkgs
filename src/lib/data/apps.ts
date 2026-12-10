/**
 * The curated neocloud app catalogue.
 *
 * One entry per public app repository under `flying-dice/neocloud-*` (the app template is not an app and is not
 * listed). The facts here come from each repository's `app/neocloud.json` manifest and its README, as read on
 * 10 December 2026; the volatile half (which release a visitor can install) is synced at build time, see
 * `$lib/app-releases` and `scripts/sync-app-releases.ts`. Each README is synced like the native modules' (`$lib/readme`).
 *
 * The slug is the repository name without `neocloud-`. It is also the stem of the release archive, which a
 * release publishes as `<slug>-<version>.tar.gz`, so the console's asset pattern is `<slug>-*.tar.gz`.
 *
 * Plain data and plain imports only: the sync scripts load this file under Bun without the `$lib` alias.
 */

import { OWNER } from './packages.ts'

export type AppCategoryId = 'platform' | 'productivity' | 'agents' | 'operations'

export interface AppCategory {
	id: AppCategoryId
	name: string
	blurb: string
}

export const APP_CATEGORIES: AppCategory[] = [
	{ id: 'productivity', name: 'Productivity', blurb: 'Tasks, notes, projects and a calculator.' },
	{ id: 'agents', name: 'Agents & skills', blurb: 'Register remote agents and keep the skills they read.' },
	{ id: 'operations', name: 'Operations', blurb: 'The machine and its services: containers, DNS, credentials, processes, logs and a terminal.' },
	{ id: 'platform', name: 'Platform', blurb: 'The desktop that hosts apps, and static hosting.' },
]

export function appCategoryOf(id: AppCategoryId): AppCategory {
	return APP_CATEGORIES.find((category) => category.id === id)!
}

/** the Lucide icon each app uses, resolved in `$lib/components/site/icons.ts` */
export type AppIconId =
	| 'layout-grid'
	| 'bot'
	| 'calculator'
	| 'container'
	| 'network'
	| 'key-round'
	| 'notebook-pen'
	| 'notebook'
	| 'panels-top-left'
	| 'cpu'
	| 'kanban'
	| 'server-cog'
	| 'wand-sparkles'
	| 'activity'
	| 'terminal'
	| 'list-checks'

/** where the approved design previews are published: one directory of a pinned commit, never a branch */
export const DESIGN_REPO = 'neocloud-apps'
export const DESIGN_COMMIT = 'bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2'
export const DESIGN_DIR = 'design/2026-12-03-migration-review'
export const DESIGN_APPROVED = '3 December 2026'

/** One approved design picture (an iPhone and an iPad side by side), copied to `public/app-previews/<file>`. */
export interface AppPreview {
	/** the local file under `public/app-previews/` */
	file: string
	/** the exact filename in the pinned source directory, as its README links it */
	source: string
	/** SHA-256 of the file; the same bytes as the pinned source */
	sha256: string
}

/** what `app/neocloud.json` on the default branch declares; the release's own manifest is what the console asks you to approve */
export interface AppCapabilities {
	apis: string[]
	resources: string[]
	/** operations shared with other apps: `{ name, with }` */
	shares: { name: string; with: string }[]
}

export interface AppEntry {
	slug: string
	/** the GitHub repository under `flying-dice` */
	repo: string
	name: string
	summary: string
	category: AppCategoryId
	icon: AppIconId
	tags: string[]
	/** a stage that no release can contradict by itself; only `planned` exists: Pages is a scaffold, not a product */
	stage?: 'planned'
	/** what the README says the app does, in order */
	highlights: string[]
	/** what to read before installing: genuine limits and setup, taken from the README */
	notes: string[]
	capabilities: AppCapabilities | null
	preview: AppPreview | null
}

const REGISTRY = 'kv://apps/registry'
const HTTP = 'neocloud:http'
const SQL = 'neocloud:sql'

function preview(file: string, source: string, sha256: string): AppPreview {
	return { file, source, sha256 }
}

export const APPS: AppEntry[] = [
	{
		slug: 'todos',
		repo: 'neocloud-todos',
		name: 'Todos',
		summary: 'Keep track of your todos with smart lists and lists of your own.',
		category: 'productivity',
		icon: 'list-checks',
		tags: ['tasks', 'lists', 'agents', 'postgres'],
		highlights: [
			'Smart lists, plus lists of your own.',
			'Tasks live in the app’s own Postgres schema.',
			'Shares three scoped operations with the Agents app: list, add and complete a todo.',
		],
		notes: ['Accept the capabilities declared in the manifest when you install it.'],
		capabilities: {
			apis: [HTTP, SQL, 'lib:unicode'],
			resources: [REGISTRY],
			shares: [
				{ name: 'tools_list_todos', with: 'agents' },
				{ name: 'tools_add_todo', with: 'agents' },
				{ name: 'tools_complete_todo', with: 'agents' },
			],
		},
		preview: preview('todos.png', '01-todos.png', '482b339b26616fd52a60f0f7d866c97372c13fbb70c5a61808d86f8218978c42'),
	},
	{
		slug: 'notes',
		repo: 'neocloud-notes',
		name: 'Notes',
		summary: 'An iPad-style notes app: a Framework7 window, with notes in the app’s own Postgres schema.',
		category: 'productivity',
		icon: 'notebook',
		tags: ['notes', 'folders', 'search', 'framework7', 'postgres'],
		highlights: [
			'Folders, pinned notes and search.',
			'Notes are stored in the app’s own Postgres schema.',
			'Registers with the neocloud desktop when it is there, and runs on its own when it is not.',
		],
		notes: ['Needs a neocloud build with support for resource URIs. Accept the declared modules when you install the first release.'],
		capabilities: { apis: [HTTP, SQL, 'lib:json', 'lib:unicode'], resources: [REGISTRY], shares: [] },
		preview: preview('notes.png', '02-notes.png', '1e59ed2350d6b2560b486266a40e36ce34c6ff95c0993ac98e02d2368f2c9aab'),
	},
	{
		slug: 'calculator',
		repo: 'neocloud-calculator',
		name: 'Calculator',
		summary: 'Everyday arithmetic on a keypad and keyboard, and a calculate operation for agents.',
		category: 'productivity',
		icon: 'calculator',
		tags: ['arithmetic', 'keypad', 'agents', 'framework7'],
		highlights: [
			'An iOS-style keypad (Framework7) with keyboard input.',
			'One stateless calculate operation, which agents can call too, so the keypad and an agent always give the same answer.',
			'A failed calculation answers with a code: divide by zero, invalid expression or too large.',
			'Registers with the neocloud desktop when it is there.',
		],
		notes: ['Needs a neocloud build with support for resource URIs. Accept the declared modules when you install the first release.'],
		capabilities: { apis: [HTTP], resources: [REGISTRY], shares: [] },
		preview: preview('calculator.png', '03-calculator.png', 'b95da9058fd138e10c537ee75dc4ee582e8f9c30c74af5ede5ba94c70811419e'),
	},
	{
		slug: 'notebooks',
		repo: 'neocloud-notebooks',
		name: 'Notebooks',
		summary: 'Read and write Markdown notes with links, backlinks and tags.',
		category: 'productivity',
		icon: 'notebook-pen',
		tags: ['markdown', 'notes', 'backlinks', 'tags', 'agents', 'postgres'],
		highlights: [
			'Markdown notes kept in separate libraries.',
			'Follow wiki links, browse tags and backlinks, and tick tasks.',
			'The writer autosaves, and keeps a draft if saving fails or an outside change conflicts.',
			'Four agent routes; contents live in the app’s own Postgres schema.',
		],
		notes: [
			'A prerelease: complete assistive-technology and touch verification, and the whole failure-recovery matrix, remain to be done.',
		],
		capabilities: { apis: [HTTP, SQL, 'lib:json', 'lib:unicode'], resources: [REGISTRY], shares: [] },
		preview: preview('notebooks.png', '04-notebooks.png', 'b00e474e6b2acdd7e63836dca59bf7dccf39b3933ed5038b4ef8aa5262f7862e'),
	},
	{
		slug: 'projects',
		repo: 'neocloud-projects',
		name: 'Projects',
		summary: 'A project board, issue list, and pages in one workspace.',
		category: 'productivity',
		icon: 'kanban',
		tags: ['board', 'issues', 'pages', 'agents', 'framework7', 'postgres'],
		highlights: [
			'A status board, an issue list and a tree of pages in each project.',
			'Create and remove projects, create, edit and move issues, create and edit pages; six agent operations.',
			'Records live in the app’s own Postgres schema, and the browser assets ship in the release archive.',
		],
		notes: [
			'A prerelease, not yet accepted as full acceptance-criteria parity: touch dragging, VoiceOver and the complete failure-recovery and unsaved-editor journey remain to be verified, and the browser differs from native navigation chrome and spacing.',
		],
		capabilities: { apis: [HTTP, SQL, 'lib:unicode'], resources: [REGISTRY], shares: [] },
		preview: preview('projects.png', '05-projects.png', '7afef109d944c806fc26a1f803af63dd54cd25d562aef80cf40fcf664543a057'),
	},
	{
		slug: 'skills',
		repo: 'neocloud-skills',
		name: 'Skills',
		summary: 'Read, maintain, and share text skill bundles with agents.',
		category: 'agents',
		icon: 'wand-sparkles',
		tags: ['skills', 'markdown', 'tags', 'agents', 'yaml', 'postgres'],
		highlights: [
			'Text bundles of one protected SKILL.md and any number of other text files.',
			'Read Markdown or source, browse tags, and edit each file with an explicit save.',
			'The agent endpoints list and retrieve skill content, and do not modify it.',
			'Files live in PostgreSQL; Framework7 and Markdown-it are bundled in the release archive.',
		],
		notes: [
			'A prerelease: full assistive-technology, hardware-keyboard, touch and malformed-input checks remain open, and the browser chrome, spacing and tag styles diverge from UIKit.',
		],
		capabilities: { apis: [HTTP, SQL, 'lib:json', 'lib:unicode', 'vnd:serde_yaml'], resources: [REGISTRY], shares: [] },
		preview: preview('skills.png', '07-skills.png', '9a2ce9b41712febda7a44abf344f8fe58dcb646dcbec408446f589b4202e34cb'),
	},
	{
		slug: 'agents',
		repo: 'neocloud-agents',
		name: 'Agents',
		summary: 'Remote agent registrations. Chat and execution require an operator-approved provider.',
		category: 'agents',
		icon: 'bot',
		tags: ['agents', 'websocket', 'registry', 'postgres'],
		highlights: [
			'Register, browse, edit and remove the non-secret details of a remote WebSocket agent: a display name, a WebSocket URL without credentials, query or fragment, and an absolute work-folder reference.',
			'The window shows the real registry, and a disabled composer when no operator-approved provider exists.',
			'Registrations live in the app’s own Postgres schema.',
		],
		notes: [
			'This prerelease does not connect to the registered URL, launch programs or containers, keep agent tokens, start chats or invoke tools.',
			'Chat and execution need a provider you supply as the operator: an endpoint policy you own, caller identity and scoped approval handling.',
			'App routes use their own access code. Store the SHA-256 digest of a 256-bit code as the ADMIN_TOKEN_SHA256 secret, then load a new revision.',
		],
		capabilities: {
			apis: [HTTP, SQL, 'neocloud:env', 'lib:url', 'lib:unicode', 'lib:hash', 'lib:hex', 'lib:hmac'],
			resources: [REGISTRY],
			shares: [],
		},
		preview: preview('agents.png', '08-agents.png', '51979a657bb23cba1c45bdb1b98c602c407e344baa66c6d33b726c59393c49d3'),
	},
	{
		slug: 'containers',
		repo: 'neocloud-containers',
		name: 'Containers',
		summary: 'Manage Docker image recipes. Browsing containers and their logs needs a host provider.',
		category: 'operations',
		icon: 'container',
		tags: ['docker', 'images', 'recipes', 'logs', 'postgres'],
		highlights: [
			'Create, read, list, edit and remove image recipes in the app’s own Postgres schema, through neocloud SQL.',
			'Recipe names are unique across equivalent Docker tags.',
			'Removing a recipe does not touch any Docker image.',
		],
		notes: ['Browsing containers and their logs is the host-dependent product flow, and it requires a provider.'],
		capabilities: { apis: [HTTP, SQL], resources: [], shares: [] },
		preview: preview('containers.png', '09-containers.png', 'fe165983fcf655c3b2910fa7c6b89c23bda773ce590efcb1ed8b7e76bb4d577b'),
	},
	{
		slug: 'dns',
		repo: 'neocloud-dns',
		name: 'DNS',
		summary: 'DNS names and settings. The DNS server requires an operator-installed host adapter.',
		category: 'operations',
		icon: 'network',
		tags: ['dns', 'records', 'agents', 'postgres'],
		highlights: [
			'A durable list of DNS names and addresses, with port, upstream and query-logging preferences.',
			'Search records, see other addresses, and delete a record or undo the delete.',
			'A separately scoped agent access code can list, add and remove records.',
		],
		notes: [
			'This prerelease manages records and settings only. It cannot answer DNS questions, run or recreate a Docker DNS service, fetch its logs, or inspect image or host state.',
			'Server controls need an operator-installed adapter that applies revisions to a real DNS service and reports its status. App sandboxes get no raw sockets.',
			'App routes use their own access code, set as the SHA-256 digest in the ADMIN_TOKEN_SHA256 secret. An agent uses a different code, set as AGENT_TOKEN_SHA256.',
		],
		capabilities: {
			apis: [HTTP, SQL, 'neocloud:env', 'lib:hash', 'lib:hex', 'lib:hmac'],
			resources: [REGISTRY],
			shares: [],
		},
		preview: preview('dns.png', '12-dns.png', '48aba229170541c9b48bf2ba0b2b0eb0fc43f8f422214f4b1537664342242b0d'),
	},
	{
		slug: 'keychain',
		repo: 'neocloud-keychain',
		name: 'Keychain',
		summary: 'Host credential interface. A credential adapter and owner authorization are required.',
		category: 'operations',
		icon: 'key-round',
		tags: ['credentials', 'secrets', 'keyring', 'adapter'],
		highlights: [
			'An early Framework7 port of the Keychain window.',
			'It shows whether this neocloud node can reach a host credential service, and says so when it cannot.',
		],
		notes: [
			'This prerelease has no endpoint to list, add, reveal, copy or delete credentials. It does not read the host keyring, or substitute a database, app config or browser storage for it.',
			'That needs a narrowly scoped, operator-installed adapter that authenticates the owner, keeps secrets in the operating system credential store and authorizes each reveal or destructive operation, plus an isolated trusted browser origin and no-store responses.',
		],
		capabilities: { apis: [HTTP], resources: [REGISTRY], shares: [] },
		preview: preview('keychain.png', '14-keychain.png', '4af48829c00e7c88ec48ef99f523e39b6e11ea1c01b5ba7dec4effca79ff5777'),
	},
	{
		slug: 'telemetry',
		repo: 'neocloud-telemetry',
		name: 'Telemetry',
		summary: 'Read app logs and inspect neocloud activity.',
		category: 'operations',
		icon: 'activity',
		tags: ['logs', 'activity', 'observability'],
		highlights: [
			'Reads app logs from the authenticated same-origin operator API, with read-only requests.',
			'Search or narrow the loaded logs by writer and level, inspect one and copy its details.',
			'The browser keeps at most 300 loaded records; the app keeps no log copies.',
		],
		notes: [
			'Timelines, span detail, probes and the jump from a log to a trace need a trace-reading API that the current control API does not offer. Those features remain outstanding (NEOC-613).',
		],
		capabilities: { apis: [HTTP], resources: [REGISTRY], shares: [] },
		preview: preview('telemetry.png', '15-telemetry.png', '5b4dfc7b6fa6c859cf7f687397819d38fde4789ac1590f287425cf2bbd9da256'),
	},
	{
		slug: 'processes',
		repo: 'neocloud-processes',
		name: 'Processes',
		summary: 'Inspect the processes and resource use of the attached machine. Needs a host provider.',
		category: 'operations',
		icon: 'cpu',
		tags: ['processes', 'resources', 'machine', 'provider'],
		highlights: [
			'The Processes and This Machine views show an explicit missing-provider state, and a retry.',
			'There are no synthetic readings, exposed agent operations or termination controls while measurements are unavailable.',
		],
		notes: ['The host-dependent product flow requires a provider.'],
		capabilities: { apis: [HTTP], resources: [], shares: [] },
		preview: preview('processes.png', '10-processes.png', '35139095d94d948445e597c00b13a1d94cbcc369045a57520b2219978aacad01'),
	},
	{
		slug: 'services',
		repo: 'neocloud-services',
		name: 'Services',
		summary: 'Inspect and manage the attached machine’s background services. Needs a host provider.',
		category: 'operations',
		icon: 'server-cog',
		tags: ['services', 'service manager', 'machine', 'provider'],
		highlights: [
			'An explicit No Service Manager screen tells a missing provider apart from a machine with zero services.',
			'Registration stays unavailable, and you can retry.',
		],
		notes: ['The host-dependent product flow requires a provider.'],
		capabilities: { apis: [HTTP], resources: [], shares: [] },
		preview: preview('services.png', '13-services.png', '4a4db85930783325f5d5997534e391f2dc4427ad9e433c64c33434c1865ffb45'),
	},
	{
		slug: 'terminal',
		repo: 'neocloud-terminal',
		name: 'Terminal',
		summary: 'Open a terminal session on the attached machine. Needs a host provider.',
		category: 'operations',
		icon: 'terminal',
		tags: ['terminal', 'shell', 'machine', 'provider'],
		highlights: [
			'The dark terminal canvas stays empty while a session provider is missing; the status bar says why and offers a retry.',
			'It accepts no input before a shell is available.',
		],
		notes: ['The host-dependent product flow requires a provider.'],
		capabilities: { apis: [HTTP], resources: [], shares: [] },
		preview: preview('terminal.png', '11-terminal.png', '1a933b1aecea43b804de083a00b57ac0dd7b83c36b2b8eae33b9c107aabfc676'),
	},
	{
		slug: 'apps',
		repo: 'neocloud-apps',
		name: 'Apps Desktop',
		summary: 'The neocloud desktop: every app that registers itself, in windows, iPadOS Stage Manager style.',
		category: 'platform',
		icon: 'layout-grid',
		tags: ['desktop', 'windows', 'launcher', 'registry', 'framework7'],
		highlights: [
			'A Home Screen of the registered apps as icons, with a search bar (Cmd/Ctrl+K from anywhere).',
			'Windows float, go full screen or take half the screen. Drag one by its bar to an edge or corner to snap it, with a preview of where it will go.',
			'The home bar returns to the Home Screen, the windows stay loaded, and the layout is kept in the browser across reloads.',
			'Compact screens show one app at a time, full screen.',
			'An app appears on the desktop when its manifest allows kv://apps/registry and it writes an entry under its own name; deleting the entry removes its icon.',
		],
		notes: ['Needs a neocloud build with support for resource URIs. Accept the declared modules when you install the first release.'],
		capabilities: { apis: [HTTP], resources: [REGISTRY], shares: [] },
		preview: null,
	},
	{
		slug: 'pages',
		repo: 'neocloud-pages',
		name: 'Pages',
		summary: 'Planned: serve folders of static files through a managed HTTP server. Not yet a product.',
		category: 'platform',
		icon: 'panels-top-left',
		stage: 'planned',
		tags: ['static', 'hosting', 'http', 'planned'],
		highlights: [
			'Designed to serve folders of static files through a managed HTTP server.',
			'The repository holds the requirements and the approved iPhone and iPad designs. The inherited starter source is a template scaffold, and its CI checks the requirements and packages no release.',
		],
		notes: [
			'Deployment and a product release wait for a capability an operator must install: checking and read-only serving of an approved host folder, publishing the site’s port and hostname and restarting the managed server, reporting served sites, health and logs, and using Docker through operator-managed credentials.',
			'Stock neocloud has no filesystem access, raw sockets, processes or Docker in its app sandbox, and an app archive cannot carry the separately installed, separately granted native module this needs.',
		],
		capabilities: null,
		preview: preview('pages.png', '06-pages.png', '7ebb04080e6df019964d06a2d986f60063c4b89dac559f1b7928864417a0f601'),
	},
]

export function findApp(slug: string): AppEntry | undefined {
	return APPS.find((app) => app.slug === slug)
}

/** the repository on GitHub */
export function appRepoUrl(app: AppEntry): string {
	return `https://github.com/${OWNER}/${app.repo}`
}

/** the console's asset pattern for this app's archives */
export function assetPattern(app: AppEntry): string {
	return `${app.slug}-*.tar.gz`
}

/** the preview picture as served by this site, only ever requested on that app's own page */
export function previewUrl(preview: AppPreview): string {
	return `/app-previews/${preview.file}`
}

/** the same picture in the pinned commit, for attribution */
export function previewSourceUrl(preview: AppPreview): string {
	return `https://github.com/${OWNER}/${DESIGN_REPO}/blob/${DESIGN_COMMIT}/${DESIGN_DIR}/${preview.source}`
}

/** the pinned directory's README, which matches each picture to its app */
export function previewDirectoryUrl(): string {
	return `https://github.com/${OWNER}/${DESIGN_REPO}/blob/${DESIGN_COMMIT}/${DESIGN_DIR}/README.md`
}

/** the neocloud console manual's own section on installing apps from release archives */
export const CONSOLE_MANUAL_URL = 'https://github.com/flying-dice/neoc/blob/main/crates/neocloud/README.md#the-catalog-apps-from-release-archives'

export function appSearchIndex(app: AppEntry, extra: string[] = []): string {
	return [app.name, app.slug, app.repo, app.summary, app.category, appCategoryOf(app.category).name, ...app.tags, ...extra]
		.join(' ')
		.toLowerCase()
}
