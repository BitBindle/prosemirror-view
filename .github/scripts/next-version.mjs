// Prints the version of the next release: the next patch version in the major.minor line of package.json.
// The release is higher than the version in package.json, which is the upstream version that the fork is based on, and
// higher than each version of the same line that is already released, as a v<version> tag or on npm.
//
// Usage: node .github/scripts/next-version.mjs <file with the output of npm view <package> versions --json>
// The file can be missing or empty: then the package has no version on npm yet.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

const semver = /^(\d+)\.(\d+)\.(\d+)$/

function parse(version) {
  const match = semver.exec(version)
  return match ? match.slice(1).map(Number) : null
}

const base = JSON.parse(readFileSync("package.json", "utf8")).version
const [major, minor, basePatch] = parse(base) ?? []
if (major === undefined) throw new Error(`package.json has the version "${base}", not major.minor.patch.`)

const released = execFileSync("git", ["tag", "--list", "v*"], { encoding: "utf8" })
  .split("\n").filter(Boolean).map((tag) => tag.slice(1))

const npmFile = process.argv[2]
const npmText = npmFile && existsSync(npmFile) ? readFileSync(npmFile, "utf8").trim() : ""
if (npmText) {
  // npm view prints a string for one version, an array for more, and an object with "error" for a package that does
  // not exist.
  const value = JSON.parse(npmText)
  if (typeof value === "string") released.push(value)
  else if (Array.isArray(value)) released.push(...value)
  else if (value?.error?.code !== "E404") throw new Error(`npm view failed: ${npmText}`)
}

let patch = basePatch
for (const version of released) {
  const parts = parse(version)
  if (parts && parts[0] === major && parts[1] === minor && parts[2] > patch) patch = parts[2]
}
console.log(`${major}.${minor}.${patch + 1}`)
