# File System Watcher Stress Sample

This sample reproduces VS Code extension-host load caused by dispatching a large external file-creation burst to many nonmatching [`RelativePattern`](https://code.visualstudio.com/api/references/vscode-api#RelativePattern) file system watchers. It has no .NET, C#, Roslyn, or Dev Kit dependency, and the burst runs in a separate Node.js process rather than on the extension-host thread.

## VS Code API

### `vscode` module

- [`workspace.createFileSystemWatcher`](https://code.visualstudio.com/api/references/vscode-api#workspace.createFileSystemWatcher)
- [`RelativePattern`](https://code.visualstudio.com/api/references/vscode-api#RelativePattern)
- [`window.createStatusBarItem`](https://code.visualstudio.com/api/references/vscode-api#window.createStatusBarItem)
- [`window.createOutputChannel`](https://code.visualstudio.com/api/references/vscode-api#window.createOutputChannel)

### Contribution Points

- [`contributes.commands`](https://code.visualstudio.com/api/references/contribution-points#contributes.commands)
- [`contributes.configuration`](https://code.visualstudio.com/api/references/contribution-points#contributes.configuration)

### Activation Events

- [`workspaceContains:.watcher-stress-fixture`](https://code.visualstudio.com/api/references/activation-events#workspaceContains) activates the extension for the included fixture. Contributed commands also activate it on demand.

## Running the Sample

1. Open this sample folder in VS Code and run `npm install`.
2. Close every Extension Development Host window, then run `npm run setup` in the sample folder. This creates 1,600 project-like directories under `fixture/projects`; do not run setup while the fixture is being watched.
3. Press `F5` and choose **Run Watcher Stress Sample**. The new Extension Development Host opens `fixture` and automatically starts 1,600 watchers because its settings explicitly enable `filesystemWatcherStress.autoStart`.
4. The `RelativePattern` watchers are rooted in separate `projects/project-NNNN` directories. They match only `**/*.watcher-hit`, so files under the sibling `artifacts` directory must not match. **Watcher Stress: Start Watchers** remains available to reset and restart the run.
5. In the original development window, run `npm run burst -- 50000` or the **npm: burst** task. This separate Node.js process writes 50,000 files under `fixture/artifacts`.
6. In the Extension Development Host, run **Watcher Stress: Show Report**. The output reports watcher count, elapsed time, event-loop lag, artifacts control-watcher events, and unexpected nonmatching events. The unexpected count should remain zero.
7. Run **Watcher Stress: Stop Watchers** before changing configurations or ending the run.

The status bar shows the current watcher count, latest heartbeat lag, and total artifacts events. Lag is the delay beyond a 100 ms heartbeat interval; the report retains all samples for the current run and includes average, p95, and maximum values. Outside this marked fixture the extension remains inert unless a command activates it, and auto-start remains disabled unless `filesystemWatcherStress.autoStart` is explicitly set to `true`.

## Controls

The included fixture uses 1,600 watchers for a deterministic F5 reproduction. For a less aggressive run, set `filesystemWatcherStress.watcherCount` to `800` in `fixture/.vscode/settings.json`, then restart the watchers and repeat the burst. The contributed setting defaults to 800 outside the fixture.

For the zero-watcher control, set the watcher count to `0`, restart the watchers, and repeat the burst. The artifacts control watcher remains active so the report still counts delivered events.

For the excluded-artifacts control, set:

```json
"files.watcherExclude": {
	"**/artifacts/**": true
}
```

Then reload the Extension Development Host, start the watchers, and run another burst. Compare this report with the default fixture setting, where the exclusion is `false`. With the exclusion enabled, artifacts events should be filtered before they reach the extension host.

The watcher-count setting accepts values from 0 through 1,600. Run `npm run setup -- <count>` with the Extension Development Host closed if a run needs a different number of generated project directories.

## Profiling

Run **Developer: Start Extension Host Profile** immediately before starting the external burst and stop the profile after the burst completes. In the CPU profile's call tree or bottom-up view, inspect the path through `extHostFileSystemEventService` to `glob` and `isEqualOrParent`. Compare profiles and reports for:

1. The included fixture's 1,600 nonmatching watchers.
2. The reduced 800-watcher run.
3. The zero-watcher control.
4. The 1,600-watcher run with `files.watcherExclude` enabled for `**/artifacts/**`.

Keep the burst size and watcher count unchanged between paired runs. Use a fresh burst directory each time (the burst script does this automatically), restart the watchers to reset counters, and record the report before stopping them.
