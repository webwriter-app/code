import { javascriptWorker } from "../model/javascript/javascript-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { javascript } from "@codemirror/lang-javascript";
import type { CSSResultGroup } from "lit";
import { customElement } from "lit/decorators.js";
import { style } from "../components/code.styles";
import { jsTemplateStyle } from "../components/code-js.styles";
import { CodeJsTemplate } from "../components/code-js-template";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable JavaScript cell: readers edit the program, press Run and see its console output. The program runs as a plain script in a Web Worker, so it has no DOM, no `import` statements and no top-level `await`; `console.log`, `info`, `warn`, `error` and `clear` write to the output. Logged objects and arrays can be expanded in the output. An uncaught error is logged as an error line.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-javascript")
export class WebwriterCodeJavascript extends CodeJsTemplate {
    static convertFrom = sourceConversions("javascript").convertFrom;
    static convertTo = sourceConversions("javascript").convertTo;

    static styles: CSSResultGroup = [style, jsTemplateStyle];

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [javascriptWorker]);
    }

    constructor() {
        super("JavaScript", javascript());
    }
}
