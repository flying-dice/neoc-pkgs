/**
 * The curated catalogue.
 *
 * This is deliberately hand-written: a package appears here when someone has
 * read its README and decided it belongs. Stars and the latest release are
 * fetched live from GitHub, see `$lib/github`. Release health (CI, tested
 * runtime) is verified JSON synced at build time, see `$lib/health`. Each README is
 * synced at build time from the default branch and rendered on the package page,
 * see `$lib/readme`.
 */

export const OWNER = 'flying-dice'

export type CategoryId =
	| 'serialization'
	| 'databases'
	| 'networking'
	| 'system'
	| 'containers'
	| 'agents'

export interface Category {
	id: CategoryId
	name: string
	blurb: string
	/** lucide icon name, resolved in `$lib/components/site/icons.ts` */
	icon: string
}

export const CATEGORIES: Category[] = [
	{
		id: 'serialization',
		name: 'Data & format',
		blurb: 'JSON, YAML, TOML and XML text in and out, plus schema validation.',
		icon: 'braces',
	},
	{
		id: 'databases',
		name: 'Databases',
		blurb: 'SQLite over bundled libsqlite3, MySQL and PostgreSQL over sqlx.',
		icon: 'database',
	},
	{
		id: 'networking',
		name: 'Networking & cloud',
		blurb: 'An HTTP client and AWS Signature Version 4 signed requests.',
		icon: 'globe',
	},
	{
		id: 'system',
		name: 'System & process',
		blurb: 'The machine, its processes, its service manager, its credential store.',
		icon: 'cpu',
	},
	{
		id: 'containers',
		name: 'Containers',
		blurb: 'The Docker Engine API and disposable backing services for tests.',
		icon: 'container',
	},
	{
		id: 'agents',
		name: 'Agents',
		blurb: 'The Agent Client Protocol, for talking to an agent over its streams.',
		icon: 'bot',
	},
]

/** Where a release archive can be built and run. Windows is not a target; Intel Macs are not a supported native target (neoc decision 039). */
export type TargetId = 'linux-x64' | 'linux-arm64' | 'macos-arm64' | 'macos-x64'

export interface Target {
	id: TargetId
	label: string
	os: string
	arch: string
	/** Rust target triple, and the extension the archive holds */
	triple: string
	ext: string
	/** The name `neoc install --target` accepts for this target; `null` where neoc install never offers it. */
	target: string | null
}

export const TARGETS: Target[] = [
	{ id: 'linux-x64', label: 'Linux x86-64', os: 'linux', arch: 'x86_64', triple: 'x86_64-unknown-linux-gnu', ext: 'so', target: 'linux_x64' },
	{ id: 'linux-arm64', label: 'Linux arm64', os: 'linux', arch: 'aarch64', triple: 'aarch64-unknown-linux-gnu', ext: 'so', target: 'linux_arm64' },
	{ id: 'macos-arm64', label: 'macOS arm64', os: 'macos', arch: 'arm64', triple: 'aarch64-apple-darwin', ext: 'dylib', target: 'macos_arm64' },
	// Historical Intel Mac assets stay valid in the catalogue; neoc install never offers them.
	{ id: 'macos-x64', label: 'macOS x86-64', os: 'macos', arch: 'x86_64', triple: 'x86_64-apple-darwin', ext: 'dylib', target: null },
]

export interface PackageEntry {
	/** a native module; the source Luau packages in `./luau.ts` are `kind: 'luau'` */
	kind?: 'native'
	/** The Luau library name: what you require and what you grant. `@serde_json`. */
	library: string
	/** The GitHub repository it is pulled from. */
	repo: string
	/** Short display name, same as `library` but without the `@`. */
	name: string
	/** One line of what it is, in the README's own words where possible. */
	summary: string
	category: CategoryId
	tags: string[]
	/** The Rust crate it wraps, when there is one. */
	upstream?: { name: string; url: string }
	/**
	 * The source SDK: the neoc version the default branch builds against. Not the
	 * runtime a published release was tested on; that is the release's own health
	 * report (`testedNeoc`), and may be older.
	 */
	neoc: string
	license: string
	targets: TargetId[]
	/** Highest version with a release archive; `null` until the first tag. */
	releasedVersion: string | null
	/** Curated to the front page. */
	featured?: boolean
	/** A short Luau snippet, taken from the package's own README. */
	example: string
	/** The headline functions, in the order a reader meets them. */
	api: string[]
	/** Notes worth reading before installing: what differs, what blocks. */
	notes: string[]
}

