# Browser C compiler

The [wasm-clang project](https://github.com/binji/wasm-clang/tree/648c4a89997a351eef75cdaec3ef5b89d4937dec) provides Clang, LLD, the in-memory filesystem, the sysroot and the JavaScript host. Copyright 2020 WebAssembly Community Group participants. See [Apache 2.0](LICENSE.txt) and [LLVM licensing and exceptions](LLVM-License.txt).

- `shared.js` adds an ES module export for `API`.
- `clang.gz`, `lld.gz` and `memfs.gz` compress the upstream binaries without changing their contents. `sysroot.tar.gz` retains the C headers, Clang headers and C archive used by this build. `bins.js` records unpacked lengths and SHA-256 digests.
- The [builder](../../../../tools/code-general-tracking/build.py) makes these files from the pinned toolchain. `compile.js` is the gallery adapter. It runs in a Web Worker.
- For the WASI C library and its components see [WASI](WASI-LICENSE.txt), [MIT](WASI-LICENSE-MIT.txt), [musl](MUSL-COPYRIGHT.txt), [cloudlibc](CLOUDLIBC-LICENSE.txt), [fts](FTS-LICENSE.txt), [dlmalloc](DLMALLOC.txt), [emmalloc](EMMALLOC.txt) and [Emscripten](Emscripten-LICENSE.txt).

These notices cover the toolchain. The tracker is fetched separately from its authors.
