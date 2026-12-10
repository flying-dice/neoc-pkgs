/**
 * The debounce behind a search box whose text lives in the URL (the pattern `routes/Apps.svelte` proved): the box
 * holds the text as typed, writes it to the hash after a short pause, and follows the hash when something else
 * changes it. No framework and no reactivity in here, so a test can type real keystrokes against a fake clock.
 *
 * The component calls `sync` from an effect that depends on the *whole* route (and passes the hash's `q`), never
 * on the box's own text: reading the text there would re-run the effect on every keystroke and put old text back.
 */

export interface Timers {
	set(fn: () => void, ms: number): unknown
	clear(id: unknown): void
}

export interface QueryBoxOptions {
	initial: string
	/** the text the hash holds now */
	read(): string
	/** write the text to the hash, keeping every other part of the query */
	commit(q: string): void
	/** the box's text changed (typed, or taken from the hash) */
	onText(text: string): void
	delay?: number
	timers?: Timers
}

export function createQueryBox(options: QueryBoxOptions) {
	const delay = options.delay ?? 120
	const timers: Timers = options.timers ?? { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) }
	let text = options.initial
	let timer: unknown
	let pending = false
	/** the text our own pending write is about to put in the hash, so its echo is not mistaken for a navigation */
	let written: string | null = null

	const cancel = () => {
		if (pending) timers.clear(timer)
		pending = false
		written = null
	}
	const set = (value: string) => {
		text = value
		options.onText(value)
	}

	return {
		get text() {
			return text
		},
		/** the reader typed */
		input(value: string) {
			set(value)
			if (pending) timers.clear(timer)
			pending = true
			timer = timers.set(() => {
				pending = false
				if (value !== options.read()) written = value
				options.commit(value)
			}, delay)
		},
		/** the route changed; `next` is the hash's text. Our own write's echo is ignored; anything else wins over a pending write. */
		sync(next: string) {
			if (written !== null && next === written) {
				written = null
				return
			}
			cancel()
			if (next !== text) set(next)
		},
		/** a filter changed: stop the pending write and hand back the text to commit with it, so nothing typed is lost */
		flush(): string {
			cancel()
			return text
		},
		/** empty the box and cancel any pending write; the caller writes the empty query itself */
		clear() {
			cancel()
			set('')
		},
		/** the box is going away */
		cancel,
	}
}

export type QueryBox = ReturnType<typeof createQueryBox>