export const PACKAGES: PackageEntry[] = [
	{
		library: 'serde_json',
		name: 'serde_json',
		repo: 'neoc-vnd-serde-json',
		summary:
			'JSON text in and out over the serde_json crate. Plain Luau tables both ways, typed errors, no linked crate.',
		category: 'serialization',
		tags: ['json', 'serde', 'parsing', 'text'],
		upstream: { name: 'serde_json', url: 'https://crates.io/crates/serde_json' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		featured: true,
		example: `local serde_json = require("@serde_json")
local doc = assert(serde_json.from_str('{"name":"ada","tags":["a","b"],"none":null}')) :: any
assert(doc.tags[2] == "b" and doc.none == serde_json.null)
print(serde_json.to_string({ name = "ada", tags = { "a", "b" } })) -- {"name":"ada","tags":["a","b"]}`,
		api: ['from_str(text)', 'from_reader(reader)', 'to_string(value)', 'to_string_pretty(value)', 'to_writer(value, writer)', 'null'],
		notes: [
			'A parsed document is plain Luau data: objects are tables, arrays are sequences, null is `serde_json.null`.',
			'Nesting is refused as `too_deep` past 127 levels, never overflowed; a table that contains itself is refused too.',
			'A native module cannot yield, so `from_reader` and `to_writer` call the reader or writer to completion.',
		],
	},
	{
		library: 'simd_json',
		name: 'simd_json',
		repo: 'neoc-vnd-simd-json',
		summary: 'JSON parsing over the simd-json crate: the fastest JSON decode in the catalogue.',
		category: 'serialization',
		tags: ['json', 'simd', 'fast', 'parsing'],
		upstream: { name: 'simd-json', url: 'https://github.com/simd-lite/simd-json' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: '0.1.0',
		featured: true,
		example: `local json = require("@simd_json")
local doc = assert(json.decode('{"name":"ada","tags":["a","b"],"none":null}'))
assert(doc.tags[2] == "b" and doc.none == json.null)
print((json.encode({ name = "ada", tags = { "a", "b" } }))) -- {"name":"ada","tags":["a","b"]}`,
		api: ['decode(text)', 'decode_reader(reader)', 'encode(value)', 'encode_pretty(value)', 'null'],
		notes: [
			'Has a v0.1.0 release archive, so it can be installed rather than built.',
			'A package that depends on it finds it through your project’s `.luaurc`, the same way as any other native library.',
		],
	},
	{
		library: 'serde_yaml',
		name: 'serde_yaml',
		repo: 'neoc-vnd-serde-yaml',
		summary: 'YAML text in and out over the serde_yaml crate, with the same typed errors as the JSON module.',
		category: 'serialization',
		tags: ['yaml', 'serde', 'config', 'parsing'],
		upstream: { name: 'serde_yaml', url: 'https://crates.io/crates/serde_yaml' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local serde_yaml = require("@serde_yaml")
local doc = assert(serde_yaml.decode_string("name: ada\\ntags: [a, b]\\nnone: null\\n")) :: any
assert(doc.tags[2] == "b" and doc.none == serde_yaml.null)
print(serde_yaml.encode({ name = "ada", tags = { "a", "b" } })) -- name: ada\\ntags:\\n- a\\n- b`,
		api: ['decode(reader)', 'decode_string(text)', 'encode(value)', 'encode_to(value, writer)', 'null'],
		notes: ['Decoding is benched against the same reference workload as the JSON module, in CI.'],
	},
	{
		library: 'toml',
		name: 'toml',
		repo: 'neoc-vnd-toml',
		summary: 'TOML for neoc: decode a document, or encode one back, over the toml crate.',
		category: 'serialization',
		tags: ['toml', 'config', 'parsing'],
		upstream: { name: 'toml', url: 'https://crates.io/crates/toml' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local toml = require("@toml")
local doc = assert(toml.decode_string('name = "ada"\\nports = [80, 443]'))
assert(doc.name == "ada" and doc.ports[2] == 443)
print(toml.encode({ name = "ada", ports = { 80, 443 } }))`,
		api: ['decode_string(text)', 'decode(reader)', 'encode(document)', 'encode_pretty(document)', 'encode_to(document, writer)', 'inf'],
		notes: ['TOML datetimes come back as text, the way the crate reads them.'],
	},
	{
		library: 'quick_xml',
		name: 'quick_xml',
		repo: 'neoc-vnd-quick-xml',
		summary: 'XML text in and out over the quick-xml crate: decode a document into a table, encode it back.',
		category: 'serialization',
		tags: ['xml', 'parsing', 'text'],
		upstream: { name: 'quick-xml', url: 'https://crates.io/crates/quick-xml' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local quick_xml = require("@quick_xml")
local doc = assert(quick_xml.decode_string('<user id="7"><name>ada</name><tag>a</tag><tag>b</tag></user>')) :: any
assert(doc["@id"] == "7" and doc.name == "ada" and doc.tag[2] == "b")
print(quick_xml.encode({ ["@id"] = "7", name = "ada" }, { root = "user" }))`,
		api: ['decode(reader)', 'decode_string(text)', 'encode(value, options?)', 'encode_to(value, writer, options?)'],
		notes: ['Attributes arrive as `@name` keys, repeated elements as a sequence.'],
	},
	{
		library: 'jsonschema',
		name: 'jsonschema',
		repo: 'neoc-vnd-jsonschema',
		summary: 'JSON Schema validation: compile a schema once, gate a value against it.',
		category: 'serialization',
		tags: ['json', 'schema', 'validation'],
		upstream: { name: 'jsonschema', url: 'https://crates.io/crates/jsonschema' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local jsonschema = require("@jsonschema")
local schema = assert(jsonschema.compile('{"type":"object","required":["name"],"properties":{"name":{"type":"string"}}}'))
assert(schema:is_valid({ name = "ada" }))
local ok, err = schema:validate({ name = 7 })
for _, v in err.violations do print(v.instance_path, v.keyword, v.reason) end`,
		api: ['compile(schema)', 'schema:is_valid(value)', 'schema:validate(value)'],
		notes: ['`is_valid` stops at the first violation; `validate` returns every violation it found.'],
	},
	{
		library: 'rusqlite',
		name: 'rusqlite',
		repo: 'neoc-vnd-rusqlite',
		summary: 'SQLite over rusqlite with its own bundled libsqlite3: no system SQLite is needed or used.',
		category: 'databases',
		tags: ['sqlite', 'database', 'sql', 'embedded'],
		upstream: { name: 'rusqlite', url: 'https://crates.io/crates/rusqlite' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local rusqlite = require("@rusqlite")
local db = assert(rusqlite.open(":memory:"))
db:execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
assert(db:execute("INSERT INTO users (name) VALUES (?)", "alice") == 1)
local rows = assert(db:query("SELECT id, name FROM users"))
db:close()`,
		api: ['open(path)', 'db:execute(sql, ...)', 'db:query(sql, ...)', 'db:query_one(sql, ...)', 'db:prepare(sql)', 'db:close()'],
		notes: [
			'Blocking: libsqlite3 is synchronous and a native module of neoc v0.3.2 cannot use mlua’s async, so every call blocks the script.',
			'Hot paths: prepare once and reuse the statement.',
		],
	},
	{
		library: 'sqlx_mysql',
		name: 'sqlx_mysql',
		repo: 'neoc-vnd-sqlx-mysql',
		summary: 'MySQL queries over sqlx’s pure-Rust driver.',
		category: 'databases',
		tags: ['mysql', 'database', 'sql'],
		upstream: { name: 'sqlx', url: 'https://github.com/launchbadge/sqlx' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local sqlx_mysql = require("@sqlx_mysql")
local db = assert(sqlx_mysql.open("mysql://root@127.0.0.1/test"))
db:execute("CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(64))")
db:execute("INSERT INTO users (id, name) VALUES (?, ?)", 1, "alice")
local rows = assert(db:query("SELECT id, name FROM users"))
db:close()`,
		api: ['open(url)', 'db:execute(sql, ...)', 'db:query(sql, ...)', 'db:prepare(sql)', 'db:close()'],
		notes: ['Pair it with `@testcontainers_modules` to get a scratch MySQL for a test run.'],
	},
	{
		library: 'sqlx_postgres',
		name: 'sqlx_postgres',
		repo: 'neoc-vnd-sqlx-postgres',
		summary: 'PostgreSQL queries over sqlx’s pure-Rust driver.',
		category: 'databases',
		tags: ['postgres', 'database', 'sql'],
		upstream: { name: 'sqlx', url: 'https://github.com/launchbadge/sqlx' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local sqlx_postgres = require("@sqlx_postgres")
local db = assert(sqlx_postgres.open("postgres://postgres@127.0.0.1/test"))
db:execute("CREATE TABLE users (id INT PRIMARY KEY, name TEXT)")
db:execute("INSERT INTO users (id, name) VALUES ($1, $2)", 1, "alice")
local rows = assert(db:query("SELECT id, name FROM users"))
db:close()`,
		api: ['open(url)', 'db:execute(sql, ...)', 'db:query(sql, ...)', 'db:prepare(sql)', 'db:close()'],
		notes: ['Placeholders follow the driver: `$1`, `$2`, not `?`.'],
	},
	{
		library: 'hyper',
		name: 'hyper',
		repo: 'neoc-vnd-hyper',
		summary: 'An HTTP client: the client half of the old linked `vnd:hyper`, blocking calls, typed errors.',
		category: 'networking',
		tags: ['http', 'client', 'network'],
		upstream: { name: 'hyper', url: 'https://crates.io/crates/hyper' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: '0.1.0',
		featured: true,
		example: `local hyper = require("@hyper")
local resp, err = hyper.get("http://127.0.0.1:8080/health", { timeout = 5 })
if resp == nil then
	print(err.kind, err.message) -- "connect", "timed_out", "too_large", ...
	return
end
print(resp.status, resp.headers["content-type"], resp.body, resp.url)`,
		api: ['get(url, options?)', 'request(options)', 'Response.status', 'Response.body', 'Error.kind'],
		notes: [
			'A grant is per app and has no allow-list of its own: a script holding `hyper` can reach any host the machine can.',
			'Pin the library by digest in a sealed app: `neoc build --sha256 linux_x64:native/hyper.so=<digest>`.',
		],
	},
	{
		library: 'aws',
		name: 'aws',
		repo: 'neoc-vnd-aws',
		summary: 'AWS Signature Version 4 signing and root-path JSON POSTs, sent with neoc’s HTTP client.',
		category: 'networking',
		tags: ['aws', 'sigv4', 'dynamodb', 'cloud'],
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: '0.1.1',
		example: `local aws = require("@aws")
local reply, status, text = aws.dynamodb_get_item({
	endpoint = "http://localstack:4566", region = "us-east-1",
	access_key = "test", secret_key = "test",
}, '{"TableName":"bench","Key":{"id":{"S":"one"}}}')
if not reply then error(tostring(status) .. " " .. tostring(text)) end
print(reply.Item.id.S)`,
		api: ['sign_json(config, service, target, body, timestamp)', 'request_json(config, service, target, body)', 'dynamodb_get_item(config, body)', 'error_of(caught)', 'null'],
		notes: ['A request is blocking: a native module cannot yield, so a call blocks the script until the response is complete.'],
	},
	{
		library: 'bollard',
		name: 'bollard',
		repo: 'neoc-vnd-bollard',
		summary: 'The Docker Engine API over the bollard crate: a local socket or a remote daemon.',
		category: 'containers',
		tags: ['docker', 'engine', 'containers'],
		upstream: { name: 'bollard', url: 'https://crates.io/crates/bollard' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local bollard = require("@bollard")
local docker = assert(bollard.connect()) -- or { host = "tcp://10.0.0.5:2375", timeout = 10 }
local blog, refused = docker:list_containers({
	all = true, filters = { label = { "com.docker.compose.project=blog" } },
})
if blog == nil then print(refused.kind) end -- "connect", "not_found", "timed_out", ...`,
		api: ['connect(options?)', 'docker:list_containers(options?)', 'Error.kind'],
		notes: ['Errors are typed: `connect`, `timed_out`, `not_found`, `conflict`, `api`, `bad_response`, `closed`, `too_large`, `other`.'],
	},
	{
		library: 'testcontainers_modules',
		name: 'testcontainers_modules',
		repo: 'neoc-vnd-testcontainers-modules',
		summary: 'Disposable backing services in Docker: `mysql()`, `postgres()` and `generic(spec)`, started and torn down by a script.',
		category: 'containers',
		tags: ['testing', 'docker', 'fixtures'],
		upstream: { name: 'testcontainers-modules', url: 'https://crates.io/crates/testcontainers-modules' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local testcontainers = require("@testcontainers_modules")
local mysql = assert(testcontainers.mysql())
print(mysql:url()) -- mysql://root@127.0.0.1:<port>/test
assert(mysql:stop())`,
		api: ['mysql()', 'postgres()', 'generic(spec)', 'container:url()', 'container:stop()'],
		notes: ['Waiting for a service to be ready is explicit: by stdout message, log message or health check.'],
	},
	{
		library: 'keyring',
		name: 'keyring',
		repo: 'neoc-vnd-keyring',
		summary: 'The operating system’s credential store: Keychain Services, the Credential Manager and the Secret Service behind one API.',
		category: 'system',
		tags: ['secrets', 'credentials', 'security'],
		upstream: { name: 'keyring', url: 'https://crates.io/crates/keyring-core' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local keyring = require("@keyring")
local store = assert(keyring.store())
local entry = assert(store:entry("example.com", "ada"))
assert(entry:set_password("correct horse battery staple"))
print(entry:get_password())
assert(entry:delete_credential())`,
		api: ['keyring.store()', 'store:entry(service, account)', 'entry:set_password(text)', 'entry:get_password()', 'entry:delete_credential()'],
		notes: ['No credential is an answer, not an error: `get_password` gives `nil, nil`.'],
	},
	{
		library: 'sysinfo',
		name: 'sysinfo',
		repo: 'neoc-vnd-sysinfo',
		summary: 'What the machine is doing — processor, memory, swap, disks, network, host — and the processes on it.',
		category: 'system',
		tags: ['metrics', 'processes', 'monitoring'],
		upstream: { name: 'sysinfo', url: 'https://crates.io/crates/sysinfo' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local sysinfo = require("@sysinfo")
local system = assert(sysinfo.system())
assert(system:refresh_processes())
print(system:cpu().usage)
local me = assert(system:process(1234))
print(me.name, me:cpu_usage(), me:memory())
assert(me:terminate()) -- asks; me:kill() is the forced stop`,
		api: ['sysinfo.system()', 'system:cpu()', 'system:memory()', 'system:disks()', 'system:network()', 'system:refresh_processes()', 'system:process(pid)', 'process:terminate()', 'process:kill()'],
		notes: ['A CPU load is measured between two refreshes, never guessed.'],
	},
	{
		library: 'service_manager',
		name: 'service_manager',
		repo: 'neoc-vnd-service-manager',
		summary: 'The operating system’s service manager: list, inspect, register, start, stop, restart, change and remove a service.',
		category: 'system',
		tags: ['systemd', 'launchd', 'services', 'windows'],
		upstream: { name: 'service-manager', url: 'https://crates.io/crates/service-manager' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local sm = require("@service_manager")
local manager = assert(sm.manager()) -- systemd, launchd or the Windows Service Control Manager
for _, service in assert(manager:list()) do print(service.label, service.state, service.autostart) end
assert(manager:install({ label = "my-app", program = "/usr/local/bin/my-app", autostart = true }))
assert(manager:start("my-app"))
assert(manager:configure("my-app", { autostart = false }))`,
		api: ['manager(options?)', 'mock(seeds?)', 'manager:list()', 'manager:get(label)', 'manager:install(spec)', 'manager:start(label)', 'manager:stop(label)', 'manager:uninstall(label)'],
		notes: ['`manager(mock())` runs the same API against in-memory seeds, for tests that never touch systemd.'],
	},
	{
		library: 'portable_pty',
		name: 'portable_pty',
		repo: 'neoc-vnd-portable-pty',
		summary: 'Pseudo-terminals over the portable-pty crate, the terminal layer of WezTerm: open one, run a command, read what it writes.',
		category: 'system',
		tags: ['pty', 'terminal', 'process'],
		upstream: { name: 'portable-pty', url: 'https://crates.io/crates/portable-pty' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local portable_pty = require("@portable_pty")
local pty = assert(portable_pty.spawn_command({ program = "ls", args = { "-l" }, cwd = "/tmp" }))
local seen = ""
while true do
	local bytes, err = pty:read()
	assert(err == nil, tostring(err))
	if bytes == nil then break end -- the end of the output
	seen ..= bytes
end
local status = assert(pty:wait())
print(status.exit_code, #seen)
pty:close()`,
		api: ['spawn_command(opts?)', 'pty:read(max?)', 'pty:write(data)', 'pty:resize(rows, cols)', 'pty:wait()', 'pty:close()'],
		notes: ['Calls block: a native module cannot yield, so a read waits for the child or gives the end of the output.'],
	},
	{
		library: 'agent_client_protocol',
		name: 'agent_client_protocol',
		repo: 'neoc-vnd-agent-client-protocol',
		summary: 'The Agent Client Protocol: a client that connects to an agent over its standard streams.',
		category: 'agents',
		tags: ['acp', 'agents', 'protocol', 'streams'],
		upstream: { name: 'agent-client-protocol', url: 'https://crates.io/crates/agent-client-protocol' },
		neoc: '0.3.3',
		license: 'MIT OR Apache-2.0',
		targets: ['linux-x64', 'linux-arm64', 'macos-arm64', 'macos-x64'],
		releasedVersion: null,
		example: `local acp = require("@agent_client_protocol")
local lines = acp.Lines.from_functions({ read = read_a_line, write = write_a_line })
local cx = assert(acp.Client.v1():name("my-client"):connect(lines))
local init = assert(cx:send_request({ protocol_version = 1 }))
local session = assert(cx:build_session("/home/me/project"):start_session())
assert(session:send_prompt("hi"))`,
		api: ['acp.Lines.from_functions({ read, write })', 'acp.Client.v1()', 'cx:send_request(request)', 'cx:build_session(cwd)', 'session:start_session()', 'session:send_prompt(text)', 'session:read_update()'],
		notes: ['The transport is two functions of the script’s own: the module does not own the streams.'],
	},
]

export const PACKAGES_BY_LIBRARY = new Map(PACKAGES.map((p) => [p.library, p]))

export function categoryOf(id: CategoryId): Category {
	return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]!
}

export function findByLibrary(library: string): PackageEntry | undefined {
	return PACKAGES_BY_LIBRARY.get(library)
}

/** Lower-cased haystack used by the search. */
export function searchIndex(p: PackageEntry): string {
	const category = categoryOf(p.category)
	return [p.name, p.library, p.repo, p.summary, p.category, category.name, ...p.tags, p.upstream?.name ?? '']
		.join(' ')
		.toLowerCase()
}

/** The curated modules matching every word of `query` (an empty query matches all), in curated order. */
export function matchPackages(query: string): PackageEntry[] {
	const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
	return PACKAGES.filter((entry) => {
		const haystack = searchIndex(entry)
		return tokens.every((token) => haystack.includes(token))
	})
}

/** The storefront's default order: featured first, then category order, then name. */
export function curatedSort(entries: readonly PackageEntry[]): PackageEntry[] {
	const categoryOrder = new Map(CATEGORIES.map((c, i) => [c.id, i]))
	return [...entries].sort(
		(a, b) =>
			Number(b.featured ?? false) - Number(a.featured ?? false) ||
			(categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0) ||
			a.name.localeCompare(b.name),
	)
}
