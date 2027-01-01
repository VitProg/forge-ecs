# Building the documentation website

The website contains the demos directly in the VitePress layout. Their
source stays in the Cubes, N-body, City and Settlement repositories. `demo-sources.json` pins
an exact commit for each demo; the site never builds a moving branch implicitly.

## Production build

Use Node.js 24 and enable Corepack, then run:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm site:demos
corepack pnpm site:build
```

`site:demos` checks out the pinned commits in a temporary directory, installs each
lockfile, builds the standalone page and native browser module, and copies only
static output into the ignored `site/public/demos/` directory. Temporary source
checkouts and dependencies are removed after the build. They are never deployed.

`site:build` verifies the generated manifest, source revisions and file hashes
before building. Changing a pinned revision requires rebuilding demo assets.

The result includes the documentation, `/showcase/city`, `/showcase/cubes`,
`/showcase/nbody`, `/showcase/settlement`, the native modules, and standalone `/demos/<name>/` pages.
It can be served as one static directory by Caddy or another static web server.

For a project subpath, set `VITEPRESS_BASE` (for example `/forge-ecs/`). Both
native module URLs and stylesheets follow that base. Native modules use a commit
in their URL so files from different demo revisions cannot overwrite each other.

## Local development

When the generated assets exist, `corepack pnpm site:dev` starts VitePress.
To build from local clean checkouts at the pinned commits:

```sh
corepack pnpm site:demos --skip-install \
  --source cubes=/path/to/forge-ecs-cubes \
  --source nbody=/path/to/forge-ecs-nbody \
  --source city=/path/to/forge-ecs-city \
  --source settlement=/path/to/forge-ecs-settlement
```

Omit `--skip-install` to install dependencies using the frozen lockfiles.
Local checkouts must match the pinned commit and have no tracked modifications.

## Scene lifecycle

`NativeDemo.vue` loads the scene module and its scoped stylesheet in the browser.
It calls `mountDemo(host, { embedded: true })` and observes the returned `ready`
promise. On route exit it calls `dispose()` and removes the stylesheet, including
when startup is still pending. Each scene owns its world, DevTools connection,
animation loop, controls and GPU resources. No iframe is created.

Allow the documentation page URL in the ForgeECS extension settings to inspect
the live world and Pixi scene.

## CI artifacts

CI builds all demos before the website. The Pages workflow verifies both the
GitHub Pages base and the root base used by the primary domain. It uploads
`forge-ecs-static-site.tar.gz` as a complete static deployment artifact; no
nginx image is built. Uploading the artifact does not change the VPS configuration.

## Primary-domain hosting

The primary domain serves this complete static output directly through the
existing Caddy gateway. ForgeECS does not require separate application containers.
See [the static hosting guide](../deploy/docs/README.md) for routing, two-release
retention, verification and rollback.

## Release history

The Changelog navigation and each package guide link to localized release pages
under `docs/<language>/changelog/`. Core and workspace package pages include their
corresponding `CHANGELOG*.md` files at build time, so publishing updated notes
does not require copying them into website pages. Keep the latest-version links
in `docs/<language>/changelog.md` aligned when preparing a release.

DevTools is maintained in a separate repository. Update its two localized release
pages from that repository when integrating a DevTools release.
