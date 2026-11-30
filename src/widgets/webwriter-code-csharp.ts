import { csharpWorker, csharpAssets } from "../model/csharp/csharp-assets";
import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import { csharp } from "@codemirror/legacy-modes/mode/clike";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable C# cell (Roslyn and .NET 10 in the browser): top-level statements work, such as `Console.WriteLine("Hello");`, and `Console` output is shown. A returned exit code is ignored, so it does not set `failed`.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-csharp")
export class WebwriterCodeCsharp extends TextRuntimeCode {
    static convertFrom = sourceConversions("csharp").convertFrom;
    static convertTo = sourceConversions("csharp").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [csharpWorker, ...csharpAssets]);
    }

    constructor() {
        super(
            "C#",
            new LanguageSupport(StreamLanguage.define(csharp as unknown as StreamParser<unknown>)),
            csharpWorker,
            csharpAssets,
        );
    }
}
