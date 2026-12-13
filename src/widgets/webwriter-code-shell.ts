import { shellWorker } from "../model/shell/shell-assets";
import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";
import { appendTestCode } from "../model/exercise";

/**
 * Runnable Bash cell (just-bash): a Bash-compatible shell with a virtual file system and common commands such as `echo`, `ls`, `grep`, `sed`, `awk` and `sort`. Each Run starts with a fresh file system; the output is stdout, then stderr, then a note about a nonzero exit status.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-shell")
export class WebwriterCodeShell extends TextRuntimeCode {
    static convertFrom = sourceConversions("shell").convertFrom;
    static convertTo = sourceConversions("shell").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [shellWorker]);
    }

    constructor() {
        super(
            "Bash",
            new LanguageSupport(StreamLanguage.define(shell as unknown as StreamParser<unknown>)),
            shellWorker,
            [],
            undefined,
            { appendTest: appendTestCode },
        );
    }
}
