import mitt from 'mitt';
import uuid from 'uuid-v4';
import fetch, { Response } from 'node-fetch';

// eslint-disable-next-line no-undef

const self = /** @type {globalThis} */ (
	typeof global === 'object'
		? global
		: typeof globalThis === 'object'
		? globalThis
		: this
);

// @ts-ignore-next-line
if (!self.URL) self.URL = {};

// @ts-ignore
let objects = /** @type {Map<any, string>} */ (self.URL.$$objects);

if (!objects) {
	objects = new Map();
	// @ts-ignore
	self.URL.$$objects = objects;
	self.URL.createObjectURL = blob => {
		let id = uuid();
		objects[id] = blob;
		return `blob:http://localhost/${id}`;
	};
	self.URL.revokeObjectURL = (url) => {
		let m = String(url).match(/^blob:http:\/\/localhost\/(.+)$/);
		if (m) delete objects[m[1]];
	};
}

if (!self.fetch || !('jsdomWorker' in self.fetch)) {
	let oldFetch = self.fetch || fetch;
	self.fetch = function (url, opts) {
		let _url = typeof url === 'object' ? url.url || url.href : url;
		if (_url.match(/^blob:/)) {
			return new Promise((resolve, reject) => {
				let fr = new FileReader();
				fr.onload = () => {
					let Res = self.Response || Response;
					resolve(new Res(fr.result, { status: 200, statusText: 'OK' }));
				};
				fr.onerror = () => {
					reject(fr.error);
				};
				let id = _url.match(/[^/]+$/)[0];
				fr.readAsText(objects[id]);
			});
		}
		return oldFetch.call(this, url, opts);
	};
	Object.defineProperty(self.fetch, 'jsdomWorker', {
		configurable: true,
		value: true,
	});
}

// @ts-ignore
if (!self.document) self.document = {};

function Event(type) {
	this.type = type;
}
Event.prototype.initEvent = Object;
if (!self.document.createEvent) {
	self.document.createEvent = function (type) {
		let Ctor = global[type] || Event;
		return new Ctor(type);
	};
}

// @ts-ignore
self.Worker = Worker;

/**
 * @param {string | URL} url
 * @param {object} [options = {}]
 */
