import { goWorker, goAssets } from "../model/go/go-assets";
import { go } from "@codemirror/lang-go";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable Go cell (Go 1.27 compiler and linker in the browser, compiled to WASI): write `package main` with `func main()`, printing with `fmt`. Only a subset of the standard library is available. Compiler errors and the output are shown as text.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-go")
export class WebwriterCodeGo extends TextRuntimeCode {
    static convertFrom = sourceConversions("go").convertFrom;
    static convertTo = sourceConversions("go").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [goWorker, ...goAssets]);
    }

    constructor() {
        super("Go", go(), goWorker, goAssets);
    }
}
