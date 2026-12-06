// Runs the browser tests (test/webtest-*.js) in the Chromium or the Firefox of Playwright. Upstream runs them with pm-runtests, which
// starts Chrome through Selenium. Selenium downloads a driver at run time, so this runner uses Playwright instead. It
// uses the test server and the test page of @marijn/testtool, as pm-runtests does.
//
// Usage: npm test, or TEST_BROWSER=firefox npm test. Run npm install (or npm run prepare) first: it builds dist/ and
// test/*.js. Install the browsers once with npx playwright install chromium firefox.
const { readdirSync, realpathSync } = require("node:fs")
const { dirname, join } = require("node:path")
const { createTestServer } = require("@marijn/testtool")
const playwright = require("@playwright/test")

const root = dirname(__dirname)
// The browser of Playwright that runs the tests: chromium (the default) or firefox.
const browserName = process.env.TEST_BROWSER || "chromium"
if (!["chromium", "firefox"].includes(browserName)) throw new Error(`Unknown TEST_BROWSER ${browserName}`)
const files = readdirSync(__dirname).filter((file) => /^webtest-.*\.js$/.test(file)).map((file) => join(__dirname, file))

// Upstream tests that fail in the browsers of Playwright on the upstream source too. The runner reports each one, but a
// known failure does not fail the run. Remove an entry when the test passes again: the runner then prints a notice.
const knownFailures = new Map([
  // Upstream 1.44.0 (commits ecd33ed, 8bfebc1). Chromium 159 and Firefox 159 put the caret before the space that ends
  // the first line, not after it, so the position is in the first line but the affinity is 1.
  ["EditorView > assigns a proper affinity for coordinates at wrap points", "the caret goes before the space at the wrap point"],
])

const html = `<title>browser tests</title>
<h1>browser tests</h1>
<div id="workspace" style="opacity: 0; position: fixed; top: 0; left: 0; width: 20em;"></div>`

async function main() {
  // The tests import the package as "prosemirror-view", and the test server resolves that name in node_modules. The
  // devDependency "prosemirror-view": "file:." links it to this folder. Without the link, npm installs the upstream
  // package for prosemirror-state, and the tests would run against it.
  if (realpathSync(join(root, "node_modules", "prosemirror-view")) !== realpathSync(root))
    throw new Error("node_modules/prosemirror-view is not a link to this package. Run npm install.")
  // createTestServer listens on each interface. The server serves the parent folder, so it listens again on the
  // loopback interface only.
  const server = createTestServer({ files, root: dirname(root), selenium: true, html })
  await new Promise((resolve) => server.once("listening", resolve))
  await new Promise((resolve) => server.close(resolve))
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const browser = await playwright[browserName].launch()
  try {
    const page = await browser.newPage()
    // A test file that does not load registers no tests, and the page still shows the results of the other files. So a
    // script error or a failed request for a script fails the run. Some upstream tests use images that do not exist.
    const errors = []
    page.on("pageerror", (error) => errors.push(`Script error: ${error.message}`))
    page.on("requestfailed", (request) => {
      if (request.resourceType() === "script") errors.push(`Failed script: ${request.url()}`)
    })
    page.on("response", (response) => {
      if (response.request().resourceType() === "script" && response.status() >= 400)
        errors.push(`Failed script: ${response.url()} (${response.status()})`)
    })
    // A test that needs a native key press calls window.pressKey. The keyboard of Playwright sends it.
    await page.exposeFunction("pressKey", (key) => page.keyboard.press(key))
    await page.goto(`http://127.0.0.1:${server.address().port}/`)
    const results = JSON.parse(await page.locator("pre.test-result").textContent({ timeout: 120000 }))
    const title = (test) => [...test.scope, test.name].filter(Boolean).join(" > ")
    const failed = results.filter((test) => test.fail && !knownFailures.has(title(test)))
    const known = results.filter((test) => test.fail && knownFailures.has(title(test)))
    const pending = results.filter((test) => test.pending)
    for (const test of failed) console.log(`Failed: ${title(test)}\n  ${test.fail}`)
    for (const test of known) console.log(`Known failure: ${title(test)} (${knownFailures.get(title(test))})\n  ${test.fail}`)
    for (const name of knownFailures.keys())
      if (results.some((test) => title(test) === name && !test.fail && !test.pending))
        console.log(`Notice: the known failure "${name}" passes now. Remove it from knownFailures.`)
    for (const error of errors) console.log(error)
    const passed = results.length - failed.length - known.length - pending.length
    console.log(`${passed} passed, ${failed.length} failed, ${known.length} known failures, ${pending.length} pending.`)
    return failed.length === 0 && errors.length === 0 && results.length > 0
  } finally {
    await browser.close()
    server.close()
  }
}

main().then((passed) => process.exit(passed ? 0 : 1), (error) => {
  console.error(error)
  process.exit(1)
})
