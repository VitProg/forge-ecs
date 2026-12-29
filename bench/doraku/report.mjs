/** Совместимая точка входа: обновляет только единый отчёт текущей версии. */
if (process.argv.includes('--allow-partial')) {
    throw new Error(
        'Актуальный отчёт требует полных серий; --allow-partial не поддерживается.',
    );
}

await import('../../docs/generate-test-report.mjs');
