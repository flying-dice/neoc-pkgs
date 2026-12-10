import { describe, expect, test } from 'bun:test'
import { createQueryBox, type Timers } from '../src/lib/query-box'
import { browseHash, EMPTY_BROWSE, parseHash } from '../src/lib/routing'

/** a fake clock, so a test types at a chosen speed without waiting */
function clock() {
	let now = 0
	let next = 1
	const due = new Map<number, { at: number; fn: () => void }>()
	const timers: Timers = {
		set: (fn, ms) => {
			const id = next++
			due.set(id, { at: now + ms, fn })
			return id
		},
		clear: (id) => void due.delete(id as number),
	}
	return {
		timers,
		pending: () => due.size,
		advance(ms: number) {
			const end = now + ms
			for (;;) {
				const soonest = [...due.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
				if (!soonest) break
				now = soonest[1].at
				due.delete(soonest[0])
				soonest[1].fn()
			}
			now = end
		},
	}
}

/**
 * The Browse search box wired the way Facets.svelte wires it, against the real hash grammar: a write replaces the
 * hash and runs the route effect (`sync`) at once; a navigation sets the hash the same way.
 */
function browse(start: string) {
	const time = clock()
	let hash = start
	const q = () => (parseHash(hash).name === 'browse' ? (parseHash(hash) as { query: { q: string } }).query.q : '')
	let shown = q()
	const box = createQueryBox({
		initial: q(),
		read: q,
		commit: (value) => {
			const route = parseHash(hash)
			if (route.name !== 'browse') return
			hash = browseHash({ ...route.query, q: value })
			box.sync(q()) // router.patchBrowse replaces the hash, the route changes, the effect runs
		},
		onText: (text) => (shown = text),
		timers: time.timers,
	})
	return {
		time,
		box,
		get hash() {
			return hash
		},
		get shown() {
			return shown
		},
		/** type one key at a time, `gap` ms apart, the way a reader does */
		type(keys: string, gap = 30) {
			for (const key of keys) {
				box.input(shown + key)
				time.advance(gap)
			}
		},
		/** an explicit navigation: a link, back, a reset */
		go(next: string) {
			hash = next
			box.sync(q())
		},
		/** a filter button: stop the pending write and carry the typed text with it */
		patch(change: Partial<typeof EMPTY_BROWSE>) {
			const route = parseHash(hash)
			if (route.name !== 'browse') return
			hash = browseHash({ ...route.query, q: box.flush(), ...change })
			box.sync(q())
		},
	}
}

describe('the browse search box', () => {
	test('"lynx" typed 30 ms per key in a category ends at q=lynx with the category kept', () => {
		const page = browse('#/browse?cat=web')
		page.type('lynx')
		expect(page.shown).toBe('lynx') // nothing was reset under the reader's fingers
		expect(page.hash).toBe('#/browse?cat=web') // 30 ms is shorter than the pause: nothing written yet
		page.time.advance(120)
		expect(page.hash).toBe('#/browse?q=lynx&cat=web')
		expect(page.shown).toBe('lynx')
		expect(page.time.pending()).toBe(0)
	})

	test('keys slower than the pause are written one by one and never lose text', () => {
		const page = browse('#/browse?cat=web')
		page.type('lynx', 200)
		expect(page.hash).toBe('#/browse?q=lynx&cat=web')
		expect(page.shown).toBe('lynx')
	})

	test('the same keys with a category, a tag and a sort keep every filter', () => {
		const page = browse('#/browse?cat=logging&tag=sinks&sort=name')
		page.type('ar')
		page.time.advance(120)
		expect(page.hash).toBe('#/browse?q=ar&cat=logging&tag=sinks&sort=name')
	})

	test('a pending query loses to an explicit navigation: it is neither written later nor left in the box', () => {
		const page = browse('#/browse?cat=web')
		page.type('ly')
		page.go('#/browse?cat=logging') // a category link
		expect(page.shown).toBe('')
		page.time.advance(1000)
		expect(page.hash).toBe('#/browse?cat=logging')
		expect(page.time.pending()).toBe(0)
		// and a navigation that carries its own query puts that query in the box
		page.type('x')
		page.go('#/browse?q=json&cat=databases')
		page.time.advance(1000)
		expect(page.hash).toBe('#/browse?q=json&cat=databases')
		expect(page.shown).toBe('json')
	})

	test('leaving the page cancels the pending write', () => {
		const page = browse('#/browse')
		page.type('ly')
		page.box.cancel() // the component's cleanup
		page.time.advance(1000)
		expect(page.hash).toBe('#/browse')
	})

	test('a filter button commits the typed text with it, once, and the cancelled pause does not fire again', () => {
		const page = browse('#/browse?cat=web')
		page.type('ly')
		page.patch({ sort: 'name' })
		expect(page.hash).toBe('#/browse?q=ly&cat=web&sort=name')
		page.time.advance(1000)
		expect(page.hash).toBe('#/browse?q=ly&cat=web&sort=name')
		expect(page.shown).toBe('ly')
	})

	test('clearing the box cancels the pending write, and a later key starts a new one', () => {
		const page = browse('#/browse?q=lynx&cat=web')
		page.type('x', 10)
		expect(page.shown).toBe('lynxx')
		page.box.clear()
		page.time.advance(1000)
		expect(page.hash).toBe('#/browse?q=lynx&cat=web') // the clear is the caller's write; nothing stale came after it
		expect(page.shown).toBe('')
		page.type('a', 10)
		page.time.advance(120)
		expect(page.hash).toBe('#/browse?q=a&cat=web')
	})

	test('typing the text that is already in the hash writes nothing', () => {
		const page = browse('#/browse?q=lynx')
		page.box.input('lynx')
		page.time.advance(500)
		expect(page.hash).toBe('#/browse?q=lynx')
	})

	test('the hash changing by itself (back, a reset) moves the box, and the echo of our own write does not', () => {
		const page = browse('#/browse?q=json')
		expect(page.shown).toBe('json')
		page.go('#/browse')
		expect(page.shown).toBe('')
		page.type('hy')
		page.time.advance(120)
		expect(page.hash).toBe('#/browse?q=hy')
		page.type('p', 10) // typing on while the echo of the first write is still settling
		page.time.advance(120)
		expect(page.hash).toBe('#/browse?q=hyp')
		expect(page.shown).toBe('hyp')
	})
})
