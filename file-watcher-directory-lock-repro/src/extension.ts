import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
	const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
	if (!workspaceFolder) {
		throw new Error('Open the bundled repro-workspace before activating this extension.');
	}

	const watchedDirectory = vscode.Uri.joinPath(workspaceFolder.uri, 'a', 'b', 'c');
	const watcher = vscode.workspace.createFileSystemWatcher(
		new vscode.RelativePattern(watchedDirectory, '.editorconfig')
	);

	context.subscriptions.push(watcher);
	console.log(`Watching ${watchedDirectory.fsPath} for .editorconfig changes.`);
}
