'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const maximumProjectCount = 1600;
const projectCount = parseCount(process.argv[2], maximumProjectCount);
const fixturePath = path.join(__dirname, '..', 'fixture');
const projectsPath = path.join(fixturePath, 'projects');
const artifactsPath = path.join(fixturePath, 'artifacts');

async function main() {
	await fs.rm(projectsPath, { recursive: true, force: true });
	await fs.rm(artifactsPath, { recursive: true, force: true });
	await fs.mkdir(artifactsPath, { recursive: true });

	const batchSize = 64;
	for (let start = 0; start < projectCount; start += batchSize) {
		const end = Math.min(start + batchSize, projectCount);
		await Promise.all(Array.from({ length: end - start }, (_, offset) => createProject(start + offset)));
	}

	console.log(`Created ${projectCount} project-like directories in ${projectsPath}.`);
	console.log('Keep the Extension Development Host closed whenever this setup script runs.');
}

async function createProject(index) {
	const name = `project-${String(index).padStart(4, '0')}`;
	const projectPath = path.join(projectsPath, name);
	const sourcePath = path.join(projectPath, 'src');
	await fs.mkdir(sourcePath, { recursive: true });
	await Promise.all([
		fs.writeFile(path.join(projectPath, 'package.json'), `${JSON.stringify({ name, private: true }, null, '\t')}\n`),
		fs.writeFile(path.join(sourcePath, 'index.ts'), `export const projectName = '${name}';\n`)
	]);
}

function parseCount(value, fallback) {
	const count = value === undefined ? fallback : Number(value);
	if (!Number.isInteger(count) || count < 0 || count > maximumProjectCount) {
		throw new Error(`Project count must be an integer from 0 to ${maximumProjectCount}.`);
	}
	return count;
}

main().catch(error => {
	console.error(error);
	process.exitCode = 1;
});
