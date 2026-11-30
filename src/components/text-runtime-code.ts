import type { LanguageSupport } from "@codemirror/language";
import { Code, type TextResult } from "./code-template";
import { runInWorker } from "../model/run-worker";
import type { RuntimeAsset } from "../model/runtime-assets";

export abstract class TextRuntimeCode extends Code {
    constructor(
        name: string,
        languageExtension: LanguageSupport,
        worker: RuntimeAsset,
        assets: readonly RuntimeAsset[],
        language?: string,
    ) {
        super({
            name,
            languageExtension,
            execute: async (code, context, signal) => {
                await context.withRuntimeAssets([worker, ...assets], signal, async (runtime) => {
                    const options = { code, language, assets: assets.map(runtime.asset) };
                    const output = await runInWorker<TextResult | string>(
                        await runtime.asset(worker).text(),
                        options,
                        signal,
                        120_000,
                    );
                    // Workers report `{ text, failed }`; an older embedded worker returned the text alone.
                    const { text, failed } = typeof output === "string" ? { text: output, failed: false } : output;
                    context.results = [{ text, failed }];
                });
            },
        });
    }
}
