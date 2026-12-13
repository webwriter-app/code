import { callFunction, execute } from "../model/python/python-module";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { pythonAssets, pythonWorker } from "../model/python/python-assets";
import { python } from "@codemirror/lang-python";
import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import { sourceConversions } from "../model/source-files";
import { appendTestCode } from "../model/exercise";

/**
 * Runnable Python 3 cell (Pyodide): readers edit the program, press Run and see what it printed once the run ends. All Python cells on a page share one interpreter, so names defined by a cell that ran earlier stay available. Packages from Pyodide's distribution that the program imports, such as numpy, are downloaded on first use. Only standard output is shown, not `sys.stderr`; an uncaught exception adds its traceback in red after the output. `sys.exit()` and `sys.exit(0)` end the run as a success.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-python")
export class WebwriterCodePython extends Code {
    static convertFrom = sourceConversions("python").convertFrom;
    static convertTo = sourceConversions("python").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [pythonWorker, ...pythonAssets]);
    }

    constructor() {
        super({
            name: "Python",
            languageExtension: python(),
            execute,
            appendTest: appendTestCode,
        });
    }

    protected callFunction(code: string, name: string, args: unknown[], signal: AbortSignal) {
        return callFunction(code, name, args, this, signal);
    }
}
