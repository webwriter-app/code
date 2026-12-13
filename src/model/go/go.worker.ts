import { readRuntimeArchive } from "../runtime-archive";
import { perInput, replyWithResult, type InputRequest } from "../run-worker";
import { Directory, executeWasi, File, type Inode, PreopenDirectory, wasiText } from "../wasi";

function decompress(asset: Blob) {
    return new Response(asset.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

type GoInput = { code: string; assets: Blob[] } & InputRequest;

replyWithResult(async ({ code, assets: [compilerWasm, linkerWasm, stdlib], ...input }: GoInput) => {
    const [compiler, linker, archive] = await Promise.all([
        decompress(compilerWasm).then(WebAssembly.compile),
        decompress(linkerWasm).then(WebAssembly.compile),
        readRuntimeArchive(stdlib),
    ]);

    const encoder = new TextEncoder();
    const config: string[] = [];
    const files = new Map<string, File>();
    for (const [name, bytes] of archive) {
        const filename = files.size + ".a";
        files.set(filename, new File(bytes, { readonly: true }));
        config.push(`packagefile ${name}=/work/pkg/${filename}`);
    }

    const work = new PreopenDirectory(
        "/work",
        new Map<string, Inode>([
            ["main.go", new File(encoder.encode(code))],
            ["importcfg", new File(encoder.encode(config.join("\n") + "\n"))],
            ["pkg", new Directory(files)],
        ]),
    );
    const tmp = new PreopenDirectory("/tmp", new Map());
    const compile = await executeWasi(
        compiler,
        [
            "compile",
            "-p",
            "main",
            "-lang=go1.27",
            "-complete",
            "-pack",
            "-importcfg",
            "/work/importcfg",
            "-o",
            "/work/main.a",
            "/work/main.go",
        ],
        [work, tmp],
    );
    if (compile.status) throw new Error(compile.stderr || compile.stdout || "Go compilation failed");
    const link = await executeWasi(
        linker,
        ["link", "-s", "-w", "-importcfg", "/work/importcfg", "-o", "/work/main.wasm", "/work/main.a"],
        [work, tmp],
    );
    if (link.status) throw new Error(link.stderr || link.stdout || "Go linking failed");
    const program = work.dir.contents.get("main.wasm") as File;
    const binary = await WebAssembly.compile(program.data.slice().buffer);
    return perInput(input, async (stdin) => {
        const result = await executeWasi(binary, ["main"], [], stdin);
        return { text: wasiText(result), failed: result.status !== 0 };
    });
});
