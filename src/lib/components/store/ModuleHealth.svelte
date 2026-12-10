<script lang="ts">
	import Activity from '@lucide/svelte/icons/activity'
	import ChevronDown from '@lucide/svelte/icons/chevron-down'
	import ChevronRight from '@lucide/svelte/icons/chevron-right'
	import CircleCheck from '@lucide/svelte/icons/circle-check'
	import CircleDashed from '@lucide/svelte/icons/circle-dashed'
	import CircleX from '@lucide/svelte/icons/circle-x'
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import { Badge } from '$lib/components/ui/badge/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import * as Tabs from '$lib/components/ui/tabs/index.js'
	import { relativeDate } from '$lib/data/install'
	import type { PackageEntry } from '$lib/data/packages'
	import { healthFor } from '$lib/health'
	import { percent, type Coverage } from '$lib/health-contract'
	import { archLabel, benchmarkRows, jobLabel, formatCoverage, formatMicros, lowest, resolveRelease, statusLabel, targetLabel, testedWith, toneOf, type BenchRow } from '$lib/health-view'
	import { catalog } from '$lib/stores/catalog.svelte'

	interface Props {
		entry: PackageEntry
	}

	let { entry }: Props = $props()

	// static data synced at build time from the latest release's neoc-health-v1.json;
	// every value is rendered as text and every link is rebuilt from the repo and tag
	const health = $derived(healthFor(entry))
	const report = $derived(health?.report ?? null)
	const links = $derived(health?.links ?? null)
	const ci = $derived(report?.ci ?? null)
	const live = $derived(catalog.for(entry))
	// the same newest verified stable tag the title and install panel use, so a stale cached live release never contradicts a newer report
	const resolved = $derived(resolveRelease(entry, live.release, report))
	const latestTag = $derived(resolved.version ? `v${resolved.version}` : null)
	// the live asset list is listed under Release assets only when it belongs to this report's tag
	const assetsListed = $derived(!!report && live.release?.tag === report.version)
	const tone = $derived(ci ? toneOf(ci.status) : 'neutral')
	const units = $derived(ci ? lowest(ci.platforms.map((p) => p.units)) : null)
	const features = $derived(ci ? lowest(ci.platforms.map((p) => p.features)) : null)
	const bench = $derived(ci ? benchmarkRows(ci.platforms) : [])
	const jobsFailed = $derived(ci ? ci.jobs.filter((j) => toneOf(j.status) === 'bad').length : 0)
	const archIndex = (arch: string) => Math.max(0, ci?.platforms.findIndex((p) => p.arch === arch) ?? 0) % 6
	const tested = $derived(report ? testedWith(report) : [])
	const visibleBench = 8
	const shortSha = (sha: string) => sha.slice(0, 7)

	const link = 'inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline'

	// details stay closed until asked for; if a job failed, the jobs tab is the one that opens first
	let open = $state(false)
	let tab = $state<string | null>(null)
	const expanded = $derived(open)
	const tabs = $derived.by(() => {
		const list: { id: string; label: string }[] = []
		if (ci?.platforms.length) list.push({ id: 'coverage', label: 'Coverage' })
		if (ci && bench.length) list.push({ id: 'benchmarks', label: 'Benchmarks' })
		if (ci?.jobs.length) list.push({ id: 'jobs', label: jobsFailed ? `CI jobs · ${jobsFailed} failed` : 'CI jobs' })
		if (report) list.push({ id: 'archives', label: 'Archives' })
		return list
	})
	const current = $derived.by(() => {
		const ids = tabs.map((t) => t.id)
		if (tab && ids.includes(tab)) return tab
		return jobsFailed && ids.includes('jobs') ? 'jobs' : (ids[0] ?? 'archives')
	})
</script>

