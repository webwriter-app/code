import { javascriptWorker, typescriptWorker } from "../model/javascript/javascript-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { javascript } from "@codemirror/lang-javascript";
import { customElement } from "lit/decorators.js";
import { CodeJsTemplate } from "../components/code-js-template";

/**
 * Runnable TypeScript cell: the program is transpiled without type checking (syntax errors stop the run with line numbers, type errors are not reported), then runs like the JavaScript cell in a Web Worker with console output.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-typescript")
export class WebwriterCodeTypescript extends CodeJsTemplate {

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [javascriptWorker, typescriptWorker]);
    }

    constructor() {
        super("TypeScript", javascript({ typescript: true }), true);
    }
}
