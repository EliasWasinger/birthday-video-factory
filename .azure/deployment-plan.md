# Cloud Implementation Plan

> **Status:** Approved — ready for GitHub validation

## Goal

Run the birthday-video generation pipeline in GitHub Actions, using Azure AI Speech for regional spoken greetings, generated instrumental audio, and Playwright/FFmpeg rendering. Keep YouTube publishing disabled until credentials are configured and a generated video has been reviewed.

## Scope and decisions already established

- Cloud-first; no dependency on the user's PC for rendering.
- No singing-generation model or GPU service (ACE-Step is excluded).
- Prefer free tiers and official Microsoft, Google, and GitHub services.
- Initial output is a manually triggered workflow artifact, not an automatic public upload.
- YouTube uploads must default to private.
- Azure is a speech API dependency only; no Azure-hosted application, compute, or infrastructure deployment is planned.

## Current setup

- Source project: existing Birthday Video Factory project folder.
- GitHub CLI: authenticated; the target repository was not found.
- Azure CLI: not installed; Azure subscription and Speech resource/region have not been verified.
- The project has an initialized Git repository but no commit or remote.

## Work plan

1. Review and correct pipeline/workflow issues that block safe, repeatable dry runs.
2. Validate catalog structure, Python dependencies, Node renderer, and workflow configuration.
3. Create a private GitHub repository and push the verified project.
4. Configure Azure Speech credentials and GitHub Actions secrets without exposing secret values in chat or source.
5. Run a manual dry-run for one test name/language; inspect generated artifacts before enabling uploads or schedules.
6. Configure YouTube OAuth and upload behavior only after the user explicitly approves that stage.

## Azure resource provisioning

No Azure deployment recipe or infrastructure-as-code is in scope. The user must choose/confirm the Azure subscription and region before any Speech resource is created or modified. Do not create Azure resources or incur charges without that confirmation.

## Risks to resolve before first cloud run

- Resolved: workflow is manual-only; validation-only and dry-run are enabled by default; `safe_copyright_only` defaults to true.
- Resolved: the npm lockfile is committed and CI uses `npm ci`.
- Ensure queue items are not silently reprocessed; queue status is still ephemeral and scheduled publishing must remain disabled.
- Validate all catalog song/lyric/copyright metadata against authoritative sources before treating it as publishable.
- Keep personal names, API keys, OAuth tokens, and generated artifacts out of public source control.
- The GitHub Actions validation run is still pending; Python is unavailable locally, so the standard-library unit tests have not run in this workspace.

## Approval boundary

Approved: repair and verify the project, create a **private** GitHub repository, and push the source. This does not authorize creating/changing Azure resources, setting YouTube OAuth credentials, uploading videos, or enabling scheduled/publication workflows.
