import { javascriptWorker, typescriptWorker } from "../model/javascript/javascript-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { javascript } from "@codemirror/lang-javascript";
import type { CSSResultGroup } from "lit";
import { customElement } from "lit/decorators.js";
import { style } from "../components/code.styles";
import { jsTemplateStyle } from "../components/code-js.styles";
import { CodeJsTemplate } from "../components/code-js-template";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable TypeScript cell: the program is transpiled without type checking (syntax errors stop the run with line numbers, type errors are not reported), then runs like the JavaScript cell in a Web Worker with console output.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-typescript")
export class WebwriterCodeTypescript extends CodeJsTemplate {
    static convertFrom = sourceConversions("typescript").convertFrom;
    static convertTo = sourceConversions("typescript").convertTo;

    static styles: CSSResultGroup = [style, jsTemplateStyle];

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [javascriptWorker, typescriptWorker]);
    }

    constructor() {
        super("TypeScript", javascript({ typescript: true }), true);
    }
}
