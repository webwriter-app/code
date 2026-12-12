import { Bash } from "just-bash/browser";
import { perInput, replyWithResult, type InputRequest } from "../run-worker";

replyWithResult(async ({ code, ...input }: { code: string } & InputRequest) =>
    perInput(input, async (stdin) => {
        // A new shell for each run, so that one run does not see files or variables of another.
        const { stdout, stderr, exitCode } = await new Bash().exec(code, stdin ? { stdin } : undefined);
        return {
            text: stdout + stderr + (exitCode ? `\nProcess exited with status ${exitCode}` : ""),
            failed: exitCode !== 0,
        };
    }),
);
