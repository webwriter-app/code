/**
 * Standard input for Java programs. TeaVM's class library has no `java.util.Scanner`, no `System.setIn`, its
 * `System.in` reads nothing, and its `InputStreamReader` needs charset classes that the WebAssembly GC backend
 * cannot link. So the program is compiled with helper classes in the package `webwriter`: `Stdin`, the standard
 * input as an `InputStream`; `Scanner`, the parts of `java.util.Scanner` that programs read input with;
 * `InputMismatchException`; and `InputStreamReader`, which decodes UTF-8 itself. In the program's code (not in its
 * strings and comments), `System.in` becomes `webwriter.Stdin.in` and the qualified names of the others become
 * the helpers; a program that imports `java.util.*` or `java.io.*` also imports the helpers it names. No line breaks
 * are added, and `sourceOffset` maps a compiler position back to the program as written. The helpers use no
 * charset classes either.
 *
 * The program runs through an entry class, `WebwriterJavaMain`, whose `main` takes the standard input as its
 * argument, sets it, and calls the program's `main` with no arguments. Each run of a compiled program can so get
 * its own input.
 */

/** The class that TeaVM starts: it sets standard input from its argument, then runs the program. */
export const entryClass = "WebwriterJavaMain";

export const entryFile = entryClass + ".java";

const stdinSource = `package webwriter;

import java.io.InputStream;

/** Standard input: the text of the run, read as UTF-8 bytes or, by Scanner, as characters. */
public final class Stdin extends InputStream {
    public static final Stdin in = new Stdin();
    static String text = "";
    static int position;
    private static final byte[] pending = new byte[4];
    private static int pendingStart;
    private static int pendingEnd;

    private Stdin() {}

    public static void set(String value) {
        text = value == null ? "" : value;
        position = 0;
        pendingStart = pendingEnd = 0;
    }

    @Override
    public int read() {
        if (pendingStart < pendingEnd) return pending[pendingStart++] & 0xff;
        if (position >= text.length()) return -1;
        int point = text.codePointAt(position);
        position += Character.charCount(point);
        pendingStart = 0;
        pendingEnd = UTF8.encode(point, pending);
        return pending[pendingStart++] & 0xff;
    }

    @Override
    public int read(byte[] buffer, int offset, int length) {
        if (length == 0) return 0;
        int count = 0;
        while (count < length) {
            int next = read();
            if (next < 0) break;
            buffer[offset + count++] = (byte) next;
        }
        return count == 0 ? -1 : count;
    }

    @Override
    public int available() {
        return pendingEnd - pendingStart + text.length() - position;
    }
}
`;

const utf8Source = `package webwriter;

import java.io.IOException;
import java.io.InputStream;

/** UTF-8 without charset classes. */
final class UTF8 {
    private UTF8() {}

    /** Writes a code point's bytes into bytes and returns how many there are. */
    static int encode(int point, byte[] bytes) {
        if (point < 0x80) {
            bytes[0] = (byte) point;
            return 1;
        }
        if (point < 0x800) {
            bytes[0] = (byte) (0xc0 | point >> 6);
            bytes[1] = (byte) (0x80 | point & 0x3f);
            return 2;
        }
        if (point < 0x10000) {
            bytes[0] = (byte) (0xe0 | point >> 12);
            bytes[1] = (byte) (0x80 | point >> 6 & 0x3f);
            bytes[2] = (byte) (0x80 | point & 0x3f);
            return 3;
        }
        bytes[0] = (byte) (0xf0 | point >> 18);
        bytes[1] = (byte) (0x80 | point >> 12 & 0x3f);
        bytes[2] = (byte) (0x80 | point >> 6 & 0x3f);
        bytes[3] = (byte) (0x80 | point & 0x3f);
        return 4;
    }

    /** The next code point of a stream, -1 at its end, U+FFFD for bytes that are not UTF-8. */
    static int decode(InputStream in) throws IOException {
        int first = in.read();
        if (first < 0x80) return first;
        int count = first >= 0xf0 ? 3 : first >= 0xe0 ? 2 : first >= 0xc0 ? 1 : 0;
        if (count == 0) return 0xfffd;
        int point = first & (0x3f >> count);
        for (int index = 0; index < count; index++) {
            int next = in.read();
            if (next < 0 || (next & 0xc0) != 0x80) return 0xfffd;
            point = point << 6 | next & 0x3f;
        }
        return point;
    }
}
`;

