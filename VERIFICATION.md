# Relay Roster verification

## What informed the build

The [installation record](toolkit-install.txt) and [revision lock](skills-lock.json) identify the AWS Amplify skill used with Codex. AI assistance included planning, implementation, testing and documentation. The following decisions can be checked against the pinned guidance and the corresponding implementation.

| AWS guidance | Build decision | How to verify |
| --- | --- | --- |
| [Static deployment](https://github.com/aws/agent-toolkit-for-aws/blob/aab2ced90d3e14d020b6d8924112920268eceb08/skills/core-skills/aws-amplify/references/getting-started.md) | Solve the schedule in the browser. Bundle the CSS and three local scripts in a single HTML page. | [Build script](build.cjs) and [page template](index.html). Load the built file offline. |
| [Application configuration](https://github.com/aws/agent-toolkit-for-aws/blob/aab2ced90d3e14d020b6d8924112920268eceb08/skills/core-skills/aws-amplify/references/core-app.md) | Use a clean install followed by tests and the static build for source deployments. | [Configuration](amplify.jsonc) and [release tests](release.test.js). |
| [Deployment inputs](https://github.com/aws/agent-toolkit-for-aws/blob/aab2ced90d3e14d020b6d8924112920268eceb08/skills/core-skills/aws-amplify/references/deployment-deploy.md) | Restrict build inputs and check the output directory before release. | [Upload rules](.amplifyignore) and [offline verifier](preflight.cjs). |

## Repeat the check

Run `npm run preflight` from the app folder. It uses two fresh temporary directories and npm offline. Then run `npm run build` to create the standalone page. Verify the checksum with `shasum -a 256 dist/index.html` on macOS or `sha256sum dist/index.html` on Linux.

Recorded on 31 December 2026 with Node 24.12.0 and npm 11.6.2.

| Check | Result |
| --- | --- |
| Offline builds | Two identical pages from 14 source inputs |
| Tests | 28 passed in each clean directory, zero failed or skipped |
| Page | 26,534 bytes |
| SHA-256 | `77442641ff14bcfd1c539c9c8f340bb15dc0b9f600ef1c94aa5213f43ddc08d8` |

The [schedule tests](changes.test.js) vary the duration of 80 seeded rosters from half an hour to eight hours. Across the 1,280 combinations, all 1,126 suggested improvements matched the gain after applying the proposed change. Empty rows had no effect on coverage.

## Try the same checks in a browser

1. Open the sample. The initial count is 23 of 24. Select **+ Add person** twice. Each new row starts off duty, receives keyboard focus and leaves the gap open. Undo twice.
2. Set the event duration to three hours. All four names should remain. Two rows are outside the event. Return to six hours and check that Ravi is still available from 13:30 to 16:00.
3. Preview the earlier start. The proposed count is 24 of 24 and the page marks the change as unconfirmed. Discard the preview to return to 23. Preview again, confirm the fictional change and then undo it. The original gap returns.

These checks passed against the local static output in Chrome. Repeat them at the hosted URL after deployment to check that the published page matches the tested build.
