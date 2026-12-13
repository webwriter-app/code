import { phpWorker, phpAssets } from "../model/php/php-assets";
import { php } from "@codemirror/lang-php";
import { customElement } from "lit/decorators.js";
import { TextRuntimeCode } from "../components/text-runtime-code";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { sourceConversions } from "../model/source-files";
import { appendPhpTest } from "../model/php/php-tests";

/**
 * Runnable PHP 8.4 cell (WordPress Playground's PHP build): `echo` output is shown, followed by warnings and errors. The opening `<?php` tag is optional.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-php")
export class WebwriterCodePhp extends TextRuntimeCode {
    static convertFrom = sourceConversions("php").convertFrom;
    static convertTo = sourceConversions("php").convertTo;

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [phpWorker, ...phpAssets]);
    }

    constructor() {
        super("PHP", php(), phpWorker, phpAssets, undefined, { appendTest: appendPhpTest });
    }
}
