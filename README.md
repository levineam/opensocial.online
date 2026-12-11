# Open Social — opensocial.online

The dedicated frontend repository for [opensocial.online](https://opensocial.online), starting with **0.17.4** (compact comments and inline reply threads).

The frontend previously lived in [Open-Social-Protocol](https://github.com/therexdev/Open-Social-Protocol/tree/5767e9fcd9b0d119e53dd14cc1de6bd237080f1b/apps/web). This repository contains the editable web client, the SDK and schemas it needs to build, and the original ready-to-upload 0.17.4 website files. Source provenance is recorded in [SOURCE.json](SOURCE.json).

| Path | Contents |
| --- | --- |
| `apps/web/` | React/TypeScript frontend, assets, tests, and Vite configuration |
| `packages/sdk/` | Local protocol SDK dependency, retained at the imported source version |
| `packages/proto/` | Local schemas and ABI dependency |
| `deployments/` | Public mainnet and testnet configuration |
| `site/` | Original upload-ready 0.17.4 release, including `.htaccess` and PHP link previews |
| `SITE-SHA256SUMS` | Checksums for the original files in `site/` |

Protocol contracts and backend services continue in the protocol repository. The frontend uses the existing deployed services.

## Development and builds

Use Node.js 22.12 or newer; `.nvmrc` selects Node 22.

```bash
npm ci
npm run dev
```

Build a production frontend from the repository root:

```bash
npm run build
```

The output is `apps/web/dist/`. The root build and development commands default to **mainnet**, using the public deployment manifest and the existing account, membership, media, chat, and sponsor services. `VITE_OSP_*` build variables can override the defaults; client configuration is public and must contain no secrets.

Run the existing SDK, schema, and frontend regression suites:

```bash
npm test
```

The production build also runs the shipped-site smoke check. After a build, `npm run preview` serves a local preview and `npm run package` creates the versioned upload ZIP under `releases/`.

## Upload to Hostinger

To upload the saved 0.17.4 release, copy the **contents of `site/`** directly into the domain's existing `public_html/`. Include the hidden `.htaccess` file. Keep the existing downloads and older hashed assets when updating an existing installation.

For later releases, run `npm ci` and `npm run build`, then upload the **contents of `apps/web/dist/`**. Update release metadata and the packaging script when changing the version. A source build does not replace the original snapshot in `site/`.

Apache/LiteSpeed must honor `.htaccess` for deep links. PHP 8.1 or newer is needed for `post-preview.php`, which generates crawler previews. The application is a static frontend; Node.js is used for building and local development. A static-only host needs equivalent routing and a server-side preview handler.

Only the built website belongs in `public_html/`. Keep source files, account exports, wallet keys, and private server configuration outside that directory.

This repository has no automatic deployment configured. Pushing code here does not update the live website.

## Preview in a subfolder

```bash
VITE_OSP_BASE_PATH=/dev/temp/DB568/ \
VITE_OSP_PUBLIC_SITE_URL=https://opensocial.online/dev/temp/DB568 \
npm run build
```

Upload `apps/web/dist/` contents directly into that folder. This still uses mainnet; a preview on the same domain shares its browser account storage.

The 0.17.4 feature and validation notes are in [docs/comment-threads-0.17.4.md](docs/comment-threads-0.17.4.md).
