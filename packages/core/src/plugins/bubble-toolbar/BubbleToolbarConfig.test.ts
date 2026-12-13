import { describe, expect, it } from 'vitest';
import { stateBuilder } from '../../test/TestUtils.js';
import { isOutsideCodeBlock } from './BubbleToolbarConfig.js';

function stateWith(selection: {
	readonly from: [string, number];
	readonly to: [string, number];
}) {
	return stateBuilder()
		.paragraph('Prose', 'p1')
		.block('code_block', 'let a = 1;', 'c1')
		.block('code_block', 'let b = 2;', 'c2')
		.paragraph('More', 'p2')
		.selection(
			{ blockId: selection.from[0], offset: selection.from[1] },
			{ blockId: selection.to[0], offset: selection.to[1] },
		)
		.schema(['paragraph', 'code_block'], ['bold'])
		.build();
}

describe('isOutsideCodeBlock', () => {
	it('allows a selection in ordinary text', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['p1', 0], to: ['p1', 5] }))).toBe(true);
	});

	it('hides for a selection inside one code block', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['c1', 0], to: ['c1', 3] }))).toBe(false);
	});

	it('hides for a selection spanning only code blocks', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['c1', 4], to: ['c2', 3] }))).toBe(false);
	});

	it('allows a selection that includes text outside the code blocks', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['p1', 2], to: ['c1', 3] }))).toBe(true);
		expect(isOutsideCodeBlock(stateWith({ from: ['c2', 2], to: ['p2', 2] }))).toBe(true);
	});

	it('ignores an empty part of a paragraph at the start of the range', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['p1', 5], to: ['c1', 3] }))).toBe(false);
	});

	it('does not restrict collapsed selections', () => {
		expect(isOutsideCodeBlock(stateWith({ from: ['c1', 2], to: ['c1', 2] }))).toBe(true);
	});
});
