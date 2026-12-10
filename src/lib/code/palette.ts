/**
 * The code palette, one set per theme.
 *
 * The dark anchors are the colours neoc.sh uses for its own snippets (keyword #b48aff, string #6fbf7a,
 * number #8fe3e0, function #ffd089, comment #6d7a95 italic), with the comment lifted for contrast on
 * graphite. The light set keeps each hue but darkens it to read on the light snippet surface.
 * `bg` lists the surfaces a snippet can sit on (the muted fill over the page, or over a card);
 * every colour is checked against both in tests/code.test.ts.
 */
export interface CodePalette {
	fg: string
	comment: string
	keyword: string
	string: string
	number: string
	function: string
	/** JSON property names, and shell options */
	key: string
	/** shell variables and assignments */
	variable: string
	bg: string[]
}

export const DARK: CodePalette = {
	fg: '#e0e1e4',
	comment: '#8d99b3',
	keyword: '#b48aff',
	string: '#6fbf7a',
	number: '#8fe3e0',
	function: '#ffd089',
	key: '#8db4ff',
	variable: '#f59ab4',
	bg: ['#181819', '#1e1f20'],
}

export const LIGHT: CodePalette = {
	fg: '#1b1c1f',
	comment: '#586378',
	keyword: '#6a2fc9',
	string: '#1c7433',
	number: '#0b6a73',
	function: '#85500a',
	key: '#2257b0',
	variable: '#aa1f52',
	bg: ['#e8e9eb', '#f0f0f2'],
}
