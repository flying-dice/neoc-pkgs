/**
 * Markdown to HTML for the package README, built to be safe to hand to `{@html}`.
 *
 * - markdown-it with raw HTML off: `<tags>` in the source are escaped text, never elements.
 * - Every link is rebuilt from scratch: resolved the way GitHub does against the repository's own blob URL (a
 *   leading `/` is the repository root; `#fragments` stay as written), so the hash router is never touched, and
 *   only http, https and mailto survive. A relative link that leaves the branch tree (`../README.md`), or any
 *   other scheme, loses its link and keeps its text. Only `href`, `target` and `rel` are ever emitted.
 * - Images are shown only from first-party GitHub content (`raw.githubusercontent.com/<owner>/…`, the README's own
 *   owner, a raster format; SVG badges are not); every other image becomes a plain link to its source, or its alt text.
 * - The README is identified by a `ReadmeRef`: a `flying-dice` repository name, or an allowlisted upstream source
 *   (`$lib/readme-source`). Relative links and images resolve against that source's own owner, repository and ref.
 * - Fenced Luau/Lua, shell and JSON use the site's own highlighter; the text stays escaped and the only styling
 *   is a custom property carrying a colour from the site palette. Other languages stay plain.
 * - One exception to "no raw HTML": a bare `<details>` + `<summary>…</summary>` paragraph at the top level, closed by a
 *   `</details>` paragraph, becomes a native collapsed <details>. The summary may hold only text and `<code>text</code>`;
 *   the tags are generated here, the text is escaped, and nothing from the source becomes an attribute or element.
 * - Headings are one level lower than written (the page already has its h1) and carry no `id`.
 */

import MarkdownIt, { type Token } from 'markdown-it'
import { highlight, supported, type CodeLine } from './code/highlight'
import { DARK, LIGHT } from './code/palette'
import { RAW_HOST, readmeRoots, resolveSource, type ReadmeRef } from './readme-source'

const LINK_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])
const IMAGE_FORMAT = /\.(png|jpe?g|gif|webp)$/i
const FENCE_ALIASES: Record<string, string> = { lua: 'luau', bash: 'sh', zsh: 'sh', shell: 'sh' }
const PALETTE = new Set([...Object.values(LIGHT), ...Object.values(DARK)].filter((v): v is string => typeof v === 'string' && v.startsWith('#')))

