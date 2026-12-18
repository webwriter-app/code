import { assetURL } from "@webwriter/widget";

export type RuntimeAsset = { path: string; mimeType: string; gunzip?: true; bytes?: number };

export const gzipAsset = (path: string, mimeType: string): RuntimeAsset => ({
    path: path + ".gz",
    mimeType,
    gunzip: true,
});
export const scriptAsset = (name: string) => gzipAsset(name + ".js", "text/javascript");

const originalEntriesAttribute = "data-webwriter-original-package-entries";

function publishedAssetURL(path: string, owner: Document): string {
    if (/^https?:/.test(path)) return path;
    // The export retains the original package entries so local packages and
    // their published versions use the same asset keys before and after export.
    const bundled = owner.head?.querySelector(`script[${originalEntriesAttribute}]`);
    if (bundled) {
        const entries = JSON.parse(bundled.getAttribute(originalEntriesAttribute) ?? "[]") as string[];
        const entry = entries.find((url) => /\/dist\/widgets\/webwriter-code-[^/?]+\.js(?:\?|$)/.test(url));
        if (entry) return relativeRuntimeURL(path, entry);
    }
    const entry = (root: Document) =>
        Array.from(root.head?.querySelectorAll<HTMLScriptElement>('script[type="module"][src]') ?? [])
            .map((script) => new URL(script.getAttribute("src")!, document.baseURI).href)
            .find((url) => /\/dist\/widgets\/webwriter-code-[^/?]+\.js(?:\?|$)/.test(url));
    const scriptURL = entry(owner) ?? entry(document);
    if (!scriptURL) throw new Error("Could not locate the Code package's widget entry");
    return relativeRuntimeURL(path, scriptURL);
}

function relativeRuntimeURL(path: string, entry: string) {
    const url = new URL("../runtime/" + path, entry);
    // Local package reloads version individual resources with their revision.
    if (url.pathname.startsWith("/__webwriter/local-packages/")) url.search = new URL(entry).search;
    return url.href;
}

export const runtimeAssetURL = (asset: RuntimeAsset, owner: Document) =>
    assetURL(publishedAssetURL(asset.path, owner), owner);

export function hasOfflineRuntimeAssets(owner: Document) {
    return Boolean(owner.head?.querySelector('script#webwriter-offline-assets[type="application/json"]'));
}

export function offlineRuntimeAssets(element: Element, assets: readonly RuntimeAsset[]) {
    if (element.hasAttribute("disable-execution")) return [];
    return assets.map(({ path, mimeType, gunzip }) => ({
        url: publishedAssetURL(path, element.ownerDocument),
        mimeType: gunzip ? "application/gzip" : mimeType,
    }));
}

export async function fetchRuntimeAsset(url: string, signal?: AbortSignal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Could not load runtime asset (HTTP ${response.status})`);
    return response;
}
