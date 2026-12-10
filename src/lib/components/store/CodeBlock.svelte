<script lang="ts">
	import CodeText from './CodeText.svelte'
	import CopyButton from './CopyButton.svelte'
	import { cn } from '$lib/utils.js'

	interface Props {
		code: string
		language?: string
		class?: string
		copy?: boolean
		maxHeight?: string
	}

	let { code, language = 'sh', class: className = '', copy = true, maxHeight }: Props = $props()
</script>

<div class={cn('group relative rounded-lg bg-muted/60 ring-1 ring-border', className)}>
	{#if copy}
		<div class="absolute right-2 top-2 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
			<CopyButton text={code} label={language} />
		</div>
	{/if}
	<pre
		class="overflow-auto p-4 text-[0.8rem] leading-relaxed"
		style:max-height={maxHeight}
	><CodeText {code} {language} /></pre>
</div>