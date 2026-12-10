<script lang="ts">
	import Wordmark from './Wordmark.svelte'
	import { APP_CATEGORIES, APPS, CONSOLE_MANUAL_URL } from '$lib/data/apps'
	import { ALL_CATEGORIES, ALL_ENTRIES } from '$lib/data/catalogue'
	import { appsHash } from '$lib/routing'

	const link = 'text-muted-foreground hover:text-foreground'
</script>

<footer class="mt-8 bg-background">
	<div class="mx-auto grid max-w-[96rem] gap-10 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
		<div class="space-y-3">
			<div class="flex items-center">
				<span class="sr-only">neoc-pkgs</span>
				<Wordmark />
			</div>
			<p class="text-sm text-muted-foreground">
				neocloud apps and packages, curated by hand. Every entry is a repository on GitHub.
			</p>
		</div>

		<div>
			<h4 class="mb-3 text-sm font-medium">neocloud apps</h4>
			<ul class="space-y-1.5 text-sm">
				<li><a class={link} href={appsHash()}>All {APPS.length} apps</a></li>
				{#each APP_CATEGORIES as category (category.id)}
					<li><a class={link} href={appsHash({ category: category.id })}>{category.name}</a></li>
				{/each}
				<li>
					<a class={link} href={CONSOLE_MANUAL_URL} target="_blank" rel="noreferrer">Install from releases (manual)</a>
				</li>
			</ul>
		</div>

		<div>
			<h4 class="mb-3 text-sm font-medium">Packages</h4>
			<ul class="space-y-1.5 text-sm">
				<li><a class={link} href="#/browse">All {ALL_ENTRIES.length} packages</a></li>
				{#each ALL_CATEGORIES as category (category.id)}
					<li><a class={link} href="#/browse?cat={category.id}">{category.name}</a></li>
				{/each}
			</ul>
		</div>

		<div>
			<h4 class="mb-3 text-sm font-medium">Source</h4>
			<ul class="space-y-1.5 text-sm">
				<li>
					<a class={link} href="https://github.com/flying-dice" target="_blank" rel="noreferrer">flying-dice on GitHub</a>
				</li>
				<li>
					<a class={link} href="https://github.com/flying-dice/neoc" target="_blank" rel="noreferrer">neoc runtime</a>
				</li>
				<li>
					<a class={link} href="https://github.com/flying-dice/neoc-module-template" target="_blank" rel="noreferrer">module template</a>
				</li>
				<li>
					<a class={link} href="https://github.com/flying-dice/neoc/issues/new" target="_blank" rel="noreferrer">Suggest a package or an app</a>
				</li>
			</ul>
		</div>
	</div>

	<div class="border-t border-border py-4">
		<p class="mx-auto max-w-[96rem] px-5 text-xs text-muted-foreground">
			Each package carries its own license (the native modules are MIT OR Apache-2.0, as neoc is). Stars and releases are cached in your browser for six hours;
			release health, app release facts and READMEs are refreshed at build time.
		</p>
	</div>
</footer>
