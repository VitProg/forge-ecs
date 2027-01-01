# Static hosting with Caddy

The documentation and City, Cubes, N-body, and Settlement demos are one static website.
The existing Caddy gateway serves files directly; no ForgeECS nginx service,
Compose project, application image, or server-side package install is required.
The gateway itself may run on the host or in an existing shared container.

## Build and delivery

From the repository root, run:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm site:demos
VITEPRESS_BASE=/ corepack pnpm site:build
```

The Pages workflow also uploads a complete `forge-ecs-static-site.tar.gz` artifact.
Only the built static files are delivered to the server. Keep checkouts,
`node_modules`, temporary archives and build caches off the deployment server.
See [the website build guide](../../site/README.md) for pinned demo revisions.

Use a directory layout such as:

```text
forge-ecs/
  releases/<release-id>/
  releases/<previous-id>/
  current -> releases/<release-id>
  previous -> releases/<previous-id>
  control/
```

Keep the current and previous static releases. `control/` holds deployment
metadata and routing backups outside the served document root. If Caddy runs in
a container, mount the parent directory read-only and use symlink targets within
that mount. The supplied include expects that mount at `/srv/sites/forge-ecs`.

## Switching releases

1. Unpack into a new release directory. Verify the archive checksum and run
   `scripts/docs/check-demo-assets.mjs` against its `demos/` directory.
2. Save the active Caddy include and record both symlink targets.
3. Prepare the new symlinks alongside the existing links and replace them with
   atomic renames on the same filesystem. Never unpack over `current`.
4. Install `forge-ecs.vikbite.eu.caddy` into the gateway's site includes. Its
   `security_headers` snippet is supplied by the existing platform configuration.
5. Validate the complete Caddy configuration before reloading it. A containerized
   gateway can run `caddy validate` and `caddy reload` via `docker exec`; do not
   restart the shared container or alter other sites.
6. Check public EN/RU/ES pages, all demos, JS/CSS MIME types, redirects,
   actual 404 responses, scene controls and DevTools renderer discovery.
7. Remove superseded releases only after acceptance, retaining `previous`.

The include resolves clean documentation URLs and canonicalizes trailing slashes
while preserving query parameters. It redirects standalone demo entry
URLs to `/showcase/...`, and continues serving versioned native modules under
`/demos/.../native/...`. HTML is revalidated; fingerprinted assets are immutable.
Missing assets are checked in `previous`, keeping already-open pages functional.
Only the old demo entry URLs redirect: do not redirect the entire `/demos/` tree.

## Rollback

For releases using the same routing scheme, atomically restore the previous
symlink targets. If the previous site uses a different routing scheme, restore
its saved static-only Caddy include too, validate and reload. Preserve a matching
routing configuration with the backup: rollback must not depend on removed
application containers or images. Verify public pages and scene assets again.

## Retiring container deployments

After the static site passes verification, stop the four old ForgeECS nginx
services and verify the site again before removing their containers. Remove only
unused images belonging to those services and their obsolete build directories.
Check that no other container, mount or service references a directory before
deleting it. The shared Caddy gateway, other applications, shared images, volumes
and global Docker build cache are outside this cleanup.
