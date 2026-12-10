/**
 * Syntax highlighting for the snippets: Shiki's fine-grained core with the JavaScript regex engine and
 * only the Luau, shell and JSON grammars, loaded on first use. It returns plain text tokens (colour and
 * italic only); nothing here produces HTML, and a snippet is never altered, so the caller can render
 * `tokens` as text spans and fall back to the raw string whenever this returns `null`.
 */
import type { HighlighterCore, ThemeRegistrationRaw } from 'shiki/core'
import { DARK, LIGHT, type CodePalette } from './palette'

export interface CodeToken {
	text: string
	/** colour per theme; absent when it is the snippet's own foreground */
	light?: string
	dark?: string
	italic?: boolean
}

export type CodeLine = CodeToken[]

/** the snippet languages in use, and the grammar each one is read with */
const GRAMMARS = { luau: 'luau', sh: 'shellscript', shell: 'shellscript', json: 'json' } as const

export function supported(language: string): language is keyof typeof GRAMMARS {
	return Object.hasOwn(GRAMMARS, language)
}

export function theme(name: string, type: 'light' | 'dark', p: CodePalette): ThemeRegistrationRaw {
	const rule = (scope: string[], foreground: string, fontStyle?: string) => ({ scope, settings: { foreground, ...(fontStyle ? { fontStyle } : {}) } })
	return {
		name,
		type,
		fg: p.fg,
		bg: p.bg[0],
		settings: [
			rule(['comment', 'punctuation.definition.comment'], p.comment, 'italic'),
			rule(['keyword', 'storage', 'constant.language'], p.keyword),
			// symbols stay in the foreground; only word operators (and, or, not) are keywords
			rule(['keyword.operator'], p.fg),
			rule(['keyword.operator.wordlike'], p.keyword),
			rule(['support.type', 'entity.name.type'], p.number),
			rule(['string', 'punctuation.definition.string'], p.string),
			rule(['constant.numeric'], p.number),
			rule(['entity.name.function', 'support.function', 'entity.name.command', 'meta.function-call entity.name.function'], p.function),
			rule(['support.type.property-name', 'punctuation.support.type.property-name', 'constant.other.option'], p.key),
			rule(
				['variable.other.normal', 'variable.other.special', 'variable.other.positional', 'variable.other.bracket', 'variable.other.assignment', 'punctuation.definition.variable'],
				p.variable,
			),
		],
	}
}

let loading: Promise<HighlighterCore> | undefined

function load(): Promise<HighlighterCore> {
	loading ??= (async () => {
		const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('shiki/core'), import('shiki/engine/javascript')])
		return createHighlighterCore({
			themes: [theme('neoc-dark', 'dark', DARK), theme('neoc-light', 'light', LIGHT)],
			langs: [import('@shikijs/langs/luau'), import('@shikijs/langs/shellscript'), import('@shikijs/langs/json')],
			engine: createJavaScriptRegexEngine(),
		})
	})()
	return loading
}

const ITALIC = 1

/** The text of tokenised lines as it displays: lines joined by newlines, so it can be compared with the snippet. */
export function textOf(lines: CodeLine[]): string {
	return lines.map((line) => line.map((token) => token.text).join('')).join('\n')
}

/**
 * Tokenise `code`, or return `null` (leave it as plain text) when the language is not one of the
 * three, the grammars cannot load, or the tokens would not reproduce the snippet exactly.
 */
export async function highlight(code: string, language: string): Promise<CodeLine[] | null> {
	if (!supported(language) || code === '') return null
	try {
		const highlighter = await load()
		const tokens = highlighter.codeToTokensWithThemes(code, {
			lang: GRAMMARS[language],
			themes: { light: 'neoc-light', dark: 'neoc-dark' },
		})
		const lines = tokens.map((line) =>
			line.map((token): CodeToken => {
				const light = token.variants?.light
				const dark = token.variants?.dark
				return {
					text: token.content,
					...(light?.color && light.color.toLowerCase() !== LIGHT.fg ? { light: light.color.toLowerCase() } : {}),
					...(dark?.color && dark.color.toLowerCase() !== DARK.fg ? { dark: dark.color.toLowerCase() } : {}),
					...((light?.fontStyle ?? 0) & ITALIC ? { italic: true } : {}),
				}
			}),
		)
		return textOf(lines) === code ? lines : null
	} catch {
		return null
	}
}
