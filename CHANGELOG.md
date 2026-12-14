# Changelog

## [0.6.0](https://github.com/johanpearson/code-ratchet/compare/v0.5.0...v0.6.0) (2026-12-14)


### ⚠ BREAKING CHANGES

* remove the badge format ([#52](https://github.com/johanpearson/code-ratchet/issues/52))
* report C# test functions that repeat another with small changes ([#48](https://github.com/johanpearson/code-ratchet/issues/48))
* report C# copied blocks only across functions and from 5 lines ([#46](https://github.com/johanpearson/code-ratchet/issues/46))
* flat C# penalties for long files, function counts, parameters and cohesion ([#44](https://github.com/johanpearson/code-ratchet/issues/44))
* tune the C# penalties on open-source C# code ([#43](https://github.com/johanpearson/code-ratchet/issues/43))
* tune the C# rules on open-source C# code ([#35](https://github.com/johanpearson/code-ratchet/issues/35))

### Features

* exclude files and accept findings with code-ratchet-ignore ([#42](https://github.com/johanpearson/code-ratchet/issues/42)) ([#49](https://github.com/johanpearson/code-ratchet/issues/49)) ([d2eaa67](https://github.com/johanpearson/code-ratchet/commit/d2eaa6740316b270c95c04006eca3f291002aa35))
* flat C# penalties for long files, function counts, parameters and cohesion ([#44](https://github.com/johanpearson/code-ratchet/issues/44)) ([4efa896](https://github.com/johanpearson/code-ratchet/commit/4efa896e90f2ced5e938076b40f30b97696679fc))
* remove the badge format ([#52](https://github.com/johanpearson/code-ratchet/issues/52)) ([6966129](https://github.com/johanpearson/code-ratchet/commit/696612960dc9d8d0c24389c18e3a121105dce857))
* report C# copied blocks only across functions and from 5 lines ([#46](https://github.com/johanpearson/code-ratchet/issues/46)) ([b4973c0](https://github.com/johanpearson/code-ratchet/commit/b4973c091471bb323c7559d5f862834d0234548f))
* report C# test functions that repeat another with small changes ([#48](https://github.com/johanpearson/code-ratchet/issues/48)) ([93d26b6](https://github.com/johanpearson/code-ratchet/commit/93d26b6b54b2fec071c3084b6916e1007a33d93d))
* tune the C# penalties on open-source C# code ([#43](https://github.com/johanpearson/code-ratchet/issues/43)) ([a78d922](https://github.com/johanpearson/code-ratchet/commit/a78d9228f8ae36a4a6b948c16b4133bde792fb60))
* tune the C# rules on open-source C# code ([#35](https://github.com/johanpearson/code-ratchet/issues/35)) ([4350c9a](https://github.com/johanpearson/code-ratchet/commit/4350c9a36bb00f43df4f7ff179c3dbabc40c80d7))
* turn rules off per project with the rules setting ([#42](https://github.com/johanpearson/code-ratchet/issues/42)) ([#50](https://github.com/johanpearson/code-ratchet/issues/50)) ([3c6794a](https://github.com/johanpearson/code-ratchet/commit/3c6794a2b5f57d924b0c4a95ebe26de06b9f4744))


### Bug Fixes

* never score installed packages or files that git ignores ([#41](https://github.com/johanpearson/code-ratchet/issues/41)) ([d6f4f54](https://github.com/johanpearson/code-ratchet/commit/d6f4f54d09e64304fc2bd0fa667381d56b76b2c9))
* score C# and TypeScript in one repo with both CLIs in the extension ([#51](https://github.com/johanpearson/code-ratchet/issues/51)) ([f935f9f](https://github.com/johanpearson/code-ratchet/commit/f935f9f598f829fe2b6b1327e2b15990f9d4acb2))

## [0.5.0](https://github.com/johanpearson/code-ratchet/compare/v0.4.0...v0.5.0) (2026-12-12)


### Features

* a .NET CLI that scores C#, with the nesting rule ([#28](https://github.com/johanpearson/code-ratchet/issues/28)) ([0b1d43d](https://github.com/johanpearson/code-ratchet/commit/0b1d43d66b32b6d7c1a61659c5974e684ab96dde))
* duplication, cohesion and assertion rules for C# ([#31](https://github.com/johanpearson/code-ratchet/issues/31)) ([4b4d04f](https://github.com/johanpearson/code-ratchet/commit/4b4d04f546e4ec18cff94d7b3998230e577b464f))
* **extension:** score C# with the code-ratchet .NET tool ([#34](https://github.com/johanpearson/code-ratchet/issues/34)) ([364f3f2](https://github.com/johanpearson/code-ratchet/commit/364f3f29514a1ec660c4527fbddde0fccd2b5c50))
* the npm CLI's function and file rules for C# ([#30](https://github.com/johanpearson/code-ratchet/issues/30)) ([70c8958](https://github.com/johanpearson/code-ratchet/commit/70c8958efb94b5877e9571bc7e9de572d9f9bda9))


### Bug Fixes

* count UnitTests/, IntegrationTests/ and *.Specs/ folders as tests in C# ([#32](https://github.com/johanpearson/code-ratchet/issues/32)) ([a144f0b](https://github.com/johanpearson/code-ratchet/commit/a144f0b0532e6d65cd9ea0970a7bf04644e218bb))

## [0.4.0](https://github.com/johanpearson/code-ratchet/compare/v0.3.0...v0.4.0) (2026-12-12)


### Features

* a JSON Schema for --format json ([#23](https://github.com/johanpearson/code-ratchet/issues/23)) ([a2df465](https://github.com/johanpearson/code-ratchet/commit/a2df465bb7469a26bc3889b0a86cdd26aa440ffb))

## [0.3.0](https://github.com/johanpearson/code-ratchet/compare/v0.2.1...v0.3.0) (2026-12-10)


### Features

* **extension:** an Overview panel with the codebase score, its trend and how files score ([#21](https://github.com/johanpearson/code-ratchet/issues/21)) ([03520be](https://github.com/johanpearson/code-ratchet/commit/03520be932dfb1485b6abf0552815416833805e2))

## [0.2.1](https://github.com/johanpearson/code-ratchet/compare/v0.2.0...v0.2.1) (2026-12-10)


### Performance Improvements

* a faster --list, and a Scores view that rescores files changed on disk ([#19](https://github.com/johanpearson/code-ratchet/issues/19)) ([87805c2](https://github.com/johanpearson/code-ratchet/commit/87805c267c9bdd3eb4231a309a167d79a336d6d1))

## [0.2.0](https://github.com/johanpearson/code-ratchet/compare/v0.1.0...v0.2.0) (2026-12-10)


### Features

* --format badge for a shields.io codebase score badge ([#14](https://github.com/johanpearson/code-ratchet/issues/14)) ([04829af](https://github.com/johanpearson/code-ratchet/commit/04829af9e1901c6835ca4bfbb22b35baa8da97b8))
* a VS Code task that shows findings in the Problems panel ([#10](https://github.com/johanpearson/code-ratchet/issues/10)) ([4999eee](https://github.com/johanpearson/code-ratchet/commit/4999eee3be5f1d49fcf5949413dcab919a58ed91))
* extension icon, self-testing in this repo, and a reordered README ([#16](https://github.com/johanpearson/code-ratchet/issues/16)) ([40b2b1d](https://github.com/johanpearson/code-ratchet/commit/40b2b1d4b93184bff189105abca2066b22d64166))
* **extension:** a sidebar listing the files below 10 with their findings ([#17](https://github.com/johanpearson/code-ratchet/issues/17)) ([5b308dc](https://github.com/johanpearson/code-ratchet/commit/5b308dc1a4a6fe45709839a2a50b253f150c5305))
* JSON and GitHub annotation output, and a library API ([#8](https://github.com/johanpearson/code-ratchet/issues/8)) ([e546801](https://github.com/johanpearson/code-ratchet/commit/e546801ec16728c921249f3399db5ec40953a457))
* VS Code extension and a --file option ([#11](https://github.com/johanpearson/code-ratchet/issues/11)) ([39e5ba8](https://github.com/johanpearson/code-ratchet/commit/39e5ba8db54817b09315e8f67e7f3e676446a276))


### Bug Fixes

* **deps:** force minimatch 11 to clear two Dependabot alerts ([#15](https://github.com/johanpearson/code-ratchet/issues/15)) ([b74ae4c](https://github.com/johanpearson/code-ratchet/commit/b74ae4cf4ceecd12453e0bd6093480b179d34e5c))
