import type { LanguageSupport } from "@codemirror/language";
import { Code, type LanguageModule, type RunCapture, type RunInput, type TextResult } from "./code-template";
import { runInWorker } from "../model/run-worker";
import type { RuntimeAsset } from "../model/runtime-assets";

/** Workers report `{ text, failed }`; an older embedded worker returned the text alone. */
const textResult = (output: TextResult | string) =>
    typeof output === "string" ? { text: output, failed: false } : output;

export abstract class TextRuntimeCode extends Code {
    private readonly worker: RuntimeAsset;
    private readonly assets: readonly RuntimeAsset[];
    private readonly language?: string;

    constructor(
        name: string,
        languageExtension: LanguageSupport,
        worker: RuntimeAsset,
        assets: readonly RuntimeAsset[],
        language?: string,
        options: Pick<LanguageModule, "appendTest"> = {},
    ) {
        super({
            ...options,
            name,
            languageExtension,
            execute: async (code, context, signal) => {
                await context.withRuntimeAssets([worker, ...assets], signal, async (runtime) => {
                    const options = { code, language, assets: assets.map(runtime.asset), stdin: context.stdin };
                    const output = await runInWorker<TextResult | string>(
                        await runtime.asset(worker).text(),
                        options,
                        signal,
                        120_000,
                    );
                    const { text, failed } = textResult(output);
                    context.results = [{ text, failed }];
                });
            },
        });
        this.worker = worker;
        this.assets = assets;
        this.language = language;
    }

    /** Compiles once and runs once per input. */
    protected async runInputs(code: string, inputs: RunInput[], signal: AbortSignal): Promise<RunCapture[]> {
        return this.withRuntimeAssets([this.worker, ...this.assets], signal, async (runtime) => {
            const options = {
                code,
                language: this.language,
                assets: this.assets.map(runtime.asset),
                inputs: inputs.map((input) => input.stdin),
            };
            const output = await runInWorker<(TextResult | string)[] | TextResult | string>(
                await runtime.asset(this.worker).text(),
                options,
                signal,
                120_000 * Math.max(1, Math.min(inputs.length, 5)),
            );
            // A worker that does not know `inputs` ran once without input.
            const outputs = Array.isArray(output) ? output : inputs.map(() => output);
            return outputs.map((item) => {
                const { text, failed } = textResult(item);
                return failed ? { output: text, failed } : { output: text };
            });
        });
    }
}
