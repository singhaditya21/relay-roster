# Relay Roster

A volunteer coordinator can find the most useful half-hour change to ask for before circulating a shift plan. The example is a fictional cooling room with two positions between 10:00 and 16:00. Everyone has one uninterrupted shift at most. Select **Try this change** for a hypothetical earlier start for Ravi. Coverage rises from 23 to 24 of the 24 person half-hours. The preview leaves the agreed hours intact and clearly marks the export as unconfirmed. **Discard preview** returns to the original hours. Only select **I confirmed availability** after checking with the volunteer. **Undo** reverses a confirmed change. Names that match receive distinct labels.

## Run locally

Use Node 20 or later. There are no third-party dependencies.

~~~sh
npm ci --ignore-scripts
npm test
npm run build
~~~

Open the generated file at dist/index.html directly in a browser, or serve that directory on loopback. Edit event hours, choose one or two positions and enter up to six volunteers with a maximum shift each. Times are local in 30-minute steps. The longest event is eight hours. A +1 marks times on the following day.

New volunteers start **Off duty**. Set their availability and choose a positive **Max shift** to count them. Changing the event start moves everyone’s hours by the same amount. Shortening an event preserves names, availability and shift limits. The planner counts only hours within the event, so extending it again brings the original windows back. Undo retains up to 30 changes in this tab.

The assigned blocks and remaining gaps update as the roster changes. Each suggestion reruns the exact planner with one boundary extended by half an hour. For equal gains, the planner prefers fewer intervals that lose coverage, then fewer changed shifts. Review all changed assignments. The app never extends the agreed shift limit. Changing availability is a simulation and must be confirmed with the person before use. It does not send messages. Save plan exports a plain-text handover. There is no reload from that export. The app stores no participant information outside this tab. Exports and printouts contain entered names.

The [algorithm](ENGINE.md) maximizes coverage first, then minimizes assigned headcount, then balances shift lengths among selected people. Roster order can break ties. It does not model roles, qualifications, regulations, breaks, travel or recurring schedules. Confirm all requirements independently. The example uses fictional names.

## Verify a static release offline

Run `npm run preflight` in this folder with Node 20+ and npm. It checks the Amplify source allowlist and this project’s build settings, then runs the install, tests and build in two temporary directories with npm offline. Both builds must produce the same single `dist/index.html`. If a local build exists, its bytes must match too. The command prints a SHA-256 digest, removes its temporary copies and makes no AWS calls.

The build stops if `dist` contains extra files or links. Inspect unexpected entries before moving them out of the output folder. For an outdated page, run `npm run build` and repeat the check. Keep `.amplifyignore` and the source list in `preflight.cjs` in sync when adding build inputs. Keep `amplify.jsonc` in plain JSON syntax for the verifier.

This checks a local reproduction of the configured source build. It does not inspect the contents of unrelated files, detect sensitive text pasted into approved assets or prove that the deployed site is reachable.

## Build evidence

[Build decisions, checksums and browser checks](VERIFICATION.md) document how the Amplify skill guided the implementation.

[Installation record](toolkit-install.txt) and [lock](skills-lock.json) identify the project-local AWS Agent Toolkit skill. The installed Gen 3 guide informed the static build and release boundary.

* The static export guidance in getting-started.md led to a single HTML artifact with embedded local CSS and JavaScript. There is no framework adapter, database or server.
* The [Gen 3 configuration](amplify.jsonc) sets deploy.output_directory to dist and runs the tests before packaging. A source build uses the clean install defined in the lockfile. For a prebuilt upload only the final HTML page is needed.
* Following core-app.md and deployment-deploy.md, [.amplifyignore](.amplifyignore) excludes local skill files, evidence, previews and secret files. The bundler copies only four specified assets into the page template. Only the app folder belongs in a hosting project.

No AWS account, cloud setup or GPU is required to try the planner. For [prebuilt Amplify hosting](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html), verify the build first and upload only the contents of `dist`. Put `index.html` at the root of the archive.

## License

[MIT](LICENSE). See [verification notes](VERIFICATION.md) for test results and the role of AI-assisted development.