const readerSource = `package webwriter;

import java.io.IOException;
import java.io.InputStream;
import java.io.Reader;

/** java.io.InputStreamReader for UTF-8, without the charset classes that TeaVM cannot link here. */
public class InputStreamReader extends Reader {
    private final InputStream in;
    private int low = -1;

    public InputStreamReader(InputStream in) {
        this.in = in;
    }

    public InputStreamReader(InputStream in, String charsetName) {
        this(in);
    }

    public InputStreamReader(InputStream in, java.nio.charset.Charset charset) {
        this(in);
    }

    @Override
    public int read() throws IOException {
        if (low >= 0) {
            int next = low;
            low = -1;
            return next;
        }
        int point = UTF8.decode(in);
        if (point < 0x10000) return point;
        low = Character.lowSurrogate(point);
        return Character.highSurrogate(point);
    }

    @Override
    public int read(char[] buffer, int offset, int length) throws IOException {
        if (length == 0) return 0;
        int count = 0;
        while (count < length && (count == 0 || ready())) {
            int next = read();
            if (next < 0) break;
            buffer[offset + count++] = (char) next;
        }
        return count == 0 ? -1 : count;
    }

    @Override
    public boolean ready() throws IOException {
        return low >= 0 || in.available() > 0;
    }

    @Override
    public void close() throws IOException {
        in.close();
    }
}
`;

const mismatchSource = `package webwriter;

/** java.util.InputMismatchException, which TeaVM's class library does not have. */
public class InputMismatchException extends java.util.NoSuchElementException {
    public InputMismatchException() {
        super();
    }

    public InputMismatchException(String message) {
        super(message);
    }
}
`;

