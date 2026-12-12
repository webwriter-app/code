import { pythonAssets, pythonWorker } from "./python-assets";
import { createCodeWorker, requestWorker } from "../code-worker";
import type { CodeRunner, RunContext } from "../../components/code-template";
import type { PythonRequest } from "./pyodide.worker";

type PythonResponse = { error?: string; results?: string; value?: string; initializationError?: boolean };

let worker: Worker | undefined;
let queue = Promise.resolve();
const clients = new Set<AbortSignal>();
let pending: AbortController | undefined;

// Python cells in the same document share an interpreter, as before. Serialize
// runs so that globals and stdout belong to the right request.
function requestPython(
    request: Omit<PythonRequest, "assets">,
    context: RunContext,
    signal: AbortSignal,
): Promise<PythonResponse | undefined> {
    if (!clients.has(signal)) {
        clients.add(signal);
        signal.addEventListener(
            "abort",
            () => {
                clients.delete(signal);
                if (clients.size === 0) {
                    pending?.abort();
                    worker?.terminate();
                    worker = undefined;
                }
            },
            { once: true },
        );
    }

    const runPython = async (runtime: Worker, message: PythonRequest) => {
        try {
            // When a cell leaves during a run, keep the queue blocked until that
            // run finishes unless the last client has already stopped the worker.
            const lifetime = (pending = new AbortController());
            try {
                const response = await requestWorker<PythonResponse>(runtime, message, lifetime.signal);
                if (response.initializationError) throw new Error(response.error);
                return signal.aborted ? undefined : response;
            } finally {
                pending = undefined;
            }
        } catch (error) {
            runtime.terminate();
            if (worker === runtime) worker = undefined;
            throw error;
        }
    };

    const run = queue.then(async () => {
        signal.throwIfAborted();
        if (worker) return runPython(worker, request);

        return context.withRuntimeAssets([pythonWorker, ...pythonAssets], signal, async (assets) => {
            const [wasm, lock, stdlib] = pythonAssets.map(assets.asset);
            const source = await assets.asset(pythonWorker).text();
            signal.throwIfAborted();
            worker = createCodeWorker(source, true);
            return runPython(worker, { ...request, assets: { wasm, lock, stdlib } });
        });
    });
    queue = run.then(
        () => {},
        () => {},
    );
    return run;
}

export const execute: CodeRunner = async (code, context, signal) => {
    const response = await requestPython({ code, stdin: context.stdin, isolated: context.isolated }, context, signal);
    if (!response) return;
    const { error, results } = response;
    context.results =
        error === undefined
            ? [{ text: results ?? "" }]
            : [...(results ? [{ text: results }] : []), { text: error, color: "red", failed: true }];
};

/** Runs the program in new globals, then calls one of its functions with JSON arguments. */
export async function callFunction(
    code: string,
    name: string,
    args: unknown[],
    context: RunContext,
    signal: AbortSignal,
): Promise<{ value?: unknown; output: string; error?: string }> {
    const response = await requestPython(
        { code, isolated: true, call: { name, args: JSON.stringify(args) } },
        context,
        signal,
    );
    if (!response) throw signal.reason;
    const output = response.results ?? "";
    if (response.error !== undefined) return { output, error: response.error };
    return { output, value: JSON.parse(response.value ?? "null") };
}
