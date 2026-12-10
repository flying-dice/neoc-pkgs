/** Light/dark, remembered between visits. The `.dark` class is what shadcn-svelte keys off.
 *
 *  Dark is the default. Only a deliberate toggle is stored; the previous key (`neoc-pkgs:theme`)
 *  recorded an inferred light theme on every visit, so it is dropped rather than trusted. */

type Theme = 'light' | 'dark'

const KEY = 'neoc-pkgs:theme:v2'
const LEGACY_KEY = 'neoc-pkgs:theme'

function initial(): Theme {
	try {
		localStorage.removeItem(LEGACY_KEY)
		const saved = localStorage.getItem(KEY)
		if (saved === 'light' || saved === 'dark') return saved
	} catch {
		// no localStorage
	}
	return 'dark'
}

let theme = $state<Theme>(initial())

// module scope has no component to own the effect, so it gets its own root
$effect.root(() => {
	$effect(() => {
		const root = document.documentElement
		root.classList.toggle('dark', theme === 'dark')
		root.style.colorScheme = theme
	})
})

export const themeStore = {
	get current(): Theme {
		return theme
	},
	get isDark(): boolean {
		return theme === 'dark'
	},
	set(next: Theme) {
		theme = next
		try {
			localStorage.setItem(KEY, next)
		} catch {
			// fine, it just won't stick
		}
	},
	toggle() {
		themeStore.set(theme === 'dark' ? 'light' : 'dark')
	},
}
