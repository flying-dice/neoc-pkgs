import { expect, test } from 'bun:test'
import { highlight, supported, textOf, type CodeLine } from '../src/lib/code/highlight'
import { DARK, LIGHT, type CodePalette } from '../src/lib/code/palette'
import { LUAU_PACKAGES } from '../src/lib/data/luau'
import { PACKAGES, TARGETS } from '../src/lib/data/packages'
import { grantSnippet, manualInstallCommand, installOneLiner, luaurcSnippet, runCommand } from '../src/lib/data/install'
import { jobLabel } from '../src/lib/health-view'

const HERO = `local serde_json = require("@serde_json")
local doc = assert(serde_json.from_str('{"name":"ada"}')) :: any
print(serde_json.to_string({ name = doc.name }))
-- {"name":"ada"}`

const KIT = `kit() { docker run --rm -v "$PWD:/work" -v neoc-x-kit-cache:/cache \\
  ghcr.io/flying-dice/neoc-module-kit:0.3.3 "$@"; }

kit doctor --strict   # the pins and the DRY rules, as CI checks them
kit spec              # bench against the reference, then every feature against the built library`

/** every snippet the site shows, with its language */
const snippets: [string, string][] = [
	['luau', HERO],
	['sh', KIT],
	...PACKAGES.map((p): [string, string] => ['luau', p.example]),
	// the source Luau packages: their examples, install steps and require lines
	...LUAU_PACKAGES.flatMap((p): [string, string][] => [
		...p.examples.map((e): [string, string] => [e.language, e.code]),
		...p.install.steps.map((s): [string, string] => [s.language, s.code]),
		...(p.install.requireLine ? [['luau', p.install.requireLine] as [string, string]] : []),
	]),
	...PACKAGES.flatMap((p) =>
		TARGETS.flatMap((t): [string, string][] => [
			['sh', manualInstallCommand(p, t.id, '1.2.3')],
			...(t.target ? [['sh', installOneLiner(p, t.id, '0.4.0')!] as [string, string]] : []),
		]),
	),
	...PACKAGES.flatMap((p): [string, string][] => [
		['json', luaurcSnippet(p.library)],
		['json', grantSnippet(p.library)],
		['sh', runCommand(p.library)],
	]),
]

const find = (lines: CodeLine[], text: string) => lines.flat().find((token) => token.text === text)

test('every snippet on the site displays byte for byte as written', async () => {
	for (const [language, code] of snippets) {
		const lines = await highlight(code, language)
		expect(lines).not.toBeNull()
		expect(textOf(lines!)).toBe(code)
	}
})

test('whitespace, blank lines, trailing newlines and tabs survive', async () => {
	for (const code of ['a = 1\n', '\n\nlocal x = 1\n\n', '\tlocal x = 1  \n\t\tprint(x)   ', '{\n\t"a":\t[ 1,2 ]\n}\n']) {
		const lines = await highlight(code, code.startsWith('{') ? 'json' : 'luau')
		expect(textOf(lines!)).toBe(code)
	}
})

test('unsupported languages, empty input and line endings the tokenizer would rewrite stay plain', async () => {
	expect(supported('luau') && supported('sh') && supported('json')).toBe(true)
	expect(supported('python')).toBe(false)
	expect(supported('constructor')).toBe(false)
	expect(await highlight('print(1)', 'python')).toBeNull()
	expect(await highlight('', 'luau')).toBeNull()
	expect(await highlight('local a = 1\r\nlocal b = 2', 'luau')).toBeNull()
})

test('luau: keywords, strings, functions, numbers and comments take the palette', async () => {
	const lines = (await highlight('local n = print("hi", 42) -- note', 'luau'))!
	expect(find(lines, 'local')).toMatchObject({ dark: '#b48aff', light: LIGHT.keyword })
	expect(find(lines, '"hi"')).toMatchObject({ dark: '#6fbf7a', light: LIGHT.string })
	expect(find(lines, '42')).toMatchObject({ dark: '#8fe3e0', light: LIGHT.number })
	expect(lines.flat().find((t) => t.text.includes('print'))).toBeDefined()
	const comment = lines.flat().find((t) => t.text.includes('-- note'))!
	expect(comment).toMatchObject({ italic: true, dark: DARK.comment, light: LIGHT.comment })
	const fn = (await highlight('print(1)', 'luau'))![0]!.find((t) => t.text === 'print')
	expect(fn).toMatchObject({ dark: '#ffd089' })
})

test('json: keys and values are told apart', async () => {
	const lines = (await highlight('{ "allow": ["x"], "n": 1, "ok": true }', 'json'))!
	const key = find(lines, '"allow"')!
	const value = find(lines, '"x"')!
	expect(key.dark).toBe(DARK.key)
	expect(value.dark).toBe(DARK.string)
	expect(key.dark).not.toBe(value.dark)
	expect(key.light).not.toBe(value.light)
	expect(lines.flat().some((t) => t.text.includes('1') && t.dark === DARK.number)).toBe(true)
	expect(lines.flat().some((t) => t.text === 'true' && t.dark === DARK.keyword)).toBe(true)
})

test('shell: variables, commands, strings and comments are coloured apart', async () => {
	const lines = (await highlight('v=1\ncurl -fsSLO "$u/$a" # fetch', 'sh'))!
	const colours = new Set(lines.flat().map((t) => t.dark))
	expect(lines.flat().find((t) => t.text === 'v')?.dark).toBe(DARK.variable)
	expect(lines.flat().find((t) => t.text.trim() === 'curl')?.dark).toBe(DARK.function)
	expect(lines.flat().find((t) => t.text === '# fetch')).toMatchObject({ italic: true, dark: DARK.comment })
	expect(lines.flat().some((t) => t.text === '$u' && t.dark === DARK.variable)).toBe(true)
	expect(colours.size).toBeGreaterThan(3)
})

const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
	return (hi! + 0.05) / (lo! + 0.05)
}

test('every code colour reads at WCAG AA on the snippet surfaces of its theme', () => {
	for (const palette of [DARK, LIGHT] as CodePalette[]) {
		for (const key of ['fg', 'comment', 'keyword', 'string', 'number', 'function', 'key', 'variable'] as const) {
			for (const bg of palette.bg) expect(contrast(palette[key], bg)).toBeGreaterThanOrEqual(4.5)
		}
	}
})

test('the dark palette keeps the neoc.sh anchors', () => {
	expect([DARK.keyword, DARK.string, DARK.number, DARK.function]).toEqual(['#b48aff', '#6fbf7a', '#8fe3e0', '#ffd089'])
})

test('a CI job is displayed with the runtime lowercased, while the report keeps the raw name', () => {
	expect(jobLabel('one NeoC version')).toBe('one neoc version')
	expect(jobLabel('kit (linux/amd64)')).toBe('kit (linux/amd64)')
	expect(jobLabel('NEOC-HEALTH')).toBe('NEOC-HEALTH')
})
