# Cloud Implementation Plan

> **Status:** GitHub validation passed — user setting up Azure Speech in Portal

## Goal

Run the birthday-video generation pipeline in GitHub Actions, using Azure Speech in Foundry Tools for regional spoken greetings, generated instrumental audio, and Playwright/FFmpeg rendering. Keep YouTube publishing disabled until credentials are configured and a generated video has been reviewed.

## Scope and decisions already established

- Cloud-first; no dependency on the user's PC for rendering.
- No singing-generation model or GPU service (ACE-Step is excluded).
- Prefer free tiers and official Microsoft, Google, and GitHub services.
- Initial output is a manually triggered workflow artifact, not an automatic public upload.
- YouTube uploads must default to private.
- Azure is a speech API dependency only; no Azure-hosted application, compute, or infrastructure deployment is planned.

## Current setup

- Source project: existing Birthday Video Factory project folder.
- GitHub CLI: authenticated.
- Azure CLI: not installed; Azure subscription and Speech resource/region have not been verified.
- Private GitHub repository: https://github.com/EliasWasinger/birthday-video-factory

## Work plan

1. Review and correct pipeline/workflow issues that block safe, repeatable dry runs.
2. Validate catalog structure, Python dependencies, Node renderer, and workflow configuration.
3. Create a private GitHub repository and push the verified project. **Complete.**
4. User creates/selects Azure Speech in Portal and configures GitHub Actions secrets. **Selected; pending user action.**
5. Run a manual dry-run for one test name/language; inspect generated artifacts before enabling uploads or schedules.
6. Configure YouTube OAuth and upload behavior only after the user explicitly approves that stage.

## Azure resource provisioning

No Azure deployment recipe or infrastructure-as-code is in scope. The user selected Azure Portal for Speech setup. No Azure resource has been created or modified here; subscription, region, F0 availability, and pricing must be confirmed in the Portal before use.

## Risks to resolve before first cloud run

- Resolved: workflow is manual-only; validation-only and dry-run are enabled by default; `safe_copyright_only` defaults to true.
- Resolved: the npm lockfile is committed and CI uses `npm ci`.
- Ensure queue items are not silently reprocessed; queue status is still ephemeral and scheduled publishing must remain disabled.
- Validate all catalog song/lyric/copyright metadata against authoritative sources before treating it as publishable.
- Keep personal names, API keys, OAuth tokens, and generated artifacts out of public source control.
- The GitHub Actions validation run passed: 32 catalog entries, both SSML escaping unit tests, and renderer syntax.
- Media generation is not yet verified; Azure Speech secrets are not configured. Python tests ran on GitHub Actions because Python is not installed locally.

## Approval boundary

Approved: repair and verify the project, create a **private** GitHub repository, and push the source. This does not authorize creating/changing Azure resources, setting YouTube OAuth credentials, uploading videos, or enabling scheduled/publication workflows.
