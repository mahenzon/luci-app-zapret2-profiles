# Release checklist

[По-русски](RELEASE.md) · [Build and test](DEVELOPMENT.en.md)

1. Match the version in `control/control` and both READMEs. Wait for **Build and test** to pass on `master`.
2. Push a new `v<version>` tag for that commit. Moving a tag or running the workflow manually creates no draft.
3. Open the draft from the job summary. Verify the IPK, ZIP, source archive and `SHA256SUMS`.
4. Add notes above the guide links in **Describe this release**, Russian first, then English. Click **Save draft**. Publish manually when ready.

Retry the original tag job to add missing assets. It preserves existing files, notes and published releases. Use a new version for the next release.
