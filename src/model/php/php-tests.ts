/**
 * The program of a PHP code test: the program, then the test's code as PHP code. When the program ends outside
 * PHP code (after a closing `?>`), the test code gets an opening tag, so that it runs instead of being printed; an
 * opening tag of the test code itself is left out. A program without tags is PHP code (the cell adds `<?php`).
 */
export function appendPhpTest(program: string, code: string) {
    const test = code.replace(/^\s*<\?(?:php\b)?/, "");
    const opened = program.lastIndexOf("<?");
    const closed = program.lastIndexOf("?>");
    // PHP drops one line break right after `?>`, so the line break adds no output.
    return program + "\n" + (opened >= 0 && closed > opened ? "<?php\n" : "") + test;
}
