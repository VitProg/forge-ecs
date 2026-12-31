import assert from 'node:assert/strict';
import test from 'node:test';
import { createPointerSelectionGesture } from '../dist/src/pointer-selection.js';

const sample = (pointerId, x, y) => {
    return { pointerId, x, y };
};

test('selects only a matching pointer up inside the configured threshold', () => {
    const gesture = createPointerSelectionGesture(5);

    gesture.pointerDown(sample(7, 10, 10));
    assert.equal(gesture.pointerUp(sample(8, 10, 10)), false);
    assert.equal(gesture.pointerUp(sample(7, 15, 10)), true);
});

test('permanently suppresses a gesture after threshold movement or cancellation', () => {
    const gesture = createPointerSelectionGesture(5);

    gesture.pointerDown(sample(1, 0, 0));
    gesture.pointerMove(sample(1, 6, 0));
    gesture.pointerMove(sample(1, 0, 0));
    assert.equal(gesture.pointerUp(sample(1, 0, 0)), false);

    gesture.pointerDown(sample(2, 0, 0));
    gesture.pointerCancel(2);
    assert.equal(gesture.pointerUp(sample(2, 0, 0)), false);
});

test('cancels overlapping pointers so a pinch does not turn into a selection', () => {
    const gesture = createPointerSelectionGesture();

    gesture.pointerDown(sample(1, 0, 0));
    gesture.pointerDown(sample(2, 1, 1));
    assert.equal(gesture.pointerUp(sample(1, 0, 0)), false);
    assert.equal(gesture.pointerUp(sample(2, 1, 1)), false);
});

test('rejects invalid movement thresholds', () => {
    assert.throws(() => {
        return createPointerSelectionGesture(-1);
    }, RangeError);
    assert.throws(() => {
        return createPointerSelectionGesture(Number.NaN);
    }, RangeError);
});
