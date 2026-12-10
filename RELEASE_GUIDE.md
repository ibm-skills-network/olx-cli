# Release Guide

Releases go to the public [npm registry](https://www.npmjs.com/package/@ibm-skills-network/olx-cli). A tag push publishes them. Nobody publishes from a workstation.

1. Open a pull request that bumps the version. `npm version` sets it in `package.json` and rewrites `README.md`:

   ```bash
   npm version <new_version> --no-git-tag-version
   ```

2. Merge it.
3. Tag the merge commit on `master` with the same version, prefixed with `v`, and push the tag:

   ```bash
   git tag v<new_version> <merge commit>
   git push origin v<new_version>
   ```

The `Publish package` workflow checks that the tag matches `package.json`. It then builds, lints, tests and runs `npm publish`. If the tag and the version differ, it stops before publishing.

npm only takes the publish because the package has a trusted publisher: this repository, `.github/workflows/publish.yml` and the `npm` environment. npm checks the run's GitHub OIDC token against that, so no npm token is stored anywhere. Change the trusted publisher on npmjs.com (package settings) or with `npm trust` if the workflow file or environment is renamed.

A version can be published once. npm does not let a version number be reused, even after an unpublish.
