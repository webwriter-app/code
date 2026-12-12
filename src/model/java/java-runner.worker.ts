import { load } from "./teavm-runtime.js";

self.onmessage = async (event) => {
    const caches: Record<"stdout" | "stderr", string> = { stdout: "", stderr: "" };

    const { wasm, mainClass } = event.data;
    const outputTeaVM = await load(wasm, {
        installImports(o) {
            const makePutchar = (type: "stdout" | "stderr") => (c: number) => {
                if (c === 0x0a) {
                    self.postMessage({
                        type,
                        data: caches[type],
                    });
                    caches[type] = "";
                } else {
                    caches[type] += String.fromCharCode(c);
                }
            };

            o.teavmConsole.putcharStdout = makePutchar("stdout");
            o.teavmConsole.putcharStderr = makePutchar("stderr");
        },
    });

    // Output that does not end with a line break is still output.
    const flush = () => {
        for (const type of ["stdout", "stderr"] as const) {
            if (caches[type]) self.postMessage({ type, data: caches[type] });
            caches[type] = "";
        }
    };

    const mainMethod = (outputTeaVM.exports as { main?: (args: string[]) => void }).main;

    if (!mainMethod) {
        self.postMessage({
            type: "terminated",
            success: false,
            error: `Error: Main method not found in class ${mainClass}, please define the main method as:\n  public static void main(String[] args)`,
        });
        return;
    }

    try {
        mainMethod([]);
        flush();
        self.postMessage({
            type: "terminated",
            success: true,
        });
    } catch (e) {
        flush();
        self.postMessage({
            type: "terminated",
            success: false,
            error: e + "",
        });
    }
};