function Worker(url, options) {
	let getScopeVar;
	/** @type {any[] | null} */
	let messageQueue = [];
	let inside = mitt();
	let outside = mitt();
	let terminated = false;
	let scope = {
		onmessage: null,
		dispatchEvent: inside.emit,
		addEventListener: inside.on,
		removeEventListener: inside.off,
		postMessage(data) {
			outside.emit('message', { data });
		},
		fetch: self.fetch,
		importScripts() {},
	};
	inside.on('message', e => {
		if (terminated) return;
		let f = scope.onmessage || getScopeVar('onmessage');
		if (f) f.call(scope, e);
	});
	this.addEventListener = outside.on;
	this.removeEventListener = outside.off;
	this.dispatchEvent = outside.emit;
	outside.on('message', e => {
		if (this.onmessage) this.onmessage(e);
	});
	this.onmessage = null;
	this.postMessage = data => {
		if (terminated) return;
		if (messageQueue != null) messageQueue.push(data);
		else inside.emit('message', { data });
	};
	this.terminate = () => {
		console.warn('Worker.prototype.terminate() not supported in jsdom-worker.');
		terminated = true;
		messageQueue = null;
	};

	/**
	 * Load and execute worker code
	 * @param {string} code
	 */
	const executeWorkerCode = (code) => {
		let vars = 'var self=this,global=self';
		for (let k in scope) vars += `,${k}=self.${k}`;
		getScopeVar = Function(
			vars +
				';\n' +
				code +
				'\nreturn function(n){return n=="onmessage"?onmessage:null;}'
		).call(scope);
		let q = messageQueue;
		messageQueue = null;
		if (q) q.forEach(this.postMessage);
	};

	/**
	 * Determine if URL is a local file path and load it through Jest transforms
	 */
	const loadWorker = async () => {
		let urlString = typeof url === 'string' ? url : url.href || url.toString();
		
		// Check if it's a blob URL - use fetch
		if (urlString.match(/^blob:/)) {
			let r = await self.fetch(urlString);
			let code = await r.text();
			return executeWorkerCode(code);
		}
		
		// Try to load as a local file through Jest's transform system
		try {
			// Handle various URL formats
			let filePath = urlString;
			
			// Strip file:// protocol if present
			if (filePath.startsWith('file://')) {
				filePath = filePath.slice(7);
			}
			
			// If it looks like an HTTP(S) URL, try fetching
			if (filePath.match(/^https?:/)) {
				let r = await self.fetch(urlString);
				let code = await r.text();
				return executeWorkerCode(code);
			}
			
			// Try to resolve and load the file path
			// This goes through Jest's transform pipeline
			const path = require('path');
			const fs = require('fs');
			
			let resolvedPath = filePath;
			
			// If path is relative, resolve it relative to the caller or CWD
			if (!path.isAbsolute(filePath)) {
				let callerDir = null;
				
				// Try to determine caller's directory from stack trace
				const stackTrace = new Error().stack;
				const stackLines = stackTrace.split('\n');
				
				// Look for the first stack frame that's not from jsdom-worker's dist files
				for (const line of stackLines) {
					// Match patterns like: "at /path/to/file.js:123:45" or "at functionName (/path/to/file.js:123:45)"
					const match = line.match(/\(([^)]+):\d+:\d+\)/);
					if (match) {
						const potentialCaller = match[1].trim();
						// Skip our dist files, node internals, and node_modules
						// But include test files and user code
						if (potentialCaller.startsWith('/') &&
								!potentialCaller.includes('/dist/jsdom-worker') &&
								!potentialCaller.includes('/src/index.js') &&
								!potentialCaller.startsWith('node:') &&
								!potentialCaller.startsWith('internal/') &&
								!potentialCaller.includes('node_modules')) {
							callerDir = path.dirname(potentialCaller);
							break;
						}
					}
				}
				
				// Try resolving relative to caller directory first
				if (callerDir) {
					resolvedPath = path.resolve(callerDir, filePath);
				} else {
					// Fallback to resolving relative to process.cwd()
					resolvedPath = path.resolve(process.cwd(), filePath);
				}
			}
			
			// Check if file exists
			if (fs.existsSync(resolvedPath)) {
				const isTypeScript = resolvedPath.endsWith('.ts') || resolvedPath.endsWith('.tsx');
				let transformedCode = null;
				
				// For TypeScript files, always use Babel transformation directly
				// since require() won't handle them without additional setup
				if (isTypeScript) {
					try {
						const rawCode = fs.readFileSync(resolvedPath, 'utf-8');
						const babel = require('@babel/core');
						const presets = [
							['@babel/preset-env', { targets: { node: 'current' } }],
							'@babel/preset-typescript'
						];
						
						const result = babel.transformSync(rawCode, {
							filename: resolvedPath,
							presets
						});
						transformedCode = result.code;
					} catch (babelErr) {
						console.error('Babel transform failed for TypeScript:', babelErr.message);
						throw new Error(`Failed to transform TypeScript worker: ${babelErr.message}`);
					}
				} else {
					// For JavaScript files, try to use Jest's transform via require()
					const Module = require('module');
					const originalCompile = Module.prototype._compile;
					
					Module.prototype._compile = function(content, filename) {
						if (filename === resolvedPath || filename.replace(/\\/g, '/') === resolvedPath.replace(/\\/g, '/')) {
							transformedCode = content;
						}
						return originalCompile.call(this, content, filename);
					};
					
					try {
						// Clear cache and require the file
						// This will trigger Jest's transformers for JS files
						delete require.cache[resolvedPath];
						require(resolvedPath);
					} catch (e) {
						// Execution might fail, but we should have captured the code
						if (!transformedCode) {
							// Fallback: just read the file
							transformedCode = fs.readFileSync(resolvedPath, 'utf-8');
						}
					} finally {
						Module.prototype._compile = originalCompile;
					}
				}
				
				if (transformedCode) {
					return executeWorkerCode(transformedCode);
				}
				
				// Final fallback: read raw file
				transformedCode = fs.readFileSync(resolvedPath, 'utf-8');
				return executeWorkerCode(transformedCode);
			}
			
			// If we get here, file doesn't exist - throw error
			throw new Error(`Worker file not found: ${resolvedPath}`);
			
		} catch (err) {
			// Log the actual error for debugging
			console.error('Worker load error:', err);
			throw err;
		}
	};

	loadWorker().catch(e => {
		outside.emit('error', e);
		console.error(e);
	});
}
