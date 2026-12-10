<script lang="ts">
	import { highlight, type CodeLine } from '$lib/code/highlight'

	interface Props {
		code: string
		language: string
	}

	let { code, language }: Props = $props()

	// plain text first, and again if highlighting is unsupported or fails; colour arrives once the grammars have loaded
	let lines = $state.raw<CodeLine[] | null>(null)

	$effect(() => {
		let current = true
		const source = code
		lines = null
		highlight(source, language).then((result) => {
			if (current) lines = result
		})
		return () => {
			current = false
		}
	})
</script>

<!-- one line on purpose: this sits in a <pre>, so any whitespace between the tags would become part of the snippet -->
<code class="font-mono">{#if lines}{#each lines as line, i}{#each line as token}<span class="code-token" class:italic={token.italic} style:--code-light={token.light} style:--code-dark={token.dark}>{token.text}</span>{/each}{#if i < lines.length - 1}{'\n'}{/if}{/each}{:else}{code}{/if}</code>
