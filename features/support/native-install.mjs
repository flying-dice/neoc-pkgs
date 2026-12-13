import assert from 'node:assert/strict'
import { After, AfterAll, Before, BeforeAll, Given, When, Then, setDefaultTimeout } from '@cucumber/cucumber'
import { chromium } from 'playwright'
import { createServer } from 'vite'

setDefaultTimeout(30_000)
let server, browser, origin
const repo = 'flying-dice/neoc-vnd-serde-json'
const tag = 'v0.1.1'

BeforeAll(async () => {
	server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
	await server.listen()
	origin = `http://127.0.0.1:${server.httpServer.address().port}`
	browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
})

AfterAll(async () => {
	await browser?.close()
	await server?.close()
})

Before(async function () {
	this.context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
	this.page = await this.context.newPage()
})

After(async function () {
	await this.context?.close()
})

Given('a native release offers Linux x86-64, Apple Silicon and historical Intel Mac archives', async function () {
	const assets = ['x86_64-unknown-linux-gnu', 'aarch64-apple-darwin', 'x86_64-apple-darwin'].flatMap((triple) => {
		const archive = `neoc-serde_json-0.1.1-${triple}.tar.gz`
		return [archive, `${archive}.sha256`].map(name => ({ name }))
	})
	await this.page.route('https://api.github.com/**', route => {
		if (route.request().url().endsWith(`/repos/${repo}/releases/latest`)) {
			return route.fulfill({ json: { tag_name: tag, html_url: `https://github.com/${repo}/releases/tag/${tag}`, assets } })
		}
		return route.fulfill({ status: 404, json: {} })
	})
	await this.page.goto(`${origin}/#/p/serde_json`)
	this.install = this.page.locator('#install')
})

When('I select {string}', async function (platform) {
	await this.install.getByRole('button', { name: platform, exact: true }).click()
})

async function copyShell(world, section) {
	await world.install.getByRole('region', { name: section, exact: true }).getByRole('button', { name: 'sh', exact: true }).click()
	return world.page.evaluate(() => navigator.clipboard.readText())
}

Then('the managed clipboard command targets Apple Silicon and names the CLI prerequisite', async function () {
	const link = this.install.getByRole('region', { name: 'Managed install' }).getByRole('link', { name: 'NeoC v0.4.0-alpha.2' })
	await link.waitFor()
	assert.match(await link.getAttribute('href'), /\/releases\/tag\/v0\.4\.0-alpha\.2$/)
	assert.equal(await copyShell(this, 'Managed install'), `neoc install ${repo}@${tag} --target macos_arm64`)
})

Then('the manual clipboard command downloads only the Apple Silicon archive', async function () {
	await this.install.getByText('Manual install', { exact: true }).click()
	const command = await copyShell(this, 'Manual install')
	assert.match(command, /neoc-serde_json-0\.1\.1-aarch64-apple-darwin\.tar\.gz/)
	assert.match(command, /shasum -a 256 -c/)
	assert.doesNotMatch(command, /neoc install/)
})

Then('only the manual Intel archive is offered', async function () {
	const command = await copyShell(this, 'Manual install')
	assert.match(command, /neoc-serde_json-0\.1\.1-x86_64-apple-darwin\.tar\.gz/)
	assert.doesNotMatch(command, /neoc install/)
	assert.equal(await this.install.getByRole('region', { name: 'Managed install' }).count(), 0)
})
