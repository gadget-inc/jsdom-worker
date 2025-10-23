/* eslint-disable no-undef */
// TypeScript worker to test transform support
interface WorkerMessage {
	value: number;
	operation: 'add' | 'multiply';
}

interface WorkerResult {
	result: number;
	original: number;
}

const processMessage = (msg: WorkerMessage): WorkerResult => {
	const { value, operation } = msg;
	let result: number;
	
	if (operation === 'add') {
		result = value + 100;
	} else {
		result = value * 10;
	}
	
	return {
		result,
		original: value
	};
};

onmessage = (e: MessageEvent<WorkerMessage>) => {
	const output = processMessage(e.data);
	postMessage(output);
};

