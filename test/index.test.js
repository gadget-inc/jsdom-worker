import 'jsdom-worker';

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const sleep = t =>
	new Promise(r => {
		setTimeout(r, t);
	});

describe('jsdom-worker', () => {
	it('should work with blob URLs', async () => {
		let code = `onmessage = e => { postMessage(e.data*2) }`;
		let worker = new Worker(URL.createObjectURL(new Blob([code])));
		worker.onmessage = jest.fn();
		worker.postMessage(5);
		await sleep(10);
		expect(worker.onmessage).toHaveBeenCalledWith({ data: 10 });
	});

	it('should work with blobs using importScripts', async () => {
		const mod = fs.readFileSync(path.join(__dirname, './module.js'), 'utf-8');
		const code = fs.readFileSync(path.join(__dirname, './worker.js'), 'utf-8');
		const worker = new Worker(URL.createObjectURL(new Blob([mod + code])));
		worker.onmessage = jest.fn();
		worker.postMessage(0);
		await sleep(10);
		expect(worker.onmessage).toHaveBeenCalledWith({ data: 'test' });
	});

	it('should work with IIFE', async () => {
		const n = Math.random();
		const code = `(function(n){ onmessage = e => { postMessage(n) } })(${n})`;
		const worker = new Worker(URL.createObjectURL(new Blob([code])));
		worker.onmessage = jest.fn();
		worker.postMessage({ hi: 'bye' });
		await sleep(10);
		expect(worker.onmessage).toHaveBeenCalledWith({ data: n });
	});

	it('should load a worker from a string file path', async () => {
		const workerPath = path.join(__dirname, './simple-worker.js');
		const worker = new Worker(workerPath);
		worker.onmessage = jest.fn();
		worker.postMessage(5);
		await sleep(50);
		expect(worker.onmessage).toHaveBeenCalledWith({ data: 10 });
	});

	it('should load a worker from a URL object to a local file path', async () => {
		const workerPath = path.join(__dirname, './simple-worker.js');
		const workerUrl = pathToFileURL(workerPath);
		const worker = new Worker(workerUrl);
		worker.onmessage = jest.fn();
		worker.postMessage(7);
		await sleep(50);
		expect(worker.onmessage).toHaveBeenCalledWith({ data: 14 });
	});

	it('should load TypeScript worker with interfaces and types', async () => {
		const workerPath = path.join(__dirname, './typescript-worker.ts');
		const worker = new Worker(workerPath);
		worker.onmessage = jest.fn();
		
		worker.postMessage({ value: 5, operation: 'add' });
		await sleep(50);
		expect(worker.onmessage).toHaveBeenCalledWith({
			data: { result: 105, original: 5 }
		});
		
		worker.onmessage = jest.fn();
		worker.postMessage({ value: 8, operation: 'multiply' });
		await sleep(50);
		expect(worker.onmessage).toHaveBeenCalledWith({
			data: { result: 80, original: 8 }
		});
	});

	it('should load TypeScript worker with class syntax', async () => {
		const workerPath = path.join(__dirname, './typescript-worker-class.ts');
		const worker = new Worker(workerPath);
		worker.onmessage = jest.fn();
		
		worker.postMessage(10);
		await sleep(50);
		// 10 * 3 + 5 = 35
		expect(worker.onmessage).toHaveBeenCalledWith({ data: 35 });
	});

	it('should handle TypeScript worker with relative path', async () => {
		// Test relative .ts path resolution
		const worker = new Worker('./typescript-worker.ts');
		worker.onmessage = jest.fn();
		
		worker.postMessage({ value: 3, operation: 'multiply' });
		await sleep(50);
		expect(worker.onmessage).toHaveBeenCalledWith({
			data: { result: 30, original: 3 }
		});
	});
});