const scannerSource = `package webwriter;

import java.io.IOException;
import java.io.InputStream;
import java.io.Reader;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.Iterator;
import java.util.NoSuchElementException;

/**
 * The parts of java.util.Scanner that programs read input with: tokens separated by whitespace, lines and numbers.
 * Scanners of standard input share its position, so a program may create more than one.
 */
public final class Scanner implements Iterator<String>, java.io.Closeable {
    private final boolean shared;
    private String text;
    private int position;
    private boolean closed;

    public Scanner(InputStream source) {
        shared = source == Stdin.in;
        if (!shared) text = readAll(new InputStreamReader(source));
    }

    public Scanner(String source) {
        shared = false;
        text = source;
    }

    public Scanner(Reader source) {
        shared = false;
        text = readAll(source);
    }

    private static String readAll(Reader source) {
        StringBuilder builder = new StringBuilder();
        char[] buffer = new char[4096];
        try {
            for (int count; (count = source.read(buffer, 0, buffer.length)) >= 0; ) builder.append(buffer, 0, count);
        } catch (IOException error) {
            // What was read stays.
        }
        return builder.toString();
    }

    private String text() {
        return shared ? Stdin.text : text;
    }

    private int position() {
        return shared ? Stdin.position : position;
    }

    private void moveTo(int next) {
        if (shared) Stdin.position = next;
        else position = next;
    }

    private void ensureOpen() {
        if (closed) throw new IllegalStateException("Scanner closed");
    }

    /** The start of the next token, or -1. */
    private int tokenStart() {
        String input = text();
        int at = position();
        while (at < input.length() && Character.isWhitespace(input.charAt(at))) at++;
        return at < input.length() ? at : -1;
    }

    private int tokenEnd(int start) {
        String input = text();
        int at = start;
        while (at < input.length() && !Character.isWhitespace(input.charAt(at))) at++;
        return at;
    }

    private String peek() {
        ensureOpen();
        int start = tokenStart();
        return start < 0 ? null : text().substring(start, tokenEnd(start));
    }

    @Override
    public boolean hasNext() {
        return peek() != null;
    }

    @Override
    public String next() {
        ensureOpen();
        int start = tokenStart();
        if (start < 0) throw new NoSuchElementException();
        int end = tokenEnd(start);
        moveTo(end);
        return text().substring(start, end);
    }

    public boolean hasNextLine() {
        ensureOpen();
        return position() < text().length();
    }

    public String nextLine() {
        ensureOpen();
        String input = text();
        int start = position();
        if (start >= input.length()) throw new NoSuchElementException("No line found");
        int end = input.indexOf('\\n', start);
        if (end < 0) {
            moveTo(input.length());
            end = input.length();
        } else moveTo(end + 1);
        if (end > start && input.charAt(end - 1) == '\\r') end--;
        return input.substring(start, end);
    }

    private interface Parser<T> {
        T parse(String token);
    }

    private <T> T nextValue(Parser<T> parser) {
        String token = peek();
        if (token == null) throw new NoSuchElementException();
        T value;
        try {
            value = parser.parse(token);
        } catch (RuntimeException error) {
            throw new InputMismatchException("For input string: \\"" + token + "\\"");
        }
        next();
        return value;
    }

    private <T> boolean hasNextValue(Parser<T> parser) {
        String token = peek();
        if (token == null) return false;
        try {
            parser.parse(token);
            return true;
        } catch (RuntimeException error) {
            return false;
        }
    }

    private static boolean parseBoolean(String token) {
        if (token.equalsIgnoreCase("true")) return true;
        if (token.equalsIgnoreCase("false")) return false;
        throw new IllegalArgumentException(token);
    }

    public int nextInt() { return nextValue(Integer::parseInt); }
    public long nextLong() { return nextValue(Long::parseLong); }
    public short nextShort() { return nextValue(Short::parseShort); }
    public byte nextByte() { return nextValue(Byte::parseByte); }
    public double nextDouble() { return nextValue(Double::parseDouble); }
    public float nextFloat() { return nextValue(Float::parseFloat); }
    public boolean nextBoolean() { return nextValue(Scanner::parseBoolean); }
    public BigInteger nextBigInteger() { return nextValue(BigInteger::new); }
    public BigDecimal nextBigDecimal() { return nextValue(BigDecimal::new); }
    public boolean hasNextInt() { return hasNextValue(Integer::parseInt); }
    public boolean hasNextLong() { return hasNextValue(Long::parseLong); }
    public boolean hasNextShort() { return hasNextValue(Short::parseShort); }
    public boolean hasNextByte() { return hasNextValue(Byte::parseByte); }
    public boolean hasNextDouble() { return hasNextValue(Double::parseDouble); }
    public boolean hasNextFloat() { return hasNextValue(Float::parseFloat); }
    public boolean hasNextBoolean() { return hasNextValue(Scanner::parseBoolean); }
    public boolean hasNextBigInteger() { return hasNextValue(BigInteger::new); }
    public boolean hasNextBigDecimal() { return hasNextValue(BigDecimal::new); }

    @Override
    public void remove() {
        throw new UnsupportedOperationException("remove");
    }

    @Override
    public void close() {
        closed = true;
    }
}
`;

/** The helper classes, by file name. */
export const helperSources: Record<string, string> = {
    "Stdin.java": stdinSource,
    "UTF8.java": utf8Source,
    "Scanner.java": scannerSource,
    "InputMismatchException.java": mismatchSource,
    "InputStreamReader.java": readerSource,
};

/** The entry class for a program whose main class is `mainClass` (with its package, if any). */
export function entrySource(mainClass: string) {
    return `public final class ${entryClass} {
    public static void main(String[] args) throws Throwable {
        webwriter.Stdin.set(args.length > 0 ? args[0] : "");
        ${mainClass}.main(new String[0]);
    }
}
`;
}

type Replacement = { from: number; to: number; text: string };

/**
 * The parts of Java source that are code, not comments, strings, text blocks or character literals: pairs of
 * start and end offsets.
 */
