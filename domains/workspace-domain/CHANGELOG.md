# Changelog

All notable changes to `@gentlemans-stack/workspace-domain` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.5.0 (unreleased)

### Added

- First release on npm, as compiled JavaScript with type declarations.
- `createWorkspaceDomainRepository` and `createInvitationDomainRepository`, the Mongoose repositories for workspaces and invitations.
- `getWorkspaceModel` and `getInvitationModel`, which bind the Mongoose models to a connection.
- `MemberAuditHook`, the type of the callback that receives member changes.
