<script lang="ts">
	import AppIcon from './AppIcon.svelte'
	import StatusBadge from './StatusBadge.svelte'
	import * as Card from '$lib/components/ui/card/index.js'
	import { appView } from '$lib/app-facts'
	import { appCategoryOf, type AppEntry } from '$lib/data/apps'
	import { appHash } from '$lib/routing'
	import { cn } from '$lib/utils.js'

	interface Props {
		app: AppEntry
		class?: string
		showCategory?: boolean
	}

	let { app, class: className = '', showCategory = true }: Props = $props()

	const view = $derived(appView(app))
</script>

<a
	href={appHash(app.slug)}
	class={cn('group block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50', className)}
>
	<Card.Root
		class="h-full gap-0 rounded-2xl py-0 transition-shadow group-hover:ring-primary/40 group-hover:shadow-md group-hover:shadow-primary/5"
	>
		<Card.Content class="flex h-full flex-col gap-4 p-5 sm:p-6">
			<div class="flex items-center gap-3.5">
				<AppIcon icon={app.icon} />
				<div class="min-w-0">
					<h3 class="truncate text-base font-semibold tracking-tight">{app.name}</h3>
					{#if showCategory}
						<p class="truncate text-xs text-muted-foreground">{appCategoryOf(app.category).name}</p>
					{/if}
				</div>
			</div>
			<p class="line-clamp-3 text-pretty text-sm leading-relaxed text-muted-foreground">{app.summary}</p>
			<div class="mt-auto flex pt-1">
				<StatusBadge status={view.status} version={view.install?.release.version} />
			</div>
		</Card.Content>
	</Card.Root>
</a>
