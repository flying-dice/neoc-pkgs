import Activity from '@lucide/svelte/icons/activity'
import Bot from '@lucide/svelte/icons/bot'
import Braces from '@lucide/svelte/icons/braces'
import Calculator from '@lucide/svelte/icons/calculator'
import Container from '@lucide/svelte/icons/container'
import FileCog from '@lucide/svelte/icons/file-cog'
import Cpu from '@lucide/svelte/icons/cpu'
import Database from '@lucide/svelte/icons/database'
import Globe from '@lucide/svelte/icons/globe'
import Kanban from '@lucide/svelte/icons/kanban'
import KeyRound from '@lucide/svelte/icons/key-round'
import LayoutGrid from '@lucide/svelte/icons/layout-grid'
import ListChecks from '@lucide/svelte/icons/list-checks'
import Network from '@lucide/svelte/icons/network'
import Notebook from '@lucide/svelte/icons/notebook'
import NotebookPen from '@lucide/svelte/icons/notebook-pen'
import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left'
import ScrollText from '@lucide/svelte/icons/scroll-text'
import ServerCog from '@lucide/svelte/icons/server-cog'
import Terminal from '@lucide/svelte/icons/terminal'
import WandSparkles from '@lucide/svelte/icons/wand-sparkles'
import Wrench from '@lucide/svelte/icons/wrench'
import type { Component } from 'svelte'
import type { AppIconId } from '$lib/data/apps'
import { isLuau, type AnyCategoryId, type CatalogEntry } from '$lib/data/catalogue'
import type { LuauCategoryId } from '$lib/data/luau'
import type { CategoryId } from '$lib/data/packages'

/** Category icon, resolved from the id in the catalogue. */
export const CATEGORY_ICONS: Record<CategoryId, Component> = {
	serialization: Braces,
	databases: Database,
	networking: Globe,
	system: Cpu,
	containers: Container,
	agents: Bot,
}

/** Category icon of a source Luau package. */
export const LUAU_CATEGORY_ICONS: Record<LuauCategoryId, Component> = {
	logging: ScrollText,
	config: FileCog,
	web: Globe,
	utilities: Wrench,
}

/** The icon of a category of either list. */
export const categoryIcon = (id: AnyCategoryId): Component => (id in CATEGORY_ICONS ? CATEGORY_ICONS[id as CategoryId] : LUAU_CATEGORY_ICONS[id as LuauCategoryId])

/** The icon of a package, by its category. */
export const entryIcon = (entry: CatalogEntry): Component => (isLuau(entry) ? LUAU_CATEGORY_ICONS[entry.category] : CATEGORY_ICONS[entry.category])

/** The Lucide icon of each neocloud app, resolved from the id in `$lib/data/apps.ts`. */
export const APP_ICONS: Record<AppIconId, Component> = {
	'layout-grid': LayoutGrid,
	bot: Bot,
	calculator: Calculator,
	container: Container,
	network: Network,
	'key-round': KeyRound,
	'notebook-pen': NotebookPen,
	notebook: Notebook,
	'panels-top-left': PanelsTopLeft,
	cpu: Cpu,
	kanban: Kanban,
	'server-cog': ServerCog,
	'wand-sparkles': WandSparkles,
	activity: Activity,
	terminal: Terminal,
	'list-checks': ListChecks,
}
