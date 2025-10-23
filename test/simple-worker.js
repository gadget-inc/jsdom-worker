/* eslint-disable no-undef */
// Simple worker for testing file path loading
onmessage = (e) => {
	const result = e.data * 2;
	postMessage(result);
};

