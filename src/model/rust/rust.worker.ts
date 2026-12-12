// @ts-expect-error The pinned upstream worker implementation is JavaScript.
import { MiriRuntime } from "@live-codes/rust-wasm/src/miri.js";
import { perInput, replyWithResult, type InputRequest } from "../run-worker";
import { rustLibraries } from "./rust-assets";

async function load(asset: Blob) {
    return new Uint8Array(
        await new Response(asset.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
    );
}

replyWithResult(async ({ code, assets, ...input }: { code: string; assets: Blob[] } & InputRequest) => {
    const [miriBytes, ...libraries] = await Promise.all(assets.map(load));
    const sysroot = new Map(rustLibraries.map((name, index) => [name, libraries[index]]));
    const runtime = await MiriRuntime.create({ miriBytes, sysroot });
    return perInput(input, async (stdin) => {
        const { stdout, stderr, exitCode, trap } = await runtime.run(code, stdin);
        return {
            text: stdout + stderr + (exitCode && !stderr ? `\n${trap ?? "Process exited with status " + exitCode}` : ""),
            failed: Boolean(exitCode),
        };
    });
});
