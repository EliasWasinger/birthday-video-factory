# Birthday Video Factory

Cloud-first workflow for generating personalized birthday videos in 16:9 and 9:16 formats. GitHub Actions runs the pipeline; Azure AI Speech provides a regional spoken greeting, while generated instrumental music and on-screen lyrics accompany it. **The current design does not sing the lyrics.**

## Current rollout

- The workflow is manual-only; no schedule or automatic public uploads are enabled.
- `validate_only` defaults to `true`, so the first run checks the catalog, renderer syntax, and unit tests without requiring API credentials.
- To render a video, set `validate_only` to `false`, provide a name and language ID (for example `Ana` / `es-AR`), and keep `dry_run` set to `true`. Add `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` as GitHub Actions secrets first.
- The default copyright filter skips catalog entries marked `copyright_restricted`. This is not a legal clearance for entries marked `public_domain`; verify the song, lyrics, arrangement, and recording rights before publishing.
- Rendered files are uploaded as workflow artifacts and retained for seven days. Review them before considering any YouTube upload.

## Cloud services and secrets

1. Use a private GitHub repository for the project and its sample queue. Put credentials only in **Settings → Secrets and variables → Actions**; never commit them or paste them into chat.
2. Create or select a **Foundry resource for Speech** in the [Azure portal](https://portal.azure.com/#create/Microsoft.CognitiveServicesAIFoundry). The service is currently branded **Azure Speech in Foundry Tools**, so searching for the old name “Azure AI Speech” may not find it. Follow the [official text-to-speech quickstart](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/get-started-text-to-speech) to find the resource key and region. Microsoft's current [Speech pricing page](https://azure.microsoft.com/en-us/pricing/details/speech/) lists 0.5 million neural TTS characters/month for F0. Confirm the current free-tier eligibility, region, supported voice, and quota for your subscription before relying on it; pricing and terms can change.
3. Add `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` as repository secrets.
4. For the first workflow run, leave `validate_only: true`. For an audio/video dry run, set it to `false`, use a test name and language, and leave `dry_run: true`.

The optional Gemini TTS path is experimental and is not required for the initial Azure-based run.

Azure voice locales and available voices are listed in [Microsoft's Speech language and voice support documentation](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts). Locale-specific voices provide a regional speech variant; they do not guarantee singing or perfectly reproduce every local accent.

## YouTube publishing

YouTube upload is disabled by default (`dry_run: true`) and video privacy defaults to `private`. Do not turn off dry-run or add YouTube OAuth secrets until the generated content and the copyright status of each song have been reviewed. The current queue status is not persisted outside the workflow runner, so scheduled or repeated queue publishing must remain disabled until durable queue tracking is implemented.

## Local development

The cloud workflow installs Node.js, Python, Playwright Chromium, FFmpeg, FluidSynth, and fonts on an Ubuntu runner. Local rendering is optional and is not required to operate the pipeline.
