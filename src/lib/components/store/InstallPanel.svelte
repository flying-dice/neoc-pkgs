<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right'
	import CodeBlock from './CodeBlock.svelte'
	import { Badge } from '$lib/components/ui/badge/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import { TARGETS, type PackageEntry, type TargetId } from '$lib/data/packages'
	import { detectTarget, grantSnippet, installOneLiner, manualInstallCommand, MANAGED_INSTALL_CLI, luaurcSnippet, runCommand } from '$lib/data/install'
	import { healthFor } from '$lib/health'
	import { resolveRelease } from '$lib/health-view'
	import { catalog } from '$lib/stores/catalog.svelte'

	interface Props {
		entry: PackageEntry
	}

	let { entry }: Props = $props()

	const live = $derived(catalog.for(entry))
	// newest verified stable tag: the live release, or the synced report when it is newer
	const resolved = $derived(resolveRelease(entry, live.release, healthFor(entry)?.report))
	const releasedVersion = $derived(resolved.version)
	const releaseTag = $derived(releasedVersion ? `v${releasedVersion}` : '')
	const mine = detectTarget()

	// Which targets can really be installed: only those with evidence, i.e. the archive and its
	// `.sha256` on the live release, or the verified report's pairs. The curated capability list is
	// not evidence that archives exist, so with neither there is nothing to offer: `null`. `[]`
	// means a release that has no pairs.
	const offered = $derived<TargetId[]>(resolved.targets ?? [])
	const available = $derived(TARGETS.filter((target) => offered.includes(target.id)))

	let chosen = $state<TargetId | null>(null)

	// `null` means the reader has not picked yet, so the answer follows what is offered:
	// their own machine when it can be told, otherwise the first target there is.
	const active = $derived<TargetId>(
		chosen && offered.includes(chosen) ? chosen : mine && offered.includes(mine) ? mine : (available[0]?.id ?? 'linux-x64'),
	)

	const manual = $derived(
		releasedVersion && resolved.targets && available.length ? manualInstallCommand(entry, active, releasedVersion) : '',
	)
	const oneLiner = $derived(
		releasedVersion && resolved.targets && available.length ? installOneLiner(entry, active, releasedVersion) : '',
	)
</script>

<Card.Root id="install" class="scroll-mt-20 gap-4 py-5 [--card-spacing:--spacing(5)]">
	<Card.Header class="flex flex-wrap items-center justify-between gap-2">
		<h2 id="install-heading" tabindex="-1" class="text-base font-semibold tracking-tight outline-none">Install</h2>
		<div class="flex flex-wrap gap-1" role="group" aria-label="Platform">
			{#each available as option (option.id)}
				<Button
					variant={active === option.id ? 'secondary' : 'ghost'}
					size="sm"
					aria-pressed={active === option.id}
					class={active === option.id ? 'bg-accent text-accent-foreground hover:bg-accent' : 'text-muted-foreground'}
					onclick={() => (chosen = option.id)}
				>
					{option.label}{#if mine === option.id}<span class="opacity-70"> · you</span>{/if}
				</Button>
			{/each}
		</div>
	</Card.Header>

	<Card.Content class="space-y-4">

	{#if releasedVersion && resolved.targets && available.length}
		{#if oneLiner}
			<section aria-label="Managed install" class="space-y-2">
				<p class="text-xs leading-relaxed text-muted-foreground">
					Use <a class="underline" href={'https://github.com/flying-dice/neoc/releases/tag/' + MANAGED_INSTALL_CLI}>NeoC {MANAGED_INSTALL_CLI}</a>
					or a newer CLI with <span class="font-mono">neoc install</span>.
					The installer checks the archive and ABI and writes the project alias.
				</p>
				<CodeBlock code={oneLiner} language="sh" />
			</section>
		{/if}
		<details open={!oneLiner} class="space-y-2">
			<summary class="cursor-pointer text-sm font-medium">Manual install</summary>
			<section aria-label="Manual install" class="space-y-2">
				{#if !oneLiner}
					<p class="text-xs leading-relaxed text-muted-foreground">This historical platform is not a managed install target.</p>
				{/if}
				<CodeBlock code={manual} language="sh" />
				<p class="text-xs leading-relaxed text-muted-foreground">Merge this alias into your project's .luaurc.</p>
				<CodeBlock code={luaurcSnippet(entry.library)} language="json" />
			</section>
		</details>
		<p class="text-xs leading-relaxed text-muted-foreground">
			Release <a class="underline" href={resolved.url ?? undefined}>{releaseTag}</a>
			holds {available.length === 1 ? 'an archive for' : 'one archive per'} {available.length === 1 ? available[0]!.label : 'machine'}, with a
			<span class="font-mono">.sha256</span> beside it. Nothing is unpacked
			unless both downloads succeed and the checksum prints <span class="font-mono">OK</span>.
		</p>
	{:else if releasedVersion && resolved.targets}
		<div class="rounded-lg bg-muted/50 p-4">
			<div class="flex flex-wrap items-center gap-2">
				<Badge variant="outline">no platform archive</Badge>
				<p class="text-sm text-muted-foreground">
					Release <a class="underline" href={resolved.url ?? undefined}>{releaseTag}</a>
					has no archive with a <span class="font-mono">.sha256</span> beside it for a supported platform, so
					there is nothing to download.
				</p>
			</div>
		</div>
	{:else}
		<div class="rounded-lg bg-muted/50 p-4">
			<div class="flex flex-wrap items-center gap-2">
				{#if releasedVersion}
					<Badge variant="outline">archives not confirmed</Badge>
					<p class="text-sm text-muted-foreground">
						Release <a class="underline" href={resolved.url ?? undefined}>{releaseTag}</a> is tagged, but its
						archives could not be confirmed (GitHub was unreachable and there is no health report for it), so no
						download command is shown. Check the release page, or build it from source with the module kit.
					</p>
				{:else}
					<Badge variant="outline">no release archive yet</Badge>
					<p class="text-sm text-muted-foreground">
						This repository had no releases, so there is nothing to download: build it from source with the
						module kit.
					</p>
				{/if}
			</div>
			<CodeBlock
				class="mt-3"
				language="sh"
				code={`kit() { docker run --rm -v "$PWD:/work" -v neoc-${entry.library}-kit-cache:/cache \\
  ghcr.io/flying-dice/neoc-module-kit:${entry.neoc} "$@"; }

kit doctor --strict   # the pins and the DRY rules, as CI checks them
kit spec              # bench against the reference, then every feature against the built library`}
			/>
		</div>
	{/if}

	<details class="group">
		<summary class="flex w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
			<ChevronRight class="size-4 transition-transform group-open:rotate-90" />
			Project setup
		</summary>
		<div class="mt-3 grid gap-3 sm:grid-cols-2">
		<div class="min-w-0 space-y-1.5">
			<p class="text-xs font-medium text-muted-foreground">neoc.json</p>
			<CodeBlock code={grantSnippet(entry.library)} language="json" />
		</div>
		<div class="min-w-0 space-y-1.5">
			<p class="text-xs font-medium text-muted-foreground">run</p>
			<CodeBlock code={runCommand(entry.library)} language="sh" />
		</div>
		</div>
	</details>
	</Card.Content>
</Card.Root>