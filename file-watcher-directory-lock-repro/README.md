# VS Code file-watcher directory lock repro

Minimal Windows repro based on Microsoft's
[`vscode-extension-samples/helloworld-sample`](https://github.com/microsoft/vscode-extension-samples/tree/main/helloworld-sample).
It has no language server and no LSP dependencies.
It reduces the behavior reported in
[`microsoft/vscode-dotnettools#3449`](https://github.com/microsoft/vscode-dotnettools/issues/3449)
to one VS Code API call.

On activation, the extension makes one VS Code API call:

```ts
const watchedDirectory = vscode.Uri.joinPath(
	workspaceFolder.uri,
	'a',
	'b',
	'c'
);

const watcher = vscode.workspace.createFileSystemWatcher(
	new vscode.RelativePattern(watchedDirectory, '.editorconfig')
);
```

## Reproduce

1. On Windows, run `npm install` and `npm run compile`.
2. Open this folder in VS Code.
3. Press **F5** with **Run Extension** selected.
4. Wait for the Extension Development Host to open `repro-workspace`.
5. From a separate PowerShell prompt, run:

   ```powershell
   .\scripts\Test-Lock.ps1
   ```

The script reports:

```text
REPRODUCED: Windows denied renaming ...\repro-workspace\a\b
```

Renaming `a\b\c`, `.editorconfig`, or `Test.cs` succeeds. Closing the Extension
Development Host releases the handle and makes `a\b` renameable again.

Verified with VS Code 1.136.1 on Windows 11 (build 26200). VS Code's process
status identifies the owner as `file-watcher [1]`; no language-server process
is present.
