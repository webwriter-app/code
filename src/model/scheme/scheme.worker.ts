import BiwaScheme from "biwascheme";
import { replyWithResult } from "../run-worker";

/**
 * Standard input, one line at a time: `read-line` gets the next line, and `read` reads a datum from it.
 * At the end both get the end-of-file object.
 */
class LineInput extends BiwaScheme.Port {
    private lines: string[];

    constructor(text: string) {
        super(true, false);
        this.lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
    }

    get_string(after: (text: string) => unknown) {
        const line = this.lines.shift();
        if (line !== undefined) return after(line);
        // `read` turns empty text into the end-of-file object; `read-line` would return the empty string.
        const result = after("");
        return result === "" ? BiwaScheme.eof : result;
    }
}

replyWithResult(async ({ code, stdin }: { code: string; stdin?: string }) => {
    let output = "";
    const port = new BiwaScheme.Port.CustomOutput((text) => {
        output += text;
    });
    BiwaScheme.Port.current_input = stdin ? new LineInput(stdin) : new BiwaScheme.Port.NullInput();
    BiwaScheme.Port.current_output = port;
    BiwaScheme.Port.current_error = port;
    const result = await new Promise<unknown>((resolve, reject) => {
        new BiwaScheme.Interpreter(reject).evaluate(code, resolve);
    });
    if (result !== BiwaScheme.undef) {
        return output + (output && !output.endsWith("\n") ? "\n" : "") + BiwaScheme.to_write(result);
    }
    return output;
});
