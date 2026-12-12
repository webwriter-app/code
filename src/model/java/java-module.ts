import { javaClasslib, javaCompiler, javaCompilerWorker, javaRunnerWorker, javaSdk } from "./java-assets";
import { createCodeWorker, requestWorker } from "../code-worker";
import type { CodeRunner, Diagnostic, RunCapture, RunContext, TextResult } from "../../components/code-template";
import type { JavaDiagnostic } from "./teavm-types";
import { entryClass, entryFile, entrySource, helperSources, lineAndColumn, packageOf, prepareProgram } from "./java-stdin";

const mainClassOf = (code: string) => code.match(/public\s+class\s+([A-Za-z_$][A-Za-z0-9_$]*)/)?.[1];

type Compiled = { wasm: Uint8Array; runner: string } | { diagnostics: Diagnostic[] };

/**
 * Compiles the program with the standard input helpers (java-stdin.ts) to a WebAssembly module that starts at
 * the entry class, or returns the compiler errors, at their places in the program as written.
 */
async function compileJava(
    code: string,
    context: Pick<RunContext, "withRuntimeAssets">,
    signal: AbortSignal,
): Promise<Compiled> {
    const mainClass = mainClassOf(code);
    if (!mainClass) {
        return {
            diagnostics: [
                {
                    message:
                        "Public class not found, please define a public class like this:\n  public class <ClassName> { ... }",
                },
            ],
        };
    }
    const packageName = packageOf(code);
    const { source, sourceOffset } = prepareProgram(code);
    const programFile = `${mainClass}.java`;
    const sources = [
        { path: programFile, content: source },
        { path: entryFile, content: entrySource(packageName ? `${packageName}.${mainClass}` : mainClass) },
        ...Object.entries(helperSources).map(([path, content]) => ({ path, content })),
    ];
    return context.withRuntimeAssets(
        [javaCompilerWorker, javaRunnerWorker, javaCompiler, javaSdk, javaClasslib],
        signal,
        async (runtime): Promise<Compiled> => {
            const [compilerSource, runner] = await Promise.all([
                runtime.asset(javaCompilerWorker).text(),
                runtime.asset(javaRunnerWorker).text(),
            ]);
            const assets = {
                wasm: runtime.asset(javaCompiler),
                sdk: runtime.asset(javaSdk),
                classlib: runtime.asset(javaClasslib),
            };
            signal.throwIfAborted();
            const compiler = createCodeWorker(compilerSource);
            try {
                const response = await requestWorker<{
                    wasm: Uint8Array;
                    diagnostics?: JavaDiagnostic[];
                    error?: string;
                }>(compiler, { sources, mainClass: entryClass, assets }, signal);
                if (response.error) throw new Error(response.error);
                if (response.diagnostics) {
                    const errors = response.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
                    // The entry class fails to compile only when the program has no main method it can call.
                    if (errors.some((diagnostic) => diagnostic.fileName?.endsWith(entryFile))) {
                        return {
                            diagnostics: [
                                {
                                    message: `Error: Main method not found in class ${mainClass}, please define the main method as:\n  public static void main(String[] args)`,
                                },
                            ],
                        };
                    }
                    return {
                        diagnostics: errors.map((diagnostic): Diagnostic => {
                            if (!diagnostic.fileName?.endsWith(programFile) || !(diagnostic.startPosition >= 0)) {
                                return { message: diagnostic.message };
                            }
                            const start = sourceOffset(diagnostic.startPosition);
                            return { message: diagnostic.message, start, ...lineAndColumn(code, start) };
                        }),
                    };
                }
                return { wasm: response.wasm, runner };
            } finally {
                compiler.terminate();
            }
        },
    );
}

/** Runs a compiled program once with standard input, passing on each line of output as it comes. */
async function runCompiled(
    runner: string,
    wasm: Uint8Array,
    stdin: string,
    signal: AbortSignal,
    output: (result: TextResult) => void,
) {
    signal.throwIfAborted();
    const worker = createCodeWorker(runner);
    const listeners = new AbortController();
    try {
        await new Promise<void>((resolve, reject) => {
            worker.onmessage = ({ data }) => {
                if (data.type === "stdout" || data.type === "stderr") {
                    output({ text: data.data, color: data.type === "stderr" ? "red" : undefined });
                } else if (data.type === "terminated") {
                    if (data.error) output({ text: data.error, color: "red", failed: true });
                    resolve();
                }
            };
            worker.onerror = (event) => {
                event.preventDefault();
                reject(new Error(event.message || "Could not start the Java runtime"));
            };
            worker.onmessageerror = () => reject(new Error("Could not read the Java runtime response"));
            signal.addEventListener("abort", () => reject(signal.reason), { signal: listeners.signal });
            worker.postMessage({ wasm, stdin });
        });
    } finally {
        listeners.abort();
        worker.terminate();
    }
}

export const execute: CodeRunner = async (code, context, signal) => {
    const compiled = await compileJava(code, context, signal);
    if ("diagnostics" in compiled) {
        context.diagnostics = compiled.diagnostics;
        return;
    }
    await runCompiled(compiled.runner, compiled.wasm, context.stdin ?? "", signal, (result) => {
        context.results = [...context.results, result];
    });
};

/** Compiles once and runs once per standard input (tests). */
export async function runInputs(
    code: string,
    inputs: string[],
    context: Pick<RunContext, "withRuntimeAssets">,
    signal: AbortSignal,
): Promise<RunCapture[]> {
    const compiled = await compileJava(code, context, signal);
    if ("diagnostics" in compiled) {
        const error = compiled.diagnostics.map((diagnostic) => diagnostic.message).join("\n");
        return inputs.map(() => ({ output: "", error }));
    }
    const captures: RunCapture[] = [];
    for (const stdin of inputs) {
        const lines: TextResult[] = [];
        await runCompiled(compiled.runner, compiled.wasm, stdin, signal, (result) => lines.push(result));
        const output = lines.map((line) => line.text).join("\n");
        captures.push(lines.some((line) => line.failed) ? { output, failed: true } : { output });
    }
    return captures;
}
