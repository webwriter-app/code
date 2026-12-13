import { str } from "@lit/localize";
import { pythonAssets, pythonWorker } from "./python-assets";
import { createCodeWorker } from "../code-worker";
import type { CodeRunner, RunContext } from "../../components/code-template";
import type { PythonRequest } from "./pyodide.worker";

type PythonResponse = { error?: string; results?: string; value?: string; initializationError?: boolean };

/** How long a Run and a test may run before the interpreter is stopped, in milliseconds. */
export const RUN_LIMIT = 120_000;
export const TEST_LIMIT = 10_000;

let worker: Worker | undefined;
/** Settles when the request before the next one has ended. */
let queue: Promise<void> = Promise.resolve();

/** Ends the interpreter. The next request starts a new one, without the names that cells defined. */
function stopWorker(runtime: Worker) {
    runtime.terminate();
    if (worker === runtime) worker = undefined;
}

const aborted = (signal: AbortSignal) =>
    new Promise<never>((_, reject) => {
        if (signal.aborted) reject(signal.reason);
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });

/**
 * Python cells in the same document share an interpreter, as before. Runs take turns, so that globals and stdout
 * belong to the right request; a request that is stopped while it waits leaves the queue at once.
 */
async function inTurn<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    const previous = queue;
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    queue = previous.then(() => mine);
    try {
        await Promise.race([previous, aborted(signal)]);
        return await work();
    } finally {
        release();
    }
}

/**
 * Sends one request to the interpreter. The time limit starts when the worker starts the program, after loading
 * the runtime and the packages it imports. Stop and the time limit end the worker, which is the only way to end
 * Python code that does not return (an interrupt buffer would need a cross-origin isolated page). Resolves to
 * undefined when the time limit ended the run.
 */
function request(runtime: Worker, message: PythonRequest, signal: AbortSignal, limit: number) {
    signal.throwIfAborted();
    return new Promise<PythonResponse | undefined>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const listeners = new AbortController();
        const finish = () => {
            clearTimeout(timer);
            listeners.abort();
            runtime.onmessage = runtime.onmessageerror = runtime.onerror = null;
        };
        const fail = (error: unknown) => {
            finish();
            stopWorker(runtime);
            reject(error);
        };
        runtime.onmessage = ({ data }: MessageEvent<PythonResponse & { started?: boolean }>) => {
            if (data.started) {
                timer = setTimeout(() => {
                    finish();
                    stopWorker(runtime);
                    resolve(undefined);
                }, limit);
                return;
            }
            finish();
            if (data.initializationError) {
                stopWorker(runtime);
                reject(new Error(data.error));
            } else resolve(data);
        };
        runtime.onmessageerror = () => fail(new Error("Could not read the Python runtime response"));
        runtime.onerror = (event) => {
            event.preventDefault();
            fail(new Error(event.message || "Could not start the Python runtime"));
        };
        signal.addEventListener("abort", () => fail(signal.reason), { signal: listeners.signal });
        runtime.postMessage(message);
    });
}

function requestPython(
    message: Omit<PythonRequest, "assets">,
    context: RunContext,
    signal: AbortSignal,
    limit: number,
): Promise<PythonResponse | undefined> {
    return inTurn(signal, async () => {
        signal.throwIfAborted();
        if (worker) return request(worker, message, signal, limit);
        return context.withRuntimeAssets([pythonWorker, ...pythonAssets], signal, async (assets) => {
            const [wasm, lock, stdlib] = pythonAssets.map(assets.asset);
            const source = await assets.asset(pythonWorker).text();
            signal.throwIfAborted();
            const runtime = (worker = createCodeWorker(source, true));
            return request(runtime, { ...message, assets: { wasm, lock, stdlib } }, signal, limit);
        });
    });
}

/** What the time limit leaves of a run: a note that the names of the Python cells are gone. */
function timeLimitText(context: Pick<RunContext, "msg">, test: boolean) {
    const stopped = test
        ? context.msg("The test took too long.")
        : context.msg(str`The program was stopped after ${RUN_LIMIT / 1000} seconds.`);
    return stopped + " " + context.msg("Python restarted: names that Python cells defined are gone.");
}

export const execute: CodeRunner = async (code, context, signal) => {
    const test = Boolean(context.isolated);
    const running = Boolean(worker);
    let response: PythonResponse | undefined;
    try {
        response = await requestPython(
            { code, stdin: context.stdin, isolated: context.isolated },
            context,
            signal,
            test ? TEST_LIMIT : RUN_LIMIT,
        );
    } catch (error) {
        // Stop ended the interpreter: say so when the cells had one.
        if (signal.aborted && running && !worker && !test) {
            context.results = [{ text: context.msg("Python restarted: names that Python cells defined are gone.") }];
        }
        throw error;
    }
    if (!response) {
        context.results = [{ text: timeLimitText(context, test), color: "red", failed: true }];
        return;
    }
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
        TEST_LIMIT,
    );
    if (!response) return { output: "", error: timeLimitText(context, true) };
    const output = response.results ?? "";
    if (response.error !== undefined) return { output, error: response.error };
    return { output, value: JSON.parse(response.value ?? "null") };
}
