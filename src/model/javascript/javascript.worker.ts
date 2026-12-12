//#region Types
// Code execution
export type ExecuteCodeMessage = {
    type: "execute";
    executionId: string;
    code: string;
    /** Standard input. With it, `prompt()` and `readline()` return its next line, then null. */
    stdin?: string;
    /** After running the code, call this function with the arguments and reply with its result as JSON. */
    call?: { name: string; args: unknown[] };
};

type ExecutionStatusMessage = {
    type: "executionStatus";
    executionId: string;
    status: "running" | "terminated";
    /** The result of `call` as JSON text; absent when it returned undefined. */
    value?: string;
    /** Why the code or `call` failed. */
    error?: string;
};

// Logging

type SerializedNull = { type: "null" };
type SerializedUndefined = { type: "undefined" };
type SerializedString = { type: "string"; value: string };
type SerializedNumber = { type: "number"; value: number };
type SerializedBoolean = { type: "boolean"; value: boolean };
type SerializedBigInt = { type: "bigint"; value: string };
type SerializedSymbol = { type: "symbol"; description: string };
type SerializedFunction = { type: "function"; value: string };
export type SerializedArray = {
    type: "array";
    length: number;
    value: { realized: true; values: SerializedValue[]; expanded: boolean } | { realized: false; objectId: number };
};
export type SerializedObject = {
    type: "object";
    empty: boolean;
    value:
        | { realized: true; properties: { key: string; value: SerializedValue }[]; expanded: boolean }
        | { realized: false; objectId: number };
};

export type SerializedValue =
    | SerializedNull
    | SerializedUndefined
    | SerializedString
    | SerializedNumber
    | SerializedBoolean
    | SerializedBigInt
    | SerializedSymbol
    | SerializedFunction
    | SerializedArray
    | SerializedObject;

type LogMessage = {
    type: "log";
    executionId: string;
    label: "debug" | "info" | "warning" | "error";
    logs: SerializedValue[];
};

type ConsoleClearMessage = {
    type: "consoleClear";
};

export type RealizeObjectMessage = {
    type: "realizeObject";
    objectId: number;
};

type RealizedObjectMessage = {
    type: "realizedObject";
    objectId: number;
    value: SerializedObject | SerializedArray;
};

type ToWorkerMessage = ExecuteCodeMessage | RealizeObjectMessage;
export type FromWorkerMessage = ExecutionStatusMessage | LogMessage | ConsoleClearMessage | RealizedObjectMessage;

//#endregion

const objectCache = new Map<number, any>();
let objectIdCounter = 0;

function serializeValue(value: any, resolveNested: boolean = false): SerializedValue {
    // Handle all primitive types first
    if (value === null) return { type: "null" };
    if (value === undefined) return { type: "undefined" };
    if (typeof value === "string") return { type: "string", value };
    if (typeof value === "number") return { type: "number", value };
    if (typeof value === "boolean") return { type: "boolean", value };
    if (typeof value === "bigint") return { type: "bigint", value: value.toString() };
    if (typeof value === "symbol") return { type: "symbol", description: value.description || "" };
    if (typeof value === "function") return { type: "function", value: value.toString() };

    if (value instanceof Error) {
        return { type: "string", value: value.message ?? value + "" };
    }

    // Rewrite "special" object to array or object
    if (value instanceof Map) value = Object.fromEntries(value.entries());
    if (value instanceof Set) value = Array.from(value);
    if (value instanceof Date) return { type: "string", value: value.toISOString() };
    if (value instanceof RegExp) return { type: "string", value: value.toString() };

    let objectId = -1;
    if (!resolveNested) {
        objectId = objectIdCounter++;
        objectCache.set(objectId, value);
    }

    if (Array.isArray(value)) {
        return {
            type: "array",
            length: value.length,
            value: resolveNested
                ? { realized: true, values: value.map((item) => serializeValue(item, false)), expanded: false }
                : { realized: false, objectId },
        };
    }

    return {
        type: "object",
        empty: Object.keys(value).length === 0,
        value: resolveNested
            ? {
                  realized: true,
                  properties: Object.entries(value).map(([key, val]) => ({
                      key,
                      value: serializeValue(val, false),
                  })),
                  expanded: false,
              }
            : { realized: false, objectId },
    };
}

const oldConsole = console;

/** A function name that a test may call. Keep it the same as `IDENTIFIER` in `exercise.ts`. */
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function provideInput(stdin: string) {
    const lines = stdin.replace(/\r\n?/g, "\n").split("\n");
    if (lines.at(-1) === "") lines.pop();
    const next = () => (lines.length ? lines.shift()! : null);
    Object.assign(self, { prompt: next, readline: next });
}

self.onmessage = async (event) => {
    const message = event.data as ToWorkerMessage;

    if (message.type === "execute") {
        const { executionId, code, stdin, call } = message;

        function sendLog(label: string, ...args: any[]) {
            const serializedArgs = args.map((arg) => serializeValue(arg, true));
            self.postMessage({
                type: "log",
                executionId,
                label,
                logs: serializedArgs,
            } as LogMessage);
        }

        self.postMessage({ type: "executionStatus", executionId, status: "running" } as ExecutionStatusMessage);
        try {
            console = {
                log: (...args: any[]) => sendLog("info", ...args),
                warn: (...args: any[]) => sendLog("warning", ...args),
                error: (...args: any[]) => sendLog("error", ...args),
                info: (...args: any[]) => sendLog("debug", ...args),
                clear: () => self.postMessage({ type: "consoleClear" } as ConsoleClearMessage),
            } as any;
            if (stdin !== undefined) provideInput(stdin);
            if (!call) {
                await new Function(code).bind({})();
                self.postMessage({ type: "executionStatus", executionId, status: "terminated" } as ExecutionStatusMessage);
                return;
            }
            if (!IDENTIFIER.test(call.name)) throw new Error(`"${call.name}" is not a function name`);
            // The name was checked above; the code runs in this worker, as it does for Run.
            const target = await new Function(
                code + `\n;return typeof ${call.name} === "function" ? ${call.name} : undefined;`,
            ).bind({})();
            if (typeof target !== "function") throw new Error(`function '${call.name}' is not defined`);
            const result = await target(...call.args);
            // undefined (no return value) stays apart from null.
            const value = result === undefined ? undefined : JSON.stringify(result);
            if (result !== undefined && value === undefined) throw new Error("The function did not return a JSON value");
            self.postMessage({ type: "executionStatus", executionId, status: "terminated", value } as ExecutionStatusMessage);
        } catch (error) {
            sendLog("error", error);
            self.postMessage({
                type: "executionStatus",
                executionId,
                status: "terminated",
                error: error instanceof Error ? error.message : String(error),
            } as ExecutionStatusMessage);
        }
    } else if (message.type === "realizeObject") {
        const { objectId } = message;
        const value = objectCache.get(objectId);
        if (value !== undefined) {
            self.postMessage({
                type: "realizedObject",
                objectId,
                value: serializeValue(value, true),
            } as RealizedObjectMessage);
        } else {
            oldConsole.error(`Object with ID ${objectId} not found in cache.`);
        }
    } else {
        oldConsole.error("Unknown message type:", event.data.type);
    }
};
