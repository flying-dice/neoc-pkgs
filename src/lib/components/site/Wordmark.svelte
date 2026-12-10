<script lang="ts">
	import { publicUrl } from '$lib/base'
	import { cn } from '$lib/utils.js'

	let { class: className = '' }: { class?: string } = $props()
</script>

<!--
	The neoc wordmark, as published on neoc.sh (public/logo-*.svg, unmodified), then the product suffix.
	The artwork is a 96x32 canvas and the four letters end about 55-60% of the way across (the font is the reader's, so the crop keeps a little margin), so the box is
	cropped to the letters and "-pkgs" sits straight after the c. The whole thing is decorative: the
	enclosing link or heading carries the one accessible name, "neoc-pkgs".
-->
<span class={cn('inline-flex items-center [--wm-h:1.5rem]', className)} aria-hidden="true">
	<span class="block h-(--wm-h) w-[calc(var(--wm-h)*1.84375)] shrink-0 overflow-hidden">
		<img src={publicUrl('logo-light.svg')} alt="" width="96" height="32" class="block h-full w-auto max-w-none dark:hidden" />
		<img src={publicUrl('logo-dark.svg')} alt="" width="96" height="32" class="hidden h-full w-auto max-w-none dark:block" />
	</span>
	<span class="relative top-px -ml-0.5 font-mono text-[calc(var(--wm-h)*0.75)] font-semibold leading-none tracking-[-0.04em] text-muted-foreground">-pkgs</span>
</span>
