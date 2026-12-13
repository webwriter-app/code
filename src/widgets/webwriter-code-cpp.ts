import { cppWorker, cppAssets } from "../model/cpp/cpp-assets";
import { cpp } from "@codemirror/lang-cpp";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";
import { appendCTest } from "../model/cpp/cpp-tests";

/**
 * Runnable C++ cell (Clang, compiled to WebAssembly with WASI): write a complete program with `int main()` and the standard library, such as `iostream` and `vector`. Exceptions are disabled, so `throw` and `try` do not compile. Compiler errors and the output are shown as text; a nonzero exit status is reported after the output.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-cpp")
export class WebwriterCodeCpp extends TextRuntimeCode {
    static convertFrom = sourceConversions("cpp").convertFrom;
    static convertTo = sourceConversions("cpp").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [cppWorker, ...cppAssets]);
    }

    constructor() {
        super("C++", cpp(), cppWorker, cppAssets, "cpp", { appendTest: appendCTest });
    }
}
