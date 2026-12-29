/** Compatible entry point that updates only the unified report for the current version. */
if (process.argv.includes('--allow-partial')) {
    throw new Error(
        'Актуальный отчёт требует полных серий; --allow-partial не поддерживается.',
    );
}

await import('../../scripts/docs/generate-test-report.mjs');
