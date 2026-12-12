import { LuaFactory } from "wasmoon";
import { replyWithResult } from "../run-worker";

/**
 * Standard input for `io.read`, `io.lines`, `io.stdin` and `io.input()`: the Lua build reads nothing from
 * the worker, so these read the global `__webwriter_stdin` instead, which the prelude takes away.
 */
const stdinPrelude = `
local input, position = __webwriter_stdin, 1
__webwriter_stdin = nil
local function readOne(format)
  if type(format) == "number" then
    if position > #input then return nil end
    local text = input:sub(position, position + format - 1)
    position = position + #text
    return text
  end
  format = tostring(format or "l"):gsub("^%*", ""):sub(1, 1)
  if format == "a" then
    local text = input:sub(position)
    position = #input + 1
    return text
  end
  if format == "n" then
    local from, to = input:find("^%s*[+-]?%d*%.?%d+[eE][+-]?%d+", position)
    if not from then from, to = input:find("^%s*[+-]?%d*%.?%d+", position) end
    if not from then from, to = input:find("^%s*[+-]?%d+%.?", position) end
    if not from then return nil end
    position = to + 1
    return tonumber((input:sub(from, to):gsub("^%s+", "")))
  end
  if position > #input then return nil end
  local stop = input:find("\\n", position, true)
  local line
  if stop then
    line = input:sub(position, format == "L" and stop or stop - 1)
    position = stop + 1
  else
    line = input:sub(position)
    position = #input + 1
  end
  return line
end
local function read(...)
  local count = select("#", ...)
  if count == 0 then return readOne("l") end
  local values = {}
  for index = 1, count do
    values[index] = readOne((select(index, ...)))
    if values[index] == nil then return table.unpack(values, 1, index) end
  end
  return table.unpack(values, 1, count)
end
local function lines(...)
  local formats = table.pack(...)
  return function() return read(table.unpack(formats, 1, formats.n)) end
end
local stdin = setmetatable({}, { __index = {
  read = function(_, ...) return read(...) end,
  lines = function(_, ...) return lines(...) end,
  close = function() return true end,
}, __name = "FILE*" })
local openLines, openInput = io.lines, io.input
io.read = read
io.stdin = stdin
io.lines = function(filename, ...)
  if filename == nil then return lines(...) end
  return openLines(filename, ...)
end
io.input = function(file)
  if file == nil then return stdin end
  return openInput(file)
end
`;

replyWithResult(async ({ code, wasm, stdin }: { code: string; wasm: Blob; stdin?: string }) => {
    // Wasmoon initializes the Lua standard streams from the worker console.
    const output: string[] = [];
    const stdout = console.log;
    const stderr = console.error;
    console.log = console.error = (line: string) => {
        output.push(line);
    };
    const url = URL.createObjectURL(wasm);
    try {
        const lua = await new LuaFactory(url).createEngine({ enableProxy: false });
        try {
            if (stdin) {
                lua.global.set("__webwriter_stdin", stdin);
                await lua.doString(stdinPrelude);
            }
            const result = await lua.doString(code);
            lua.doStringSync("io.stdout:flush(); io.stderr:flush()");
            if (output.length === 0 && result !== undefined) return String(result);
            return output.join("\n");
        } finally {
            lua.global.close();
        }
    } finally {
        URL.revokeObjectURL(url);
        console.log = stdout;
        console.error = stderr;
    }
});
