import { load } from "./teavm-runtime.js";

self.onmessage = async (event) => {
    const caches: Record<"stdout" | "stderr", string> = { stdout: "", stderr: "" };

    // The entry class takes standard input as its only argument (java-stdin.ts).
    const { wasm, stdin = "" } = event.data as { wasm: Uint8Array; stdin?: string };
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
            error: "Error: the program has no entry point",
        });
        return;
    }

    try {
        mainMethod([stdin]);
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
