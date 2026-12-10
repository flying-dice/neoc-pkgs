/** Whether the ⌘K search palette is showing. */

let open = $state(false)

export const palette = {
	get open(): boolean {
		return open
	},
	show() {
		open = true
	},
	hide() {
		open = false
	},
	toggle() {
		open = !open
	},
}