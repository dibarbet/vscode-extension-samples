/* --------------------------------------------------------------------------------------------
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 * ------------------------------------------------------------------------------------------ */
import {
	createConnection,
	TextDocuments,
	Diagnostic,
	DiagnosticSeverity,
	ProposedFeatures,
	InitializeParams,
	DidChangeConfigurationNotification,
	CompletionItem,
	CompletionItemKind,
	TextDocumentPositionParams,
	TextDocumentSyncKind,
	InitializeResult,
	DocumentDiagnosticReportKind,
	type DocumentDiagnosticReport,
	type WorkspaceDocumentDiagnosticReport
} from 'vscode-languageserver/node';

import {
	TextDocument
} from 'vscode-languageserver-textdocument';

import { createHash } from 'crypto';
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { URI } from 'vscode-uri';
import { basename } from 'path';

// Create a connection for the server, using Node's IPC as a transport.
// Also include all preview / proposed LSP features.
const connection = createConnection(ProposedFeatures.all);

// Create a simple text document manager.
const documents = new TextDocuments(TextDocument);

let hasConfigurationCapability = false;
let hasWorkspaceFolderCapability = false;

connection.onInitialize((params: InitializeParams) => {
	const capabilities = params.capabilities;

	// Does the client support the `workspace/configuration` request?
	// If not, we fall back using global settings.
	hasConfigurationCapability = !!(
		capabilities.workspace && !!capabilities.workspace.configuration
	);
	hasWorkspaceFolderCapability = !!(
		capabilities.workspace && !!capabilities.workspace.workspaceFolders
	);

	const result: InitializeResult = {
		capabilities: {
			textDocumentSync: TextDocumentSyncKind.Incremental,
			// Tell the client that this server supports code completion.
			completionProvider: {
				resolveProvider: true
			},
			diagnosticProvider: {
				interFileDependencies: false,
				workspaceDiagnostics: true
			}
		}
	};
	if (hasWorkspaceFolderCapability) {
		result.capabilities.workspace = {
			workspaceFolders: {
				supported: true
			}
		};
	}
	return result;
});

connection.onInitialized(() => {
	if (hasConfigurationCapability) {
		// Register for all configuration changes.
		connection.client.register(DidChangeConfigurationNotification.type, undefined);
	}
	if (hasWorkspaceFolderCapability) {
		connection.workspace.onDidChangeWorkspaceFolders(_event => {
			connection.console.log('Workspace folder change event received.');
		});
	}
});

// Only keep settings for open documents
documents.onDidClose(_e => {
});



connection.languages.diagnostics.on(async (params) => {
	const document = documents.get(params.textDocument.uri);
	const fileName = basename(URI.parse(params.textDocument.uri).fsPath);
	const diagnostic: Diagnostic = {
		severity: DiagnosticSeverity.Information,
		range: {
			start: { line: 0, character: 0 },
			end: { line: 0, character: 1 }
		},
		message: `Document report ${fileName}`,
		source: 'ex'
	};

	console.log(`Document report ${fileName}`);

	return {
		kind: DocumentDiagnosticReportKind.Full,
		items: [diagnostic],
		resultId: document?.version.toString()
	} satisfies DocumentDiagnosticReport;
});

connection.languages.diagnostics.onWorkspace(async (_params, _token, _work, progress) => {
	const workspaceDiagnostics: WorkspaceDocumentDiagnosticReport[] = [];

	if (!progress) {
		throw new Error("Progress reporter is required for workspace diagnostics.");
	}

	const previousToResultId = new Map<string, string>();
	for (const prev of _params.previousResultIds) {
		previousToResultId.set(prev.uri, prev.value);
	}

	const folders = await connection.workspace.getWorkspaceFolders();
	for(const folder of folders || []) {
		const folderPath = URI.parse(folder.uri).fsPath;
		const files = await readdir(folderPath, { recursive: true });
		
		for (const file of files) {
			const fullPath = join(folderPath, file);
			const fileUri = URI.file(fullPath).toString();
			
			// Check if file is currently open in the editor
			const openDocument = documents.get(fileUri);
			
			if (!openDocument) {
				const fileContent = await readFile(fullPath, 'utf8');
				const fileHash = createHash('sha256').update(fileContent).digest('hex');
				
				const prevResultId = _params.previousResultIds.find(pr => pr.uri === fileUri)?.value;
				if (prevResultId && fileHash) {
					console.log(`Workspace report ${basename(file)} UNCHANGED`);
					workspaceDiagnostics.push({
						uri: fileUri,
						version: null, // File not open, no version tracking
						kind: DocumentDiagnosticReportKind.Unchanged,
						resultId: prevResultId
					});
					
				} else {
					console.log(`Workspace report ${basename(file)} CHANGED`);
					workspaceDiagnostics.push({
						uri: fileUri,
						version: null, // File not open, no version tracking
						kind: DocumentDiagnosticReportKind.Full,
						items: [{
							severity: DiagnosticSeverity.Information,
							range: {
								start: { line: 0, character: 0 },
								end: { line: 0, character: 1 }
							},

							message: `Workspace report ${basename(file)}`,
						}],
						resultId: fileHash
					});
				}

				
			}
		}
	}

	progress.report({ items: workspaceDiagnostics });

	const waitForChanges = new Promise<void>((resolve) => {
		documents.onDidChangeContent(() => {
			resolve();
		});
		documents.onDidOpen(() => {
			resolve();
		});
		documents.onDidClose(() => {
			resolve();
		});
	});

	await waitForChanges;
	
	return {
		items: []
	};
});

connection.onDidChangeWatchedFiles(_change => {
	// Monitored files have change in VSCode
	connection.console.log('We received a file change event');
});

// This handler provides the initial list of the completion items.
connection.onCompletion(
	(_textDocumentPosition: TextDocumentPositionParams): CompletionItem[] => {
		// The pass parameter contains the position of the text document in
		// which code complete got requested. For the example we ignore this
		// info and always provide the same completion items.
		return [
			{
				label: 'TypeScript',
				kind: CompletionItemKind.Text,
				data: 1
			},
			{
				label: 'JavaScript',
				kind: CompletionItemKind.Text,
				data: 2
			}
		];
	}
);

// This handler resolves additional information for the item selected in
// the completion list.
connection.onCompletionResolve(
	(item: CompletionItem): CompletionItem => {
		if (item.data === 1) {
			item.detail = 'TypeScript details';
			item.documentation = 'TypeScript documentation';
		} else if (item.data === 2) {
			item.detail = 'JavaScript details';
			item.documentation = 'JavaScript documentation';
		}
		return item;
	}
);

// Make the text document manager listen on the connection
// for open, change and close text document events
documents.listen(connection);

// Listen on the connection
connection.listen();
