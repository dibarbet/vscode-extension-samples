'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const defaultFileCount = 50000;
const maximumFileCount = 100000;
const fileCount = parseCount(process.argv[2]);
const artifactsPath = path.join(__dirname, '..', 'fixture', 'artifacts');
const burstPath = path.join(artifactsPath, `burst-${Date.now()}-${process.pid}`);

async function main() {
	await fs.mkdir(burstPath, { recursive: true });

	const batchSize = 256;
	const startedAt = Date.now();
	for (let start = 0; start < fileCount; start += batchSize) {
		const end = Math.min(start + batchSize, fileCount);
		await Promise.all(Array.from({ length: end - start }, (_, offset) => {
			const index = start + offset;
			const fileName = `artifact-${String(index).padStart(6, '0')}.txt`;
			return fs.writeFile(path.join(burstPath, fileName), `artifact ${index}\n`);
		}));
	}

	console.log(`Created ${fileCount} files in ${Date.now() - startedAt} ms.`);
	console.log(burstPath);
}

function parseCount(value) {
	const count = value === undefined ? defaultFileCount : Number(value);
	if (!Number.isInteger(count) || count < 1 || count > maximumFileCount) {
		throw new Error(`File count must be an integer from 1 to ${maximumFileCount}.`);
	}
	return count;
}

main().catch(error => {
	console.error(error);
	process.exitCode = 1;
});
