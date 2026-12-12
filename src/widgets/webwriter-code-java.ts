import { execute } from "../model/java/java-module";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { javaAssets } from "../model/java/java-assets";
import { java } from "@codemirror/lang-java";
import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import { sourceConversions } from "../model/source-files";

/**
 * Runnable Java 21 cell (compiled with TeaVM): the program needs a `public class` with `public static void main(String[] args)`; the first `public class` in the code is the one that runs. `System.out` and `System.err` output is shown, and compiler errors are listed with line numbers. `System.err` lines are red but do not set `failed`; an uncaught exception does.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-java")
export class WebwriterCodeJava extends Code {
    static convertFrom = sourceConversions("java").convertFrom;
    static convertTo = sourceConversions("java").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, javaAssets);
    }

    constructor() {
        super({
            name: "Java",
            languageExtension: java(),
            execute,
            // TeaVM's class library has no System.setIn or Scanner, and System.in cannot be read.
            input: false,
        });
    }
}
