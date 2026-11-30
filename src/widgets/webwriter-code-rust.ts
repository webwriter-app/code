import { rustWorker, rustAssets } from "../model/rust/rust-assets";
import { rust } from "@codemirror/lang-rust";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable Rust cell (rustc's Miri interpreter via LiveCodes): write one source file with `fn main()` that uses only the standard library; `println!` output is shown and panics are reported.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-rust")
export class WebwriterCodeRust extends TextRuntimeCode {
    static convertFrom = sourceConversions("rust").convertFrom;
    static convertTo = sourceConversions("rust").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [rustWorker, ...rustAssets]);
    }

    constructor() {
        super("Rust", rust(), rustWorker, rustAssets);
    }
}
