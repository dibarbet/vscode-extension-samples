import * as path from 'path';
import * as vscode from 'vscode';

const configurationSection = 'filesystemWatcherStress';
const maximumWatcherCount = 1600;
const heartbeatIntervalMs = 100;

let stressWatchers: vscode.FileSystemWatcher[] = [];
let controlWatcher: vscode.FileSystemWatcher | undefined;
let heartbeat: NodeJS.Timeout | undefined;
let statusBar: vscode.StatusBarItem;
let output: vscode.OutputChannel;
let startedAt: number | undefined;
let expectedHeartbeat = 0;
let heartbeatTicks = 0;
let lagSamples: number[] = [];
let unexpectedPatternEvents = 0;
let artifactCreates = 0;
let artifactChanges = 0;
let artifactDeletes = 0;

export function activate(context: vscode.ExtensionContext) {
	statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
	statusBar.command = `${configurationSection}.showReport`;
	statusBar.show();
	output = vscode.window.createOutputChannel('File System Watcher Stress');

	context.subscriptions.push(
		statusBar,
		output,
		vscode.commands.registerCommand(`${configurationSection}.start`, startWatchers),
		vscode.commands.registerCommand(`${configurationSection}.stop`, () => stopWatchers(true)),
		vscode.commands.registerCommand(`${configurationSection}.showReport`, showReport)
	);

	startHeartbeat();
	updateStatusBar();

	const autoStart = vscode.workspace.getConfiguration(configurationSection).get<boolean>('autoStart', false);
	if (autoStart) {
		startWatchers();
	}
}

export function deactivate() {
	stopWatchers(false);
	if (heartbeat) {
		clearInterval(heartbeat);
		heartbeat = undefined;
	}
}

function startWatchers() {
	const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
	if (!workspaceFolder) {
		void vscode.window.showErrorMessage('Open the generated fixture folder before starting the watchers.');
		return;
	}

	stopWatchers(false);

	const configuredCount = vscode.workspace.getConfiguration(configurationSection).get<number>('watcherCount', 800);
	const watcherCount = Math.max(0, Math.min(maximumWatcherCount, Math.trunc(configuredCount)));
	const projectsPath = path.join(workspaceFolder.uri.fsPath, 'projects');

	for (let index = 0; index < watcherCount; index++) {
		const projectName = `project-${String(index).padStart(4, '0')}`;
		const pattern = new vscode.RelativePattern(path.join(projectsPath, projectName), '**/*.watcher-hit');
		const watcher = vscode.workspace.createFileSystemWatcher(pattern);
		watcher.onDidCreate(countUnexpectedPatternEvent);
		watcher.onDidChange(countUnexpectedPatternEvent);
		watcher.onDidDelete(countUnexpectedPatternEvent);
		stressWatchers.push(watcher);
	}

	controlWatcher = vscode.workspace.createFileSystemWatcher('**/artifacts/**/*.txt');
	controlWatcher.onDidCreate(() => artifactCreates++);
	controlWatcher.onDidChange(() => artifactChanges++);
	controlWatcher.onDidDelete(() => artifactDeletes++);

	resetMeasurements();
	startedAt = Date.now();
	updateStatusBar();
	void vscode.window.showInformationMessage(`Started ${watcherCount} nonmatching watchers and one artifacts control watcher.`);
}

function stopWatchers(showMessage: boolean) {
	for (const watcher of stressWatchers) {
		watcher.dispose();
	}
	stressWatchers = [];
	controlWatcher?.dispose();
	controlWatcher = undefined;
	startedAt = undefined;
	updateStatusBar();

	if (showMessage) {
		void vscode.window.showInformationMessage('Stopped all stress sample watchers.');
	}
}

function countUnexpectedPatternEvent() {
	unexpectedPatternEvents++;
}

function resetMeasurements() {
	lagSamples = [];
	unexpectedPatternEvents = 0;
	artifactCreates = 0;
	artifactChanges = 0;
	artifactDeletes = 0;
	expectedHeartbeat = Date.now() + heartbeatIntervalMs;
}

function startHeartbeat() {
	expectedHeartbeat = Date.now() + heartbeatIntervalMs;
	heartbeat = setInterval(() => {
		const now = Date.now();
		lagSamples.push(Math.max(0, now - expectedHeartbeat));
		expectedHeartbeat = now + heartbeatIntervalMs;
		heartbeatTicks++;
		if (heartbeatTicks % 5 === 0) {
			updateStatusBar();
		}
	}, heartbeatIntervalMs);
}

function updateStatusBar() {
	const latestLag = lagSamples.at(-1) ?? 0;
	const artifactEvents = artifactCreates + artifactChanges + artifactDeletes;
	const state = controlWatcher ? String(stressWatchers.length) : 'off';
	statusBar.text = `$(pulse) Watchers: ${state} | lag: ${latestLag} ms | events: ${artifactEvents}`;
	statusBar.tooltip = 'Show the file system watcher stress report';
}

function showReport() {
	const sortedLag = [...lagSamples].sort((left, right) => left - right);
	const totalLag = lagSamples.reduce((total, lag) => total + lag, 0);
	const averageLag = lagSamples.length === 0 ? 0 : totalLag / lagSamples.length;
	const percentileIndex = Math.max(0, Math.ceil(sortedLag.length * 0.95) - 1);
	const p95Lag = sortedLag[percentileIndex] ?? 0;
	const maximumLag = sortedLag.at(-1) ?? 0;
	const elapsedSeconds = startedAt ? (Date.now() - startedAt) / 1000 : 0;

	output.clear();
	output.appendLine('File System Watcher Stress Report');
	output.appendLine('=================================');
	output.appendLine(`Running: ${controlWatcher !== undefined}`);
	output.appendLine(`Stress watcher count: ${stressWatchers.length}`);
	output.appendLine(`Elapsed: ${elapsedSeconds.toFixed(1)} s`);
	output.appendLine(`Heartbeat samples: ${lagSamples.length}`);
	output.appendLine(`Event-loop lag latest/average/p95/max: ${(lagSamples.at(-1) ?? 0).toFixed(1)} / ${averageLag.toFixed(1)} / ${p95Lag.toFixed(1)} / ${maximumLag.toFixed(1)} ms`);
	output.appendLine(`Artifacts create/change/delete events: ${artifactCreates} / ${artifactChanges} / ${artifactDeletes}`);
	output.appendLine(`Unexpected nonmatching pattern events: ${unexpectedPatternEvents}`);
	output.show(true);
}
