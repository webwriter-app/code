import { execute } from "../model/scheme/scheme-runtime";
import { schemeWorker } from "../model/scheme/scheme-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import { scheme } from "@codemirror/legacy-modes/mode/scheme";
import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import { sourceConversions } from "../model/source-files";
import { appendTestCode } from "../model/exercise";

/**
 * Runnable Scheme cell (BiwaScheme): the output is what the program displays, followed by the value of its last expression.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-scheme")
export class WebwriterCodeScheme extends Code {
    static convertFrom = sourceConversions("scheme").convertFrom;
    static convertTo = sourceConversions("scheme").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [schemeWorker]);
    }

    constructor() {
        super({
            name: "Scheme",
            // Legacy modes use the same stream API but declare a separate private tabSize.
            languageExtension: new LanguageSupport(StreamLanguage.define(scheme as unknown as StreamParser<unknown>)),
            execute,
            appendTest: appendTestCode,
        });
    }
}
