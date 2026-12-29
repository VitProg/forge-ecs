import { createChain2D, type Point2D } from '../../src/index.js';

function requireElement<T extends Element>(element: T | null, label: string): T {
    if (element === null) {
        throw new Error(`The Canvas example is missing its ${label} element.`);
    }

    return element;
}

const canvas = requireElement(
    document.querySelector<HTMLCanvasElement>('#arm'),
    'canvas',
);
const status = requireElement(
    document.querySelector<HTMLOutputElement>('#status'),
    'status',
);
const context = canvas.getContext('2d');

if (context === null) {
    throw new Error('Canvas 2D is not available in this browser.');
}

const drawingContext = context;

const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1.1, minAngle: -2.35, maxAngle: 2.35 },
        { length: 0.9, minAngle: -2.55, maxAngle: 2.55 },
        { length: 0.68, minAngle: -2.7, maxAngle: 2.7 },
    ],
});

let target: Point2D = { x: 1.7, y: 0.8 };
let activePointer: number | null = null;
let scale = 1;
let originX = 0;
let originY = 0;

function resizeCanvas(): void {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;

    canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio));
    canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
    drawingContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    scale = Math.min(bounds.width / 3.8, bounds.height / 3.1);
    originX = bounds.width * 0.5;
    originY = bounds.height * 0.55;

    if (target.x === 1.7 && target.y === 0.8) {
        target = { x: 1.55, y: 0.8 };
    }

    render();
}

function toWorld(clientX: number, clientY: number): Point2D {
    const bounds = canvas.getBoundingClientRect();

    return {
        x: (clientX - bounds.left - originX) / scale,
        y: (originY - (clientY - bounds.top)) / scale,
    };
}

function toCanvas(point: Point2D): Point2D {
    return {
        x: originX + point.x * scale,
        y: originY - point.y * scale,
    };
}

function render(): void {
    const bounds = canvas.getBoundingClientRect();

    drawingContext.clearRect(0, 0, bounds.width, bounds.height);
    drawingContext.strokeStyle = '#2c3c55';
    drawingContext.lineWidth = 1;
    drawingContext.beginPath();
    drawingContext.moveTo(0, originY);
    drawingContext.lineTo(bounds.width, originY);
    drawingContext.moveTo(originX, 0);
    drawingContext.lineTo(originX, bounds.height);
    drawingContext.stroke();

    const result = chain.solve(target, { maxIterations: 48, tolerance: 1e-4 });

    drawingContext.strokeStyle = '#66c4ff';
    drawingContext.lineWidth = 9;
    drawingContext.lineCap = 'round';
    drawingContext.lineJoin = 'round';
    drawingContext.beginPath();

    for (let index = 0; index < chain.jointCount; index += 1) {
        const point = toCanvas(chain.getJoint(index));

        if (index === 0) {
            drawingContext.moveTo(point.x, point.y);
        } else {
            drawingContext.lineTo(point.x, point.y);
        }
    }

    drawingContext.stroke();

    for (let index = 0; index < chain.jointCount; index += 1) {
        const point = toCanvas(chain.getJoint(index));

        drawingContext.fillStyle = index === 0 ? '#ffd166' : '#f5f8ff';
        drawingContext.beginPath();
        drawingContext.arc(point.x, point.y, index === 0 ? 8 : 6, 0, Math.PI * 2);
        drawingContext.fill();
    }

    const targetPoint = toCanvas(target);

    drawingContext.strokeStyle = '#ff758f';
    drawingContext.lineWidth = 3;
    drawingContext.beginPath();
    drawingContext.arc(targetPoint.x, targetPoint.y, 12, 0, Math.PI * 2);
    drawingContext.moveTo(targetPoint.x - 17, targetPoint.y);
    drawingContext.lineTo(targetPoint.x + 17, targetPoint.y);
    drawingContext.moveTo(targetPoint.x, targetPoint.y - 17);
    drawingContext.lineTo(targetPoint.x, targetPoint.y + 17);
    drawingContext.stroke();
    status.textContent = `${result.reached ? 'Reached' : 'Closest pose'} · error ${result.error.toFixed(4)} · ${result.iterations} iterations`;
}

canvas.addEventListener('pointerdown', (event: PointerEvent): void => {
    activePointer = event.pointerId;
    canvas.setPointerCapture(event.pointerId);
    target = toWorld(event.clientX, event.clientY);
    render();
});

canvas.addEventListener('pointermove', (event: PointerEvent): void => {
    if (activePointer !== event.pointerId) {
        return;
    }

    target = toWorld(event.clientX, event.clientY);
    render();
});

function releasePointer(event: PointerEvent): void {
    if (activePointer === event.pointerId) {
        activePointer = null;
    }
}

canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
