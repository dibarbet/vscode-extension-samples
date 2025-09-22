/* --------------------------------------------------------------------------------------------
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 * ------------------------------------------------------------------------------------------ */
import {
	createConnection,
	TextDocuments,
	ProposedFeatures,
	InitializeParams,
	TextDocumentSyncKind,
	InitializeResult,
	SemanticTokensBuilder
} from 'vscode-languageserver/node';

import {
	TextDocument
} from 'vscode-languageserver-textdocument';

// Create a connection for the server, using Node's IPC as a transport.
// Also include all preview / proposed LSP features.
const connection = createConnection(ProposedFeatures.all);

// Create a simple text document manager.
const documents = new TextDocuments(TextDocument);

connection.onInitialize((_params: InitializeParams) => {
	const result: InitializeResult = {
		capabilities: {
			textDocumentSync: TextDocumentSyncKind.Incremental,
			// Tell the client that this server supports code completion.
		}
	};

	result.capabilities.semanticTokensProvider = {
		range: true,
		legend: {
			tokenTypes: tokenTypesLegend,
			tokenModifiers: tokenModifiersLegend
		},
		full: false,
	};

	result.capabilities.executeCommandProvider = {
		commands: ['languageServerExample.toggleSemanticTokensReadyAndRefresh']
	};

	return result;
});

let ready = false;

connection.onInitialized(() => {
});

connection.onExecuteCommand(async (params) => {
	if (params.command === 'languageServerExample.toggleSemanticTokensReadyAndRefresh') {
		ready = !ready;
		connection.console.log(`Refresh semantic tokens with ready = ${ready}`);
		connection.languages.semanticTokens.refresh();
	}
});

connection.languages.semanticTokens.onRange(async (params) => {
	connection.console.log('Semantic tokens range request');
	const document = documents.get(params.textDocument.uri);

	const allTokens = _parseText(document!.getText());

	const builder = new SemanticTokensBuilder();

	allTokens.forEach((token) => {
		if (!ready) {
			token.tokenType = 'comment';
		}

		builder.push(token.line, token.startCharacter, token.length, _encodeTokenType(token.tokenType), _encodeTokenModifiers(token.tokenModifiers));
	});

	if (!ready) {
		connection.console.log('Not ready - returning all comment');
	} else {
		connection.console.log('Ready - returning all tokens');
	}

	return builder.build();
});


const tokenTypesLegend = [
		'comment', 'string', 'keyword', 'number', 'regexp', 'operator', 'namespace',
		'type', 'struct', 'class', 'interface', 'enum', 'typeParameter', 'function',
		'method', 'decorator', 'macro', 'variable', 'parameter', 'property', 'label'
];
const tokenModifiersLegend = [
		'declaration', 'documentation', 'readonly', 'static', 'abstract', 'deprecated',
		'modification', 'async'
];

interface IParsedToken {
	line: number;
	startCharacter: number;
	length: number;
	tokenType: string;
	tokenModifiers: string[];
}

function _encodeTokenType(tokenType: string): number {
		if (tokenTypesLegend.includes(tokenType)) {
			return tokenTypesLegend.indexOf(tokenType);
		} else if (tokenType === 'notInLegend') {
			return tokenTypesLegend.length + 2;
		}
		return 0;
	}

function _encodeTokenModifiers(strTokenModifiers: string[]): number {
		let result = 0;
		for (const tokenModifier of strTokenModifiers) {
			if (tokenModifiersLegend.includes(tokenModifier)) {
				result = result | (1 << tokenModifiersLegend.indexOf(tokenModifier));
			} else if (tokenModifier === 'notInLegend') {
				result = result | (1 << tokenModifiersLegend.length + 2);
			}
		}
		return result;
	}

function _parseText(text: string): IParsedToken[] {
		const r: IParsedToken[] = [];
		const lines = text.split(/\r\n|\r|\n/);
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			let currentOffset = 0;
			do {
				const openOffset = line.indexOf('[', currentOffset);
				if (openOffset === -1) {
					break;
				}
				const closeOffset = line.indexOf(']', openOffset);
				if (closeOffset === -1) {
					break;
				}
				const tokenData = _parseTextToken(line.substring(openOffset + 1, closeOffset));
				r.push({
					line: i,
					startCharacter: openOffset + 1,
					length: closeOffset - openOffset - 1,
					tokenType: tokenData.tokenType,
					tokenModifiers: tokenData.tokenModifiers
				});
				currentOffset = closeOffset;
				// eslint-disable-next-line no-constant-condition
			} while (true);
		}
		return r;
	}

function _parseTextToken(text: string): { tokenType: string; tokenModifiers: string[]; } {
		const parts = text.split('.');
		return {
			tokenType: parts[0],
			tokenModifiers: parts.slice(1)
		};
	}

// Make the text document manager listen on the connection
// for open, change and close text document events
documents.listen(connection);

// Listen on the connection
connection.listen();
