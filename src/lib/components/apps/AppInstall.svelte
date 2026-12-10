<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import CopyField from './CopyField.svelte'
	import StatusBadge from './StatusBadge.svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import { releasesUrl, type AppReleaseView } from '$lib/app-releases'
	import { appRepoUrl, assetPattern, CONSOLE_MANUAL_URL, type AppEntry } from '$lib/data/apps'
	import { formatBytes } from '$lib/data/install'
	import { OWNER } from '$lib/data/packages'

	interface Props {
		app: AppEntry
		view: AppReleaseView
	}

	let { app, view }: Props = $props()

	const install = $derived(view.install)
	const preview = $derived(install?.channel === 'preview')
	const checked = $derived(view.checkedAt ? view.checkedAt.slice(0, 10) : null)
</script>

<Card.Root id="install" class="scroll-mt-20 gap-0 rounded-2xl py-0">
	<Card.Header class="flex flex-wrap items-center justify-between gap-2 px-5 pb-0 pt-5">
		<h2 id="install-heading" tabindex="-1" class="text-base font-semibold tracking-tight outline-none">Install</h2>
		<StatusBadge status={view.status} version={install?.release.version} />
	</Card.Header>

	<Card.Content class="space-y-5 p-5">
		{#if install}
			<p class="text-sm leading-relaxed text-muted-foreground">
				{#if preview}
					There is no stable release yet. The newest published preview is
					<a class="text-foreground underline underline-offset-2" href={install.releaseUrl} target="_blank" rel="noreferrer noopener">v{install.release.version}</a>.
					Read <em class="not-italic text-foreground">Before you install</em> first.
				{:else}
					The latest release is
					<a class="text-foreground underline underline-offset-2" href={install.releaseUrl} target="_blank" rel="noreferrer noopener">v{install.release.version}</a>.
				{/if}
			</p>

			<ol class="space-y-4 text-sm">
				<li class="flex gap-3">
					<span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground" aria-hidden="true">1</span>
					<span class="leading-relaxed">In your neocloud console, open <strong class="font-medium">Projects → Add from releases</strong>.</span>
				</li>
				<li class="flex gap-3">
					<span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground" aria-hidden="true">2</span>
					<div class="min-w-0 flex-1 space-y-3">
						<span class="block leading-relaxed">Choose <strong class="font-medium">GitHub</strong> and leave the host empty. Then enter:</span>
						<CopyField label="Repository" value="{OWNER}/{app.repo}" />
						<CopyField label="Asset pattern" value={assetPattern(app)} />
						<CopyField label="App name" value={app.slug} />
					</div>
				</li>
				<li class="flex gap-3">
					<span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground" aria-hidden="true">3</span>
					<span class="leading-relaxed">
						Untick <strong class="font-medium">Deploy new releases automatically</strong>, which is on by default, so you choose the release. Then <strong class="font-medium">Add to catalog</strong>.
					</span>
				</li>
				<li class="flex gap-3">
					<span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground" aria-hidden="true">4</span>
					<span class="leading-relaxed">
						On the app’s Releases page, find <strong class="font-medium">v{install.release.version}</strong> and choose
						{#if preview}<strong class="font-medium">Preview</strong> to run it beside what is live, or <strong class="font-medium">Deploy</strong> to make it live.{:else}<strong class="font-medium">Deploy</strong> to make it live, or <strong class="font-medium">Preview</strong> to try it first.{/if}
						If the release asks for modules the app has not been granted, review them before you choose <strong class="font-medium">Accept and deploy</strong>.
					</span>
				</li>
			</ol>

			<div class="space-y-2 rounded-xl bg-muted/50 p-3.5 text-sm">
				<p class="min-w-0 break-all font-mono text-[0.8rem]">
					<a class="underline-offset-2 hover:underline" href={install.archiveUrl} target="_blank" rel="noreferrer noopener">{install.archive}</a>
					<span class="text-muted-foreground"> · {formatBytes(install.release.size)}</span>
				</p>
				<p class="text-xs leading-relaxed text-muted-foreground">
					The console fetches the archive itself.
					<a class="text-foreground underline underline-offset-2" href={install.releaseUrl} target="_blank" rel="noreferrer noopener">Release page on GitHub</a>
				</p>
			</div>

			{#if install.newerPreview}
				<p class="text-xs leading-relaxed text-muted-foreground">
					A newer preview, <a class="text-foreground underline underline-offset-2" href={install.newerPreview.releaseUrl} target="_blank" rel="noreferrer noopener">v{install.newerPreview.version}</a>,
					is published too.
				</p>
			{/if}
		{:else if view.status === 'planned'}
			<p class="text-sm leading-relaxed text-muted-foreground">
				{app.name} is planned, not a product. There is no release archive and nothing to install. The repository holds its requirements and designs.
			</p>
			<Button href={appRepoUrl(app)} target="_blank" rel="noreferrer noopener" variant="outline" class="h-9 px-3.5">
				Source <ExternalLink class="size-3.5" />
			</Button>
		{:else if view.status === 'source'}
			<p class="text-sm leading-relaxed text-muted-foreground">
				No release archive is published for {app.name}, so there is nothing to add from releases. The source is public.
			</p>
			<Button href={appRepoUrl(app)} target="_blank" rel="noreferrer noopener" variant="outline" class="h-9 px-3.5">
				Source <ExternalLink class="size-3.5" />
			</Button>
		{:else}
			<p class="text-sm leading-relaxed text-muted-foreground">
				GitHub’s release list could not be read when this site was built, so whether {app.name} has an archive is not confirmed.
				Check its releases directly.
			</p>
			<div class="flex flex-wrap gap-2">
				<Button href={releasesUrl(app)} target="_blank" rel="noreferrer noopener" variant="outline" class="h-9 px-3.5">
					Releases <ExternalLink class="size-3.5" />
				</Button>
				<Button href={appRepoUrl(app)} target="_blank" rel="noreferrer noopener" variant="ghost" class="h-9 px-3.5 text-muted-foreground">
					Source <ExternalLink class="size-3.5" />
				</Button>
			</div>
		{/if}

		<div class="space-y-1.5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
			<p>
				This page installs nothing. You deploy from your own console, with the rights your node gives you.
				<a class="text-foreground underline underline-offset-2" href={CONSOLE_MANUAL_URL} target="_blank" rel="noreferrer noopener">Console manual</a>
			</p>
			{#if checked}<p>Release facts were read from GitHub when this site was built, on {checked}.</p>{/if}
		</div>
	</Card.Content>
</Card.Root>
