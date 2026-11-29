# Releasing TeleDrive

The source repository is private. Releases are public through two channels:

- **`MaheshBroDev/TeleDrive-releases`** — a public repository that holds release notes and built
  assets only, never source. This is the download page.
- **`ghcr.io/maheshbrodev/teledrive`** — a public container image, tagged with the version and
  `latest`.

GitHub does not expose releases of a private repository to anonymous visitors, and it has no
per-release public switch. That is why the mirror exists.

## Cutting a release

1. Update `CHANGELOG.md` and the version in `package.json`.
2. Commit both, then tag and push:

   ```bash
   git tag -a v1.2.0 -m "1.2.0 — short summary"
   git push origin main --tags
   ```

3. The `Release` workflow runs on the tag and:
   - installs, runs `npm test`, and builds;
   - builds the production image and exports `teledrive-<version>-image.tar.gz`;
   - packages `teledrive-<version>-cli.tar.gz`;
   - writes `SHA256SUMS` and release notes from `CHANGELOG.md`;
   - pushes the image to GHCR as `<version>` and `latest`;
   - creates the release in this private repository;
   - mirrors the same release and assets to the public repository, if `RELEASES_TOKEN` is set.

To rebuild an existing tag, run the workflow manually with that tag:

```bash
gh workflow run release.yml -f tag=v1.1.0
gh run watch
```

## One-time setup for the public mirror

The built-in `GITHUB_TOKEN` can only write to the private repository. Create a fine-grained
personal access token:

- Resource owner: `MaheshBroDev`
- Repository access: only `TeleDrive-releases`
- Permissions: **Contents: Read and write**

Save it as the `RELEASES_TOKEN` secret in `MaheshBroDev/TeleDrive`. The workflow defaults the
mirror repository to `MaheshBroDev/TeleDrive-releases`; set a repository variable
`RELEASES_REPO` only if the mirror moves.

Without the secret the private release and the GHCR image still publish; only the public mirror
step is skipped (with a warning in the run log).

## Manual mirror

If the workflow could not reach the mirror, publish by hand:

```bash
gh release download v1.1.0 -R MaheshBroDev/TeleDrive -D dist/release --clobber
gh release create v1.1.0 -R MaheshBroDev/TeleDrive-releases \
  --title "TeleDrive 1.1.0" --notes-file dist/release/NOTES.md \
  dist/release/teledrive-*.tar.gz dist/release/SHA256SUMS
```

## Container image visibility

The first push creates the GHCR package as private because it comes from a private repository.
Set it public once:

<https://github.com/users/MaheshBroDev/packages/container/teledrive/settings>

After that, `docker pull ghcr.io/maheshbrodev/teledrive:latest` works without a GitHub login.

## Rules

- Never upload the source archive, `.git`, `.env`, or `data/` to the public mirror.
- Assets are limited to 2 GiB each; the image tarball is the largest and stays well below that.
- Keep the public mirror repository free of application code. It is a download page, not a fork.
