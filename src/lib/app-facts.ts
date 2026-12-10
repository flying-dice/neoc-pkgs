/**
 * The app release facts, as synced at build/dev start by `scripts/sync-app-releases.ts`. They are static data in a
 * generated, git-ignored files (one per app) bundled with the site, so the page makes no GitHub request for them (the browser
 * cannot read GitHub's release API reliably, and the site does not depend on it). The sync has already validated
 * each entry; it is validated again here, and every URL is rebuilt from the curated repository and the tag.
 * A missing file means "nothing was checked": every app is then `unknown`, never "no package".
 */

import { parseAppReleaseEnvelope, resolveApp, type AppReleaseView } from './app-releases.ts'
import { APPS, type AppEntry } from './data/apps.ts'

// One file per app (`src/generated/app-releases/<slug>.json`). They are bundled as raw text, not as JSON modules, so
// that a file that is not even JSON cannot fail the build: each is parsed and validated on its own, and one that is
// malformed, invalid or names another app counts as "not checked" for that app only.
const files = import.meta.glob<string>('../generated/app-releases/*.json', { eager: true, query: '?raw', import: 'default' })
type Synced = { checkedAt: string; facts: NonNullable<ReturnType<typeof parseAppReleaseEnvelope>>['facts'] }
const synced: Record<string, Synced> = {}
for (const app of APPS) {
	const key = `../generated/app-releases/${app.slug}.json`
	if (!Object.hasOwn(files, key)) continue
	try {
		const envelope = parseAppReleaseEnvelope(JSON.parse(files[key]!), app)
		if (envelope) synced[app.slug] = { checkedAt: envelope.checkedAt, facts: envelope.facts }
	} catch {
		// not JSON: this app stays unconfirmed
	}
}

/** the status and install facts of an app, from what the build synced */
export function appView(app: AppEntry): AppReleaseView {
	return resolveApp(app, Object.hasOwn(synced, app.slug) ? synced[app.slug] : undefined)
}
