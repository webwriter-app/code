import { PHP, loadPHPRuntime } from "@php-wasm/universal";
// This loader is shipped by WordPress Playground alongside the Asyncify binary.
// @ts-expect-error The low-level Emscripten file has no public type declaration.
import { init, dependencyFilename, dependenciesTotalSize } from "@php-wasm/web-8-4/asyncify/php_8_4.js";
import { perInput, replyWithResult, type InputRequest } from "../run-worker";

// php-wasm runs PHP as a web server would, without the CLI's STDIN constant; this file of the
// auto_prepend_file directory defines it for `fgets(STDIN)`, `fscanf(STDIN, …)` and the like.
const stdinConstant = "<?php if (!defined('STDIN')) define('STDIN', fopen('php://stdin', 'r'));\n";

replyWithResult(async ({ code, assets: [wasm], ...input }: { code: string; assets: Blob[] } & InputRequest) => {
    const wasmBinary = await wasm.arrayBuffer();
    return perInput(input, async (stdin) => {
        // Emscripten reads standard input through this function, one byte at a time; null is end of file.
        const bytes = new TextEncoder().encode(stdin);
        let position = 0;
        const runtime = await loadPHPRuntime(
            { init, dependencyFilename, dependenciesTotalSize, phpWasmAsyncMode: "asyncify" },
            { wasmBinary, stdin: () => (position < bytes.length ? bytes[position++] : null) },
        );
        const php = new PHP(runtime);
        php.mkdir("/internal/shared/preload");
        php.writeFile("/internal/shared/preload/webwriter-stdin.php", stdinConstant);
        const response = await php.run({ code: /^\s*<\?/.test(code) ? code : "<?php\n" + code });
        // PHP.run() rejects a nonzero exit code, so a returned response belongs to a run that succeeded.
        return { text: response.text + response.errors };
    });
});
