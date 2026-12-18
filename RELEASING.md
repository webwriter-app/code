# HTML sandbox release

Publish the prepared `@webwriter/widget@2.0.0`, `@webwriter/lit@4.0.0` and
`@webwriter/build@2.0.0` archives before Code. Code bundles the sandbox
runner from `@webwriter/widget/sandbox`. Authored pages must embed their
own resources to work offline.

Use the exact archives whose checksums are in `package-lock.json`. After
publication, compare `npm view @webwriter/widget@2.0.0 dist.integrity`
with `packages["node_modules/@webwriter/widget"].integrity`. Do the same
for Lit and Build. Regenerate the lockfile if a checksum differs.

A source checkout applies the interpreter patches during `npm ci` through
`prepare`. The built archive needs no install hook or patching tools.
Use Node.js 22 or 24 in this package.

```sh
npm ci
npm run prepublishOnly
npm run test:html-sandbox
```

The last command requires Chrome (`CHROME_BIN` overrides the default macOS
location). It tests the built widget and exported browser test bundle in real
`file://` documents with HTTP(S) blocked. It covers the hash-authorized CSP,
script execution and isolation, reruns, authored data, cleanup, a saved export
reloaded offline, and layout at 300px and 768px. Set
`WEBWRITER_HTML_SCREENSHOTS` to an existing directory to save screenshots.

For hosts enforcing CSP, authorize the SDK's `sandboxScriptHash` with
`strict-dynamic`, as WebWriter's editor and preview already do. The preview
uses only `sandbox="allow-scripts"`. Inline event attributes and
`document.write` are not supported under the editor policy.

After these checks, the package can be released through its usual npm workflow.
