# MuJoCo WebAssembly 3.11.0

The ELF3 viewer uses the full official [`@mujoco/mujoco` 3.11.0 package](https://www.npmjs.com/package/@mujoco/mujoco/v/3.11.0). This build supplies the XML parser, split-step entry points and contact APIs required by the original environment.

- [Source release](https://github.com/google-deepmind/mujoco/tree/3.11.0/wasm) and [npm tarball](https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-3.11.0.tgz)
- Archive integrity `sha512-ZtBhIX8It5EZUcRfxalYTilSG52JYoItEOBYOXdkviwZWaZ8XBuuSuNBwnXqhV1VkXpWbpPc27vGdQsTiSVX3Q==`
- `init.js` is the unmodified `package/mujoco.js`. SHA-256 `cce67e14001aa5556438ef7cf1b9c858837a40fd0eca6ddf96f28a9065796205`
- `mujoco.bin` is gzip-compressed `package/mujoco.wasm`. The 10,117,577 uncompressed bytes have SHA-256 `1e3ba4ae1f4dfb4f918314dc472b253d5a00ed61abd59a5a91f6994c882ad560`. The viewer verifies the uncompressed bytes before instantiation.
- [Apache License 2.0](LICENSE.txt) and [third-party notices](LICENSES_THIRD_PARTY.md). The latter are the notices distributed with the matching MuJoCo 3.11.0 Python wheel.

The engine license is independent of the upstream ELF3 programs and model. Those files are not included in the gallery.
