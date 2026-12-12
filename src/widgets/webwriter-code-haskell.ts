import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import { haskell } from "@codemirror/legacy-modes/mode/haskell";
import { customElement } from "lit/decorators.js";
import { runInWorker } from "../model/run-worker";
import { offlineRuntimeAssets, runtimeAssetURL } from "../model/runtime-assets";
import { Code, type RunCapture, type RunContext, type RunInput } from "../components/code-template";
import { haskellCompiler, haskellPackageIndex, haskellPackages, haskellWasm, haskellWorker } from "../model/haskell/haskell-assets";
import type { HaskellInput } from "../model/haskell/haskell.worker";
import { sourceConversions } from "../model/source-files";

const coreAssets = [haskellWorker, haskellCompiler, haskellWasm, haskellPackageIndex];

/** Runs a program in the Haskell worker: once with `stdin`, or once per input of `inputs`. */
async function runHaskell<Result>(
    code: string,
    request: { stdin?: string; inputs?: string[] },
    context: Pick<RunContext, "ownerDocument" | "withRuntimeAssets">,
    signal: AbortSignal,
) {
    return context.withRuntimeAssets(coreAssets, signal, async (runtime) => {
        const packageURLs = Object.fromEntries(
            haskellPackages.map((asset) => [asset.path.slice("haskell/".length), runtimeAssetURL(asset, context.ownerDocument)]),
        );
        const input: HaskellInput = {
            code,
            compiler: runtime.asset(haskellCompiler),
            wasm: runtime.asset(haskellWasm),
            packageIndex: runtime.asset(haskellPackageIndex),
            packageURLs,
            ...request,
        };
        // MicroHs's Emscripten loader uses importScripts in a worker.
        return runInWorker<Result>(await runtime.asset(haskellWorker).text(), input, signal, 120_000, true);
    });
}

/**
 * Runnable Haskell cell (MicroHs): write a single `Main` module with `main :: IO ()`; its text output is shown. Optional packages such as QuickCheck, Parsec and mtl load when imported. MicroHs supports extended Haskell 2010, with gaps including Template Haskell and type families. Canvas and audio APIs are not available.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-haskell")
export class WebwriterCodeHaskell extends Code {
    static convertFrom = sourceConversions("haskell").convertFrom;
    static convertTo = sourceConversions("haskell").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [...coreAssets, ...haskellPackages]);
    }

    constructor() {
        super({
            name: "Haskell",
            languageExtension: new LanguageSupport(StreamLanguage.define(haskell as unknown as StreamParser<unknown>)),
            execute: async (code, context, signal) => {
                const text = await runHaskell<string>(code, { stdin: context.stdin }, context, signal);
                context.results = [{ text }];
            },
        });
    }

    /** Loads the compiler once and runs once per input. */
    protected async runInputs(code: string, inputs: RunInput[], signal: AbortSignal): Promise<RunCapture[]> {
        const outputs = await runHaskell<(string | { text: string; failed: true })[]>(
            code,
            { inputs: inputs.map((input) => input.stdin) },
            this,
            signal,
        );
        return outputs.map((output) => (typeof output === "string" ? { output } : { output: "", error: output.text }));
    }
}
