# @bitbindle/prosemirror-view

This repository is a fork of [prosemirror-view](https://code.haverbeke.berlin/prosemirror/prosemirror-view), the view component of ProseMirror.
BitBindle publishes it to npm as `@bitbindle/prosemirror-view`.
The license is MIT, as upstream (`LICENSE`).

## Branches and tags

- `main` holds the upstream history and the commits of the fork on top of it. The fork starts at the upstream tag 1.44.1, commit `ee4ae31` ("Mark version 1.44.1").
- The `v<version>` tags are the releases of the fork. The workflow `publish.yml` creates them.
- The repository has no upstream tags. Fetch them from the remote `upstream` (see "Update to a new upstream version").

## Changes to upstream

| Commit | Change |
| --- | --- |
| "Publish the fork as @bitbindle/prosemirror-view" | The package name, the repository URL, a lockfile, and a test runner for the Chromium of Playwright. |
| "Only scan inline decorations in DecorationSet.forChild" | `forChild` reads only the inline decorations of a set. A set with many node decorations on top-level nodes made each redraw cost (top-level nodes) x (node decorations). |
| "Run the browser tests in Firefox too" | The test runner runs the tests in Chromium or in Firefox, and gives the tests a native key press. The workflows run both browsers. |
| "Set the cursor after an uneditable node with a range in Firefox" | In Firefox, an arrow key after an uneditable inline node, for example a widget, moves the cursor again. Upstream 1.43.0 (commit `e7ec195`) removed this code of 1.42.9. |

## Build and test

1. Run `npm ci`. The script `prepare` builds `dist/` and `test/*.js`.
2. Run `npx playwright install chromium firefox` once.
3. Run `npm test` for Chromium, and `TEST_BROWSER=firefox npm test` for Firefox.

`test/run-browser-tests.cjs` runs the upstream browser tests in the Chromium or the Firefox of Playwright.
It defines `window.pressKey`, which sends a native key press with the keyboard of Playwright. A test that needs a native key press calls it. Under pm-runtests of upstream, the function does not exist, and such a test returns without a check.
Its list `knownFailures` names upstream tests that also fail on the upstream source. The runner reports them, but they do not fail the run.
The workflow `ci.yml` runs the tests in both browsers for each pull request and each push to `main`.

## Versions

The version in `package.json` is the upstream version that the fork is based on.
Each release is the next patch version in the same major.minor line.
It is higher than the upstream version and than each release of the fork in that line.
For example, the first release on upstream 1.44.1 is 1.44.2, and the next is 1.44.3.
A release version does not match the upstream release with the same number. The release notes name the upstream base.
`.github/scripts/next-version.mjs` computes the version from `package.json`, the `v*` tags and the versions on npm.

## Release

1. Merge the changes into `main`.
2. In the Actions tab, run the workflow "Publish" on `main`.

The workflow has two jobs:

1. The job `build` installs the dependencies, runs the tests, computes the version and packs the package. It has no token that can publish or write.
2. The job `publish` installs nothing. It publishes the packed file to npm with provenance, and it creates the GitHub release `v<version>` for the commit, with release notes that GitHub generates from the merged pull requests.

The workflow does not commit the version. The tag of the release marks the commit that the package was built from.

## Setup

Do these steps once, before the first release:

1. Make this repository public. npm provenance needs a public source repository, and the workflow stops if the repository is private.
2. Give the workflow access to npm in one of these ways:
   - Add the repository secret `NPM_TOKEN`: a granular npm access token that can publish packages of the scope `@bitbindle`.
   - Set up npm trusted publishing for the package, for the repository `BitBindle/prosemirror-view` and the workflow `publish.yml`. npm accepts this only for a package that exists, so the first release needs `NPM_TOKEN`. Then remove the secret.

## Update to a new upstream version

1. If the clone has no remote `upstream`, run `git remote add upstream https://code.haverbeke.berlin/prosemirror/prosemirror-view`.
2. Run `git fetch upstream --tags`.
3. Merge the upstream tag into `main`, for example `git merge 1.45.0`. Do not rebase `main`: the release tags point to its commits.
4. Fix the conflicts. Keep the upstream version in `package.json`: the next release counts from it.
5. Run `npm install` and `npm test`.
6. Open a pull request.
