// Few, larger code files (Vercel cost, Peter, 29 Dec 2026).
//
// Vercel charges for every file a visitor asks for. Turbopack makes about 20 small code files for a first visit and has
// no setting for it, so the production build uses webpack (`next build --webpack`) with the packing below. A public page
// then loads three code files: the runtime, `core`, and its own.
//
//   core    what every page runs (React, Next, the layout) and what at least 60 pages share (the top bar, the footer...)
//   look    the site's stylesheet, its font faces and the small shared styles, in one CSS file
//   shared  big pieces that several heavy screens or pop-ups have in common, so they are not downloaded twice
//
// `next dev` still runs on Turbopack; nothing here touches it.

type Module = { type?: string; nameForCondition?(): string | null };
type Chunk = { name?: string | null; files: Set<string>; contentHash: Record<string, string>; runtime: unknown; canBeInitial(): boolean };
type ChunkGraph = { getModuleChunks(m: object): Chunk[]; getChunkModulesIterable(c: Chunk): Iterable<object>; getModuleHash(m: object, runtime: unknown): string };
type Source = { source(): string | Buffer };
type Compilation = {
  chunks: Set<Chunk>;
  chunkGraph: ChunkGraph;
  hooks: {
    contentHash: { tap(o: { name: string; stage: number }, f: (c: Chunk) => void): void };
    processAssets: { tap(o: { name: string; stage: number }, f: () => void): void };
  };
  getAsset(file: string): { source: Source } | undefined;
  updateAsset(file: string, s: Source): void;
  deleteAsset(file: string): void;
};
type Compiler = {
  hooks: { thisCompilation: { tap(n: string, f: (c: Compilation) => void): void } };
  webpack: { Compilation: { PROCESS_ASSETS_STAGE_PRE_PROCESS: number }; sources: { ConcatSource: new (...s: (Source | string)[]) => Source }; util: { createHash(a: string): { update(s: string): void; digest(e: string): string } } };
};

const SHARED_BY = 60;
/** The entries every page loads besides its own. Each made a file of under 2 KB; they travel inside `core` instead. */
const RIDERS = new Set(['main-app', 'app/layout', 'app/error', 'app/not-found', 'app/global-error']);

const isCss = (m: Module) => !!m.type?.startsWith('css');
const isPage = (c: Chunk) => /^app\/(.*\/)?page$/.test(c.name ?? '');
/** The pages' own code. Never a background worker (the PDF reader): it has its own runtime and no `document`, so sharing
 *  `core` with it stopped every PDF from opening when this was first tried. */
const inApp = (c: Chunk) => c.runtime === 'webpack' && !/^(polyfills|main|pages\/.*)$/.test(c.name ?? '');
const LOOK = /next[\\/]font[\\/]|[\\/]src[\\/]app[\\/]globals\.css|Loader\.module\.css|ProductBanners\.module\.css/;

const splitChunks = {
  chunks: inApp,
  minSize: 20_000,
  maxInitialRequests: 6,
  maxAsyncRequests: 4,
  cacheGroups: {
    default: false,
    defaultVendors: false,
    core: {
      name: 'core',
      priority: 40,
      enforce: true,
      chunks: inApp,
      test: (m: Module, { chunkGraph }: { chunkGraph: ChunkGraph }) => {
        if (isCss(m)) return false;
        const chunks = chunkGraph.getModuleChunks(m);
        return chunks.some((c) => RIDERS.has(c.name ?? '')) || chunks.filter(isPage).length >= SHARED_BY;
      },
    },
    look: { name: 'look', priority: 40, enforce: true, chunks: inApp, test: (m: Module) => isCss(m) && LOOK.test(m.nameForCondition?.() ?? '') },
    shared: { priority: 10, minChunks: 2, minSize: 150_000, reuseExistingChunk: true, test: (m: Module) => !isCss(m) },
  },
};

class RidersInCore {
  apply(compiler: Compiler) {
    const { Compilation, sources, util } = compiler.webpack;
    compiler.hooks.thisCompilation.tap('RidersInCore', (compilation) => {
      const riders = () => [...compilation.chunks].filter((c) => RIDERS.has(c.name ?? '')).sort((a, b) => (a.name! < b.name! ? -1 : 1));
      // `core`'s file name must change when a rider changes: browsers keep these files for a year.
      compilation.hooks.contentHash.tap({ name: 'RidersInCore', stage: 1000 }, (chunk) => {
        if (chunk.name !== 'core' || !chunk.contentHash.javascript) return;
        const hash = util.createHash('sha256');
        hash.update(chunk.contentHash.javascript);
        for (const r of riders()) for (const m of compilation.chunkGraph.getChunkModulesIterable(r)) hash.update(compilation.chunkGraph.getModuleHash(m, r.runtime));
        chunk.contentHash.javascript = hash.digest('hex').slice(0, 16);
      });
      // Before Next writes its lists of files, so the riders are in none of them. A code file only registers its parts under
      // their own ids, so two in one file work exactly as two files do.
      compilation.hooks.processAssets.tap({ name: 'RidersInCore', stage: Compilation.PROCESS_ASSETS_STAGE_PRE_PROCESS }, () => {
        const core = [...compilation.chunks].find((c) => c.name === 'core');
        const file = core && [...core.files].find((f) => f.endsWith('.js'));
        const own = file && compilation.getAsset(file);
        if (!file || !own) throw new Error('fewFiles: no core file, so the pages would load without it');
        const parts: (Source | string)[] = [own.source];
        for (const r of riders()) {
          for (const f of [...r.files].filter((x) => x.endsWith('.js'))) {
            const asset = compilation.getAsset(f);
            if (!asset) continue;
            parts.push('\n;', asset.source);
            compilation.deleteAsset(f);
            r.files.delete(f);
          }
        }
        compilation.updateAsset(file, new sources.ConcatSource(...parts));
      });
    });
  }
}

/** Applied to the browser build only. */
export function packFewFiles(config: { optimization: { splitChunks?: unknown }; plugins: unknown[] }) {
  config.optimization.splitChunks = splitChunks;
  config.plugins.push(new RidersInCore());
}