let parser: InstanceType<typeof MarkdownIt> | undefined
function markdown() {
	if (parser) return parser
	const md = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: false })
	const { escapeHtml } = md.utils
	const colour = (value: string | undefined) => (value && PALETTE.has(value) ? value : undefined)

	md.renderer.rules.fence = (tokens, idx, _options, env) => {
		const token = tokens[idx]
		const code = token.content.replace(/\n$/, '')
		const lines = (env as unknown as Env).highlighted.get(token)
		const body = lines
			? lines
					.map((line) =>
						line
							.map((t) => {
								const light = colour(t.light)
								const dark = colour(t.dark)
								const style = [light && `--code-light:${light}`, dark && `--code-dark:${dark}`].filter(Boolean).join(';')
								return `<span class="code-token${t.italic ? ' italic' : ''}"${style ? ` style="${style}"` : ''}>${escapeHtml(t.text)}</span>`
							})
							.join(''),
					)
					.join('\n')
			: escapeHtml(code)
		return `<pre><code>${body}</code></pre>\n`
	}

	md.renderer.rules.link_open = (tokens, idx) => {
		const token = tokens[idx]
		return `<a href="${escapeHtml(String(token.attrGet('href') ?? ''))}" target="_blank" rel="noreferrer noopener">`
	}

	md.renderer.rules.image = (tokens, idx) => {
		const token = tokens[idx]
		return `<img src="${escapeHtml(String(token.attrGet('src') ?? ''))}" alt="${escapeHtml(token.content)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
	}

	md.renderer.rules.details_open = (tokens, idx) => {
		const parts = (tokens[idx].meta as { parts: { code: boolean; text: string }[] }).parts
		const summary = parts.map((p) => (p.code ? `<code>${escapeHtml(p.text)}</code>` : escapeHtml(p.text))).join('')
		return `<details>\n<summary>${summary}</summary>\n`
	}
	md.renderer.rules.details_close = () => '</details>\n'

	parser = md
	return md
}

interface Env {
	highlighted: Map<Token, CodeLine[]>
	[key: string]: unknown
}

const ABSOLUTE = /^([a-z][a-z0-9+.-]*:|\/\/)/i

/**
 * Resolve `href` as GitHub does for a file in `dir`'s tree: absolute URLs as written, a single leading `/` from the
 * repository root (`root`, ending in `/`), anything else against the README itself. A non-absolute result must stay
 * inside `root`, so `../README.md` and `/../x` are refused rather than climbing out of the branch.
 */
function resolve(href: string, root: string, file: string): URL | null {
	const absolute = ABSOLUTE.test(href)
	try {
		const url = absolute ? new URL(href, file) : href.startsWith('/') ? new URL(href.slice(1), root) : new URL(href, file)
		return absolute || url.href.startsWith(root) ? url : null
	} catch {
		return null
	}
}

/** an http(s) or mailto URL for `href`, resolved against the README; null when it must not be a link */
export function safeHref(href: string, ref: ReadmeRef): string | null {
	const source = resolveSource(ref)
	if (!source) return null
	const { blob } = readmeRoots(source)
	const url = resolve(href, blob, `${blob}${source.file}`)
	if (!url || !LINK_PROTOCOLS.has(url.protocol) || url.username || url.password) return null
	return url.href
}

/** a displayable image URL: first-party GitHub raster content only (raw content of the README's own owner) */
export function safeImage(src: string, ref: ReadmeRef): string | null {
	const source = resolveSource(ref)
	if (!source) return null
	const { raw } = readmeRoots(source)
	const url = resolve(src, raw, `${raw}${source.file}`)
	if (!url || url.protocol !== 'https:' || url.host !== RAW_HOST || url.username || url.password || url.search) return null
	if (!url.pathname.startsWith(`/${source.owner}/`) || !IMAGE_FORMAT.test(url.pathname)) return null
	return url.href
}

function tokenClass() {
	return new (markdown().core.State)('', markdown(), {}).Token
}

function text(content: string): Token {
	const t = new (tokenClass())('text', '', 0)
	t.content = content
	return t
}

/** Rebuild an inline token's children with safe links and images only. */
function cleanInline(children: Token[], repo: ReadmeRef): Token[] {
	const out: Token[] = []
	const links: boolean[] = [] // per open link: was it kept
	for (const child of children) {
		if (child.type === 'link_open') {
			const href = safeHref(String(child.attrGet('href') ?? ''), repo)
			links.push(href !== null)
			if (href === null) continue
			child.attrs = [['href', href]]
			out.push(child)
		} else if (child.type === 'link_close') {
			if (links.pop()) out.push(child)
		} else if (child.type === 'image') {
			const src = String(child.attrGet('src') ?? '')
			const safe = safeImage(src, repo)
			if (safe) {
				child.attrs = [['src', safe]]
				out.push(child)
				continue
			}
			// not first-party raster content: a link to the source, or just the alt text inside an existing link
			const alt = child.content.trim()
			const href = links.includes(true) ? null : safeHref(src, repo)
			const label = alt || (href ? href : '')
			if (!href) {
				if (label) out.push(text(label))
				continue
			}
			const open = new (tokenClass())('link_open', 'a', 1)
			open.attrs = [['href', href]]
			const close = new (tokenClass())('link_close', 'a', -1)
			out.push(open, text(label), close)
		} else {
			out.push(child)
		}
	}
	return out
}

/** summary text and `<code>text</code>` runs only; anything else (attributes, other tags, markup) is not a summary */
function summaryParts(source: string): { code: boolean; text: string }[] | null {
	if (source.length > 200) return null
	const parts: { code: boolean; text: string }[] = []
	let at = 0
	for (const m of source.matchAll(/<code>([^<>]+)<\/code>|([^<>]+)/g)) {
		if (m.index !== at) return null
		parts.push(m[1] !== undefined ? { code: true, text: m[1] } : { code: false, text: m[2] })
		at = m.index + m[0].length
	}
	return at === source.length && parts.length > 0 ? parts : null
}

const OPENER = /^<details>\n<summary>([^\n]*)<\/summary>$/
const isParagraph = (tokens: Token[], i: number) => tokens[i]?.type === 'paragraph_open' && tokens[i + 1]?.type === 'inline' && tokens[i + 2]?.type === 'paragraph_close'

/**
 * Swap a top-level paragraph that is exactly `<details>` + `<summary>…</summary>`, and a later top-level paragraph that is
 * exactly `</details>`, for generated details tokens. Anything else, including a second opener before the closer, stays text.
 */
function wrapDetails(tokens: Token[]): Token[] {
	const Tok = tokenClass()
	const out: Token[] = []
	for (let i = 0; i < tokens.length; i++) {
		const opener = tokens[i].level === 0 && isParagraph(tokens, i) ? OPENER.exec(tokens[i + 1].content) : null
		const parts = opener ? summaryParts(opener[1]) : null
		let close = -1
		if (parts) {
			for (let j = i + 3; j < tokens.length; j++) {
				if (tokens[j].level !== 0 || !isParagraph(tokens, j)) continue
				const body = tokens[j + 1].content
				if (body === '</details>') close = j
				if (close >= 0 || body.startsWith('<details>')) break
			}
		}
		if (!parts || close < 0) {
			out.push(tokens[i])
			continue
		}
		const open = new Tok('details_open', 'details', 1)
		open.meta = { parts }
		out.push(open, ...tokens.slice(i + 3, close), new Tok('details_close', 'details', -1))
		i = close + 2
	}
	return out
}

/** The README as safe HTML. Never throws on odd input; the highlighter degrades to plain text. */
export async function renderMarkdown(source: string, repo: ReadmeRef): Promise<string> {
	const md = markdown()
	const tokens = wrapDetails(md.parse(source, {}))
	const env: Env = { highlighted: new Map() }
	const pending: Promise<void>[] = []
	for (const token of tokens) {
		if (token.type === 'heading_open' || token.type === 'heading_close') {
			token.tag = `h${Math.min(6, Number(token.tag.slice(1)) + 1)}`
		} else if (token.type === 'inline' && token.children) {
			token.children = cleanInline(token.children, repo)
		} else if (token.type === 'fence') {
			const word = token.info.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
			const language = FENCE_ALIASES[word] ?? word
			if (supported(language)) {
				const code = token.content.replace(/\n$/, '')
				pending.push(
					highlight(code, language).then((lines) => {
						if (lines) env.highlighted.set(token, lines)
					}),
				)
			}
		}
	}
	await Promise.all(pending)
	return md.renderer.render(tokens, md.options, env as never)
}