function codeRanges(source: string) {
    const ranges: [number, number][] = [];
    let start = 0;
    let at = 0;
    const skipQuoted = (quote: string) => {
        at++;
        while (at < source.length && source[at] !== quote && source[at] !== "\n") at += source[at] === "\\" ? 2 : 1;
        at++;
    };
    while (at < source.length) {
        const two = source.slice(at, at + 2);
        let end = -1;
        if (two === "//") end = (source.indexOf("\n", at) + 1 || source.length + 1) - 1;
        else if (two === "/*") end = (source.indexOf("*/", at + 2) + 1 || source.length - 1) + 1;
        if (end >= 0) {
            ranges.push([start, at]);
            at = start = end;
            continue;
        }
        if (source.startsWith('"""', at)) {
            ranges.push([start, at]);
            at += 3;
            while (at < source.length && !source.startsWith('"""', at)) at += source[at] === "\\" ? 2 : 1;
            at = start = Math.min(source.length, at + 3);
            continue;
        }
        if (source[at] === '"' || source[at] === "'") {
            ranges.push([start, at]);
            skipQuoted(source[at]);
            at = start = Math.min(source.length, at);
            continue;
        }
        at++;
    }
    ranges.push([start, source.length]);
    return ranges.filter(([from, to]) => to > from);
}

/** The helpers that stand in for classes of a package, by the package. */
const shims: Record<string, string[]> = { util: ["Scanner", "InputMismatchException"], io: ["InputStreamReader"] };

/**
 * The program as it is compiled: standard input and the Scanner helpers instead of what TeaVM lacks, and a
 * function that maps a position in it back to the program.
 */
export function prepareProgram(code: string) {
    const replacements: Replacement[] = [];
    const ranges = codeRanges(code);
    const codeText = ranges.map(([from, to]) => code.slice(from, to)).join(" ");
    const declares = (name: string) => new RegExp(`\\b(?:class|interface|enum|record)\\s+${name}\\b`).test(codeText);
    const imports = (name: string) => new RegExp(`\\bimport\\s+[\\w.]+\\.${name}\\s*;`).test(codeText);
    for (const [from, to] of ranges) {
        const part = code.slice(from, to);
        const patterns: [RegExp, (match: RegExpExecArray) => string][] = [
            [/(?<![\w$.])System\s*\.\s*in(?![\w$])/g, () => "webwriter.Stdin.in"],
            [
                /(?<![\w$.])java\s*\.\s*(?:util\s*\.\s*(Scanner|InputMismatchException)|io\s*\.\s*(InputStreamReader))(?![\w$])/g,
                (match) => "webwriter." + (match[1] ?? match[2]),
            ],
            [
                /(?<![\w$.])import\s+java\s*\.\s*(util|io)\s*\.\s*\*\s*;/g,
                (match) => {
                    const added = shims[match[1]]
                        .filter((name) => new RegExp(`\\b${name}\\b`).test(codeText) && !declares(name) && !imports(name))
                        .map((name) => ` import webwriter.${name};`);
                    return match[0] + added.join("");
                },
            ],
        ];
        for (const [pattern, replace] of patterns) {
            for (const match of part.matchAll(pattern)) {
                const text = replace(match as RegExpExecArray);
                if (text !== match[0]) replacements.push({ from: from + match.index!, to: from + match.index! + match[0].length, text });
            }
        }
    }
    replacements.sort((a, b) => a.from - b.from);
    let source = "";
    let last = 0;
    for (const { from, to, text } of replacements) {
        source += code.slice(last, from) + text;
        last = to;
    }
    source += code.slice(last);

    /** The offset in the program of an offset in the compiled source. */
    const sourceOffset = (offset: number) => {
        let shift = 0;
        for (const { from, to, text } of replacements) {
            const start = from + shift;
            if (offset < start) break;
            if (offset < start + text.length) return from;
            shift += text.length - (to - from);
        }
        return offset - shift;
    };
    return { source, sourceOffset };
}

/** Line and column (both from 1) of an offset in a text. */
export function lineAndColumn(text: string, offset: number) {
    const before = text.slice(0, offset);
    const line = before.split("\n").length;
    return { line, character: offset - (before.lastIndexOf("\n") + 1) + 1 };
}

/** The package that the program declares, if any. */
export function packageOf(code: string) {
    const ranges = codeRanges(code);
    const codeText = ranges.map(([from, to]) => code.slice(from, to)).join(" ");
    return codeText.match(/^\s*package\s+([\w$]+(?:\s*\.\s*[\w$]+)*)\s*;/)?.[1].replace(/\s+/g, "");
}
