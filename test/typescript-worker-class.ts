/* eslint-disable no-undef */
// TypeScript worker using classes to test transform support
class Calculator {
	private multiplier: number;
	
	constructor(multiplier: number = 2) {
		this.multiplier = multiplier;
	}
	
	calculate(input: number): number {
		return input * this.multiplier + 5;
	}
}

const calculator = new Calculator(3);

onmessage = (e: MessageEvent<number>) => {
	const result = calculator.calculate(e.data);
	postMessage(result);
};

