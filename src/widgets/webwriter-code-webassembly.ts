import { execute } from "../model/webassembly/webassembly-module";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { webAssemblyWorker } from "../model/webassembly/webassembly-assets";
import { wast } from "@codemirror/lang-wast";
import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable WebAssembly Text Format (WAT) cell, assembled with WABT: the module must export a function named `main` without parameters, and the output is its return value, such as `42`. The module gets no imports, so it cannot print. A `main` without a result shows `undefined`. Syntax errors are listed with line numbers.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-webassembly")
export class WebwriterCodeWebassembly extends Code {
    static convertFrom = sourceConversions("webassembly").convertFrom;
    static convertTo = sourceConversions("webassembly").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [webAssemblyWorker]);
    }

    constructor() {
        super({
            name: "WebAssembly",
            languageExtension: wast(),
            execute,
            input: false,
        });
    }
}
