<p align="center">
  <img src="https://i.imgur.com/Xqla6Ia.jpg" width="1100">
</p>

# jsdom-worker

> _Lets you use Web Workers in Jest!_

This is an experimental implementation of the Web Worker API (specifically Dedicated Worker) for JSDOM.

It does not currently do any real threading, rather it implements the `Worker` interface but all work is done in the current thread. `jsdom-worker` runs wherever JSDOM runs, and does not require Node.

It supports both "inline" _(created via Blob)_ and standard _(loaded via URL)_ workers.

> **Hot Take:** this module likely works in the browser, where it could act as a simple inline worker "poorlyfill".

<a href="https://www.npmjs.org/package/jsdom-worker"><img src="https://img.shields.io/npm/v/jsdom-worker.svg?style=flat" alt="npm"></a> <a href="https://travis-ci.org/developit/jsdom-worker"><img src="https://travis-ci.org/developit/jsdom-worker.svg?branch=master" alt="travis"></a>

## Why?

Jest uses a JSDOM environment by default, which means it doesn't support Workers. This means it is impossible to test code that requires both NodeJS functionality _and_ Web Workers. `jsdom-worker` implements enough of the Worker spec that it is now possible to do so.

## Installation

`npm i jsdom-worker`

**Requirements:**
- Node.js 18+ (required for built-in fetch support)

## Example

```js
import 'jsdom-global/register';
import 'jsdom-worker';

let code = `onmessage = e => postMessage(e.data*2)`;
let worker = new Worker(URL.createObjectURL(new Blob([code])));
worker.onmessage = console.log;
worker.postMessage(5); // 10
```

## Usage with Jest

For single tests, simply add `import 'jsdom-worker'` to your module.

Otherwise, add it via the [setupFiles](https://facebook.github.io/jest/docs/en/configuration.html#setupfiles-array) Jest config option:

```js
{
  "setupFiles": [
    "jsdom-worker"
  ]
}
```

## TypeScript & Transform Support ✨

Workers can be loaded from **file paths** and will automatically go through Jest's transform pipeline! This means:

- ✅ TypeScript workers work ok
- ✅ Modern JavaScript (ES6+, async/await, etc.)
- ✅ Any code Jest can transform

```javascript
// Load worker from file path - transforms applied automatically!
const worker = new Worker('./my-worker.ts');
const worker = new Worker('./my-worker.js');

// Blob URLs still work as before
const code = `onmessage = e => postMessage(e.data*2)`;
const worker = new Worker(URL.createObjectURL(new Blob([code])));
```

### Jest Environment Setup (Required)

Since JSDOM doesn't expose Node's built-in `fetch` by default, you need to use a custom Jest environment. Create a file `test/jsdom-environment-with-fetch.js`:

```javascript
import JSDOMEnvironment from 'jest-environment-jsdom';
import { TextDecoder, TextEncoder } from 'util';

// https://github.com/jsdom/jsdom/issues/1724
export default class extends JSDOMEnvironment {
  constructor(...args) {
    super(...args);

    // Inject Node's built-in fetch into the JSDOM global
    this.global.fetch = fetch;
    this.global.Headers = Headers;
    this.global.Request = Request;
    this.global.Response = Response;

    // Add other useful Node.js globals
    this.global.TextEncoder = TextEncoder;
    this.global.TextDecoder = TextDecoder;
  }
}
```

Then configure Jest to use this custom environment:

```json
{
  "babel": {
    "presets": [
      ["@babel/preset-env", { "targets": { "node": "18" } }],
      "@babel/preset-typescript"
    ]
  },
  "jest": {
    "testEnvironment": "<rootDir>/test/jsdom-environment-with-fetch.js",
    "transform": {
      "^.+\\.(js|ts)$": "babel-jest"
    }
  },
  "devDependencies": {
    "@babel/preset-typescript": "^7.23.0",
    "babel-jest": "^29.0.1",
    "jest-environment-jsdom": "^29.0.1"
  }
}
```

## License

[MIT License](https://oss.ninja/mit/developit)
