/**
 * The program of a C or C++ code test: the program, then the test's code. When the test code has a `main` of its
 * own, as the tests of CodeRunner's function questions have, the program's `main` is renamed, so that the test's
 * `main` runs and calls the program's functions; `#line 1` keeps the line numbers of the program's compiler errors.
 */
export function appendCTest(program: string, code: string) {
    if (!/\bmain\s*\(/.test(code)) return program + "\n" + code;
    return "#define main main_of_the_program\n#line 1\n" + program + "\n#undef main\n" + code;
}
