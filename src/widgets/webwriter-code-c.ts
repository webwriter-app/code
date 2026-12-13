import { cppWorker, cppAssets } from "../model/cpp/cpp-assets";
import { cpp } from "@codemirror/lang-cpp";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";
import { appendCTest } from "../model/cpp/cpp-tests";

/**
 * Runnable C cell (Clang, compiled to WebAssembly with WASI): write a complete program with `int main(void)` and the C standard library, printing with `printf` or `puts`. Compiler errors and the output are shown as text; a nonzero exit status is reported after the output.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-c")
export class WebwriterCodeC extends TextRuntimeCode {
    static convertFrom = sourceConversions("c").convertFrom;
    static convertTo = sourceConversions("c").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [cppWorker, ...cppAssets]);
    }

    constructor() {
        super("C", cpp(), cppWorker, cppAssets, "c", { appendTest: appendCTest });
    }
}
