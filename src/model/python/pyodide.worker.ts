// The build places Pyodide's classic loader and Emscripten glue ahead of this adapter.
import type { loadPyodide } from "pyodide";
import { pyodideRoot } from "./python-assets";

type Pyodide = Awaited<ReturnType<typeof loadPyodide>>;
type PythonFunction = ((...args: unknown[]) => unknown) & { destroy?(): void };

let stdout = "";
let pyodide: Pyodide | undefined;
let helpers: { setStdin: PythonFunction; run: PythonFunction; call: PythonFunction } | undefined;
const networkFetch = globalThis.fetch.bind(globalThis);

/**
 * Fixed helpers. Standard input becomes a StringIO, so that `input()` and `sys.stdin` read it and a run
 * does not see what an earlier run left in the buffer. A test calls a function with arguments from JSON
 * and returns its result as JSON; neither the test's data nor the function name becomes Python code.
 */
const helperSource = `
import io, json, sys
from pyodide.code import eval_code_async

def set_stdin(text):
    sys.stdin = io.StringIO(text)

async def run_cell(namespace, source):
    # SystemExit escapes asyncio's task handling. Catch it inside the coroutine
    # so even a clean exit does not reach the browser's worker error handler.
    try:
        await eval_code_async(source, globals=namespace)
    except SystemExit as exit:
        return "" if exit.code is None or isinstance(exit.code, int) and exit.code == 0 else f"SystemExit: {exit}"

def call(namespace, name, arguments_json):
    function = namespace.get(name)
    if not callable(function):
        raise NameError(f"function '{name}' is not defined")
    return json.dumps(function(*json.loads(arguments_json)), allow_nan=False)
`;

function loadHelpers(python: Pyodide) {
    const scope = python.toPy({});
    python.runPython(helperSource, { globals: scope });
    helpers = { setStdin: scope.get("set_stdin"), run: scope.get("run_cell"), call: scope.get("call") };
    scope.destroy();
    return helpers;
}

export type PythonRequest = {
    code: string;
    assets?: { wasm: Blob; lock: Blob; stdlib: Blob };
    /** Standard input; default empty. */
    stdin?: string;
    /** Run in new globals instead of those that the Python cells of the document share (tests). */
    isolated?: boolean;
    /** Then call this function with JSON arguments and reply with its result as JSON in `value`. */
    call?: { name: string; args: string };
};

self.onmessage = async ({ data: { code, assets, stdin = "", isolated, call } }: MessageEvent<PythonRequest>) => {
    let scope: ReturnType<Pyodide["toPy"]> | undefined;
    try {
        if (!pyodide) {
            if (!assets) throw new Error("Python runtime assets are missing");
            const { wasm, lock, stdlib } = assets;
            const lockFileURL = URL.createObjectURL(lock);
            const stdLibURL = URL.createObjectURL(stdlib);
            globalThis.fetch = (input, init) => {
                const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
                if (url === pyodideRoot + "pyodide.asm.wasm") return Promise.resolve(new Response(wasm));
                return networkFetch(input, init);
            };
            try {
                pyodide = await (globalThis as typeof globalThis & { loadPyodide: typeof loadPyodide }).loadPyodide({
                    indexURL: pyodideRoot,
                    packageBaseUrl: pyodideRoot,
                    stdLibURL,
                    lockFileURL,
                });
            } finally {
                globalThis.fetch = networkFetch;
                URL.revokeObjectURL(lockFileURL);
                URL.revokeObjectURL(stdLibURL);
            }
            const decoder = new TextDecoder();
            pyodide.setStdout({
                write: (buffer: Uint8Array) => {
                    stdout += decoder.decode(buffer, { stream: true });
                    return buffer.length;
                },
            });
        }
        const { setStdin, run, call: callFunction } = helpers ?? loadHelpers(pyodide);
        setStdin(stdin);

        await pyodide.loadPackagesFromImports(code);
        // The run's time limit starts now, after loading the runtime and the packages.
        self.postMessage({ started: true });
        if (isolated) scope = pyodide.toPy({ __name__: "__main__" });
        const exit = await run(scope ?? pyodide.globals, code);
        if (typeof exit === "string") {
            flushOutput(pyodide);
            self.postMessage(exit ? { results: stdout, error: exit } : { results: stdout });
            return;
        }
        if (call) {
            const value = callFunction(scope ?? pyodide.globals, call.name, call.args) as string;
            flushOutput(pyodide);
            self.postMessage({ results: stdout, value });
            return;
        }
        flushOutput(pyodide);
        self.postMessage({ results: stdout });
    } catch (error) {
        if (pyodide) flushOutput(pyodide);
        // A test can also exit in the synchronous function call after the program has loaded.
        if (pyodide && (error as { type?: unknown }).type === "SystemExit" && exitedCleanly(pyodide)) {
            self.postMessage({ results: stdout });
            return;
        }
        self.postMessage({
            error: error instanceof Error ? error.message : String(error),
            // What the program printed before the exception.
            results: stdout,
            initializationError: !pyodide,
        });
    } finally {
        scope?.destroy();
        stdout = "";
    }
};

/** Writes what Python still buffers of the output. */
function flushOutput(python: Pyodide) {
    try {
        python.runPython("import sys\nsys.stdout.flush()");
    } catch {
        // A program that closed or replaced sys.stdout keeps what it wrote.
    }
}

/** Whether the SystemExit that ended the run has exit status 0: its code is None or the integer 0. */
function exitedCleanly(python: Pyodide) {
    const scope = python.toPy({});
    try {
        const check = "import sys\ncode = sys.last_exc.code\ncode is None or isinstance(code, int) and code == 0";
        return python.runPython(check, { globals: scope }) === true;
    } catch {
        return false;
    } finally {
        scope.destroy();
    }
}