{#snippet bar(c: Coverage | null, color: string)}
	<div class="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
		<div class="h-full rounded-full" style:width="{percent(c) ?? 0}%" style:background={color}></div>
	</div>
{/snippet}

{#snippet covRow(name: string, c: Coverage | null, color: string)}
	<div class="space-y-1">
		<div class="flex items-baseline justify-between gap-3 text-xs">
			<span class="text-muted-foreground">{name}</span>
			<span class="font-mono" class:text-muted-foreground={!c}>{formatCoverage(c)}</span>
		</div>
		{@render bar(c, color)}
	</div>
{/snippet}

{#snippet benchRow(row: BenchRow)}
	<li class="space-y-1.5 py-3">
		<p class="break-all font-mono text-xs font-medium">{row.operation}</p>
		<div class="space-y-1">
			{#each row.bars as b (b.arch)}
				<div class="grid grid-cols-[minmax(0,1fr)_4.75rem] items-center gap-3">
					<div class="h-2 overflow-hidden rounded-sm bg-muted" aria-hidden="true">
						{#if b.width !== null}
							<div class="h-full rounded-sm" style:width="{b.width}%" style:background="var(--health-arch-{archIndex(b.arch)})"></div>
						{/if}
					</div>
					<span class="text-right font-mono text-xs" class:text-muted-foreground={b.micros === null}>
						<span class="sr-only">{archLabel(b.arch)}: </span>{b.micros === null ? '—' : formatMicros(b.micros)}
					</span>
				</div>
			{/each}
		</div>
	</li>
{/snippet}

{#snippet indicator(name: string, worst: { percent: number } | null, color: string)}
	<div class="space-y-1.5">
		<div class="flex items-baseline justify-between gap-2">
			<span class="text-xs text-muted-foreground">{name}</span>
			<span class="font-mono text-sm font-medium">{worst ? `${worst.percent}%` : '—'}</span>
		</div>
		<div class="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
			<div class="h-full rounded-full" style:width="{worst?.percent ?? 0}%" style:background={color}></div>
		</div>
	</div>
{/snippet}

{#snippet label(text: string)}
	<p class="text-xs text-muted-foreground">{text}</p>
{/snippet}

<Card.Root id="module-health" aria-labelledby="health-title" class="gap-5 py-5 [--card-spacing:--spacing(5)]">
	<Card.Header class="flex flex-wrap items-center gap-x-3 gap-y-1">
		<h2 id="health-title" class="flex items-center gap-2 text-base font-semibold tracking-tight">
			<Activity class="size-4 text-muted-foreground" />
			Release health
		</h2>
		{#if report}
			<Badge variant="secondary" class="font-mono">{report.version}</Badge>
		{/if}
	</Card.Header>

	<Card.Content class="space-y-5">
		{#if report && links}
			{#if latestTag && latestTag !== report.version}
				<p class="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
					This report is for {report.version}; the latest release is {latestTag}. The newer report appears after the next site build.
				</p>
			{/if}

			<div class="grid gap-x-6 gap-y-4 sm:grid-cols-2 {ci ? 'lg:grid-cols-[1fr_1.4fr_1fr_1fr]' : 'lg:grid-cols-2'}">
				<div class="space-y-1">
					{@render label('CI status')}
					{#if ci}
						<p class="flex items-center gap-1.5 text-sm font-medium capitalize tone-{tone}">
							{#if tone === 'ok'}<CircleCheck class="size-4" />{:else if tone === 'bad'}<CircleX class="size-4" />{:else}<CircleDashed class="size-4" />{/if}
							{statusLabel(ci.status)}
						</p>
						<p class="text-xs text-muted-foreground">
							{ci.jobs.length} job{ci.jobs.length === 1 ? '' : 's'}{jobsFailed ? `, ${jobsFailed} failed` : ''}
						</p>
					{:else}
						<p class="flex items-center gap-1.5 text-sm font-medium text-muted-foreground"><CircleDashed class="size-4" />No CI snapshot</p>
						<p class="text-xs text-muted-foreground">Published without a CI result.</p>
					{/if}
				</div>

				<div class="space-y-1.5">
					{@render label(`Platforms · ${report.packages.length}`)}
					<ul class="flex flex-wrap gap-1.5">
						{#each report.packages as pkg (pkg.target)}
							<li title={pkg.target}>
								<Badge variant="outline" class="h-6 bg-background/60 font-normal">{targetLabel(pkg.target)}</Badge>
							</li>
						{/each}
					</ul>
				</div>

				{#if ci}
					{@render indicator(ci.platforms.length > 1 ? 'Unit tests (lowest)' : 'Unit tests', units, 'var(--health-units)')}
					{@render indicator(ci.platforms.length > 1 ? 'Features (lowest)' : 'Features', features, 'var(--health-features)')}
				{/if}
			</div>

			<div>
				<Button
					variant="ghost"
					size="sm"
					class="-ml-2 text-muted-foreground"
					aria-expanded={expanded}
					aria-controls="health-details"
					onclick={() => (open = !expanded)}
				>
					{#if expanded}<ChevronDown />{:else}<ChevronRight />{/if}
					{expanded ? 'Hide details' : 'Show details'}
				</Button>

				<div id="health-details" hidden={!expanded} class="mt-2">
					<Tabs.Root value={current} onValueChange={(v) => (tab = v)}>
						<Tabs.List variant="line" class="h-auto max-w-full flex-wrap justify-start border-b border-border p-0">
							{#each tabs as t (t.id)}
								<Tabs.Trigger value={t.id} class="h-8 flex-none px-3 data-active:text-primary group-data-[variant=line]/tabs-list:data-active:after:bg-primary">
									{t.label}
								</Tabs.Trigger>
							{/each}
						</Tabs.List>

						{#if ci && ci.platforms.length}
							<Tabs.Content value="coverage" class="pt-4">
								<div class="grid gap-3 sm:grid-cols-2">
									{#each ci.platforms as platform (platform.arch)}
										<div class="space-y-3 rounded-lg bg-muted/50 p-4">
											<p class="text-sm font-medium">{archLabel(platform.arch)}</p>
											{@render covRow('Unit tests', platform.units, 'var(--health-units)')}
											{@render covRow('Features', platform.features, 'var(--health-features)')}
										</div>
									{/each}
								</div>
							</Tabs.Content>
						{/if}

						{#if ci && bench.length}
							<Tabs.Content value="benchmarks" class="pt-3">
								<ul class="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Architectures">
									{#each ci.platforms as platform (platform.arch)}
										<li class="flex items-center gap-1.5">
											<span class="size-2 rounded-sm" style:background="var(--health-arch-{archIndex(platform.arch)})" aria-hidden="true"></span>
											{archLabel(platform.arch)}
										</li>
									{/each}
								</ul>
								<ul class="divide-y divide-border/70">
									{#each bench.slice(0, visibleBench) as row (row.operation)}
										{@render benchRow(row)}
									{/each}
								</ul>
								{#if bench.length > visibleBench}
									<details class="group border-t border-border/70">
										<summary class="flex cursor-pointer list-none items-center gap-1.5 rounded-md py-2.5 text-xs font-medium [&::-webkit-details-marker]:hidden">
											<ChevronRight class="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
											{bench.length - visibleBench} more operations
										</summary>
										<ul class="divide-y divide-border/70">
											{#each bench.slice(visibleBench) as row (row.operation)}
												{@render benchRow(row)}
											{/each}
										</ul>
									</details>
								{/if}
								<p class="pt-2 text-xs text-muted-foreground">Latest run. Each operation’s bars are relative to its slowest architecture; shorter is faster.</p>
							</Tabs.Content>
						{/if}

						{#if ci && ci.jobs.length}
							<Tabs.Content value="jobs" class="pt-3">
								<ul class="grid gap-x-8 sm:grid-cols-2">
									{#each ci.jobs as job (job.name)}
										{@const jobTone = toneOf(job.status)}
										<li class="flex items-center justify-between gap-3 border-b border-border/70 py-2 text-xs">
											<span class="min-w-0 truncate font-mono" title={jobLabel(job.name)}>{jobLabel(job.name)}</span>
											<span class="flex shrink-0 items-center gap-1 capitalize tone-{jobTone}">
												{#if jobTone === 'ok'}<CircleCheck class="size-3.5" />{:else if jobTone === 'bad'}<CircleX class="size-3.5" />{:else}<CircleDashed class="size-3.5" />{/if}
												{statusLabel(job.status)}
											</span>
										</li>
									{/each}
								</ul>
							</Tabs.Content>
						{/if}

						<Tabs.Content value="archives" class="space-y-4 pt-3">
							<ul class="divide-y divide-border/70">
								{#each report.packages as pkg, i (pkg.target)}
									<li class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-xs">
										<a href={links.packages[i]!.archive} target="_blank" rel="noreferrer noopener" class="break-all font-mono hover:underline">{pkg.archive}</a>
										<a href={links.packages[i]!.checksum} target="_blank" rel="noreferrer noopener" class="font-mono text-muted-foreground hover:text-foreground hover:underline">.sha256</a>
									</li>
								{/each}
							</ul>
							{#if tested.length}
								<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-muted/50 p-3 text-xs">
									<dt class="col-span-2 text-muted-foreground">Tested with</dt>
									{#each tested as [k, v] (k)}
										<dt class="text-muted-foreground">{k}</dt>
										<dd class="truncate font-mono" title={v}>{v}</dd>
									{/each}
								</dl>
							{/if}
						</Tabs.Content>
					</Tabs.Root>
				</div>
			</div>
		{:else}
			<div class="rounded-lg bg-muted/50 p-4">
				{#if latestTag}
					<p class="text-sm font-medium">No health report for {latestTag}</p>
					<p class="mt-0.5 text-xs text-muted-foreground">
						Releases published before health reports existed carry none. A report appears here once the latest release
						carries <code class="px-0.5">neoc-health-v1.json</code> and the site is rebuilt.
					</p>
				{:else}
					<p class="text-sm font-medium">No release yet</p>
					<p class="mt-0.5 text-xs text-muted-foreground">There is no package release, so there is nothing to report on.</p>
				{/if}
			</div>
		{/if}
	</Card.Content>

	{#if report && links}
		<Card.Footer class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-xs text-muted-foreground">
			<span>Source</span>
			<a href={links.release} target="_blank" rel="noreferrer noopener" class={link}>release <ExternalLink class="size-3" /></a>
			<a href={links.commit} target="_blank" rel="noreferrer noopener" class={link} title={report.commit}>
				commit <span class="font-mono">{shortSha(report.commit)}</span> <ExternalLink class="size-3" />
			</a>
			<a href={links.releaseRun} target="_blank" rel="noreferrer noopener" class={link}>release run <ExternalLink class="size-3" /></a>
			{#if ci && links.ciRun}
				<a href={links.ciRun} target="_blank" rel="noreferrer noopener" class={link}>
					CI run #{ci.runNumber}{ci.attempt > 1 ? ` · attempt ${ci.attempt}` : ''} <ExternalLink class="size-3" />
				</a>
				<span title={ci.date}>{relativeDate(ci.date)}</span>
			{/if}
			<a href={links.json} target="_blank" rel="noreferrer noopener" class="{link} font-mono">neoc-health-v1.json <ExternalLink class="size-3" /></a>
		</Card.Footer>
	{/if}
</Card.Root>

<style>
	:global(.tone-ok) {
		color: var(--health-ok);
	}
	:global(.tone-bad) {
		color: var(--destructive);
	}
	:global(.tone-neutral) {
		color: var(--muted-foreground);
	}
</style>
