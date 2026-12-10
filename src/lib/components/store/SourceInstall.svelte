<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import { Badge } from '$lib/components/ui/badge/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import CodeBlock from '$lib/components/store/CodeBlock.svelte'
	import type { LuauEntry } from '$lib/data/luau'

	interface Props {
		entry: LuauEntry
	}

	let { entry }: Props = $props()
	const install = $derived(entry.install)
	const verified = $derived(entry.verified)
	const link = 'inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground'
</script>

<!-- a source package has no archive, checksum or grant: steps are tagged by where they come from, and the sources are linked -->
<Card.Root id="install" class="scroll-mt-20 gap-4 py-5 [--card-spacing:--spacing(5)]">
	<Card.Header class="gap-1">
		<h2 id="install-heading" tabindex="-1" class="text-base font-semibold tracking-tight outline-none">Install</h2>
		<p class="text-sm text-muted-foreground">
			Steps tagged <span class="font-medium text-foreground">upstream</span> are from
			<a class={link} href={install.docsUrl} target="_blank" rel="noreferrer noopener">{install.docsLabel} <ExternalLink class="size-3" /></a>.
			{#if install.sourceUrl && install.steps.some((s) => s.origin === 'checked')}
				Steps tagged <span class="font-medium text-foreground">checked</span> were run against
				<a class={link} href={install.sourceUrl} target="_blank" rel="noreferrer noopener">{install.sourceLabel} <ExternalLink class="size-3" /></a>.
			{:else if install.steps.some((s) => s.origin === 'checked')}
				Steps tagged <span class="font-medium text-foreground">checked</span> were run here, not documented upstream.
			{/if}
		</p>
	</Card.Header>

	<Card.Content class="space-y-4">
		{#if install.note}
			<p class="rounded-lg bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">{install.note}</p>
		{/if}

		{#if install.requirements.length}
			<div class="rounded-lg bg-muted/50 p-4">
				<p class="text-xs font-medium text-muted-foreground">Before you start</p>
				<ul class="mt-1.5 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
					{#each install.requirements as requirement}
						<li>{requirement}</li>
					{/each}
				</ul>
			</div>
		{/if}

		<ol class="space-y-4">
			{#each install.steps as step, i (step.title)}
				<li class="min-w-0 space-y-1.5">
					<p class="flex flex-wrap items-baseline gap-x-2 text-sm">
						<span><span class="mr-1.5 font-mono text-xs text-primary">{i + 1}.</span>{step.title}</span>
						<Badge variant={step.origin === 'checked' ? 'secondary' : 'outline'} class="text-[0.65rem]">{step.origin}</Badge>
					</p>
					<CodeBlock code={step.code} language={step.language} />
				</li>
			{/each}
		</ol>

		{#if install.requireLine}
			<div class="space-y-1.5">
				<p class="text-sm text-muted-foreground">Then require it:</p>
				<CodeBlock code={install.requireLine} language="luau" />
			</div>
		{/if}

		{#if install.optional}
			<div class="rounded-lg bg-muted/50 p-4">
				<p class="text-xs font-medium text-muted-foreground">Optional: {install.optional.title}</p>
				<p class="mt-1.5 text-sm text-muted-foreground">
					{install.optional.text}
					<a class={link} href={install.optional.url} target="_blank" rel="noreferrer noopener">{install.optional.label} <ExternalLink class="size-3" /></a>
				</p>
			</div>
		{/if}

		<p class="text-xs leading-relaxed text-muted-foreground">
			Upstream packages document different generations of Lute’s package configuration, so there is no one command here: follow the sources above for your Lute version.
			{#if verified}
				<span class="text-foreground">Checked on {verified.runtime}, {verified.platform}, {verified.date}:</span> {verified.what}
				That is one sample on one platform, not a test of the package or of any other runtime.
			{:else}
				neoc-pkgs has not run this package.
			{/if}
		</p>
	</Card.Content>
</Card.Root>
