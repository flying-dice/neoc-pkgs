<script lang="ts">
	import { APP_ICONS } from '$lib/components/site/icons'
	import type { AppIconId } from '$lib/data/apps'
	import { cn } from '$lib/utils.js'

	interface Props {
		icon: AppIconId
		size?: 'md' | 'lg'
		class?: string
	}

	let { icon, size = 'md', class: className = '' }: Props = $props()

	const Icon = $derived(APP_ICONS[icon])
</script>

<!-- decorative: the app's name sits beside it -->
<span
	aria-hidden="true"
	class={cn(
		'flex shrink-0 items-center justify-center bg-accent text-accent-foreground',
		size === 'lg' ? 'size-16 rounded-2xl' : 'size-11 rounded-xl',
		className,
	)}
>
	<Icon class={size === 'lg' ? 'size-8' : 'size-5'} />
</span>
