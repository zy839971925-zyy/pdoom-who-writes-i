# audio/

原曲及引擎音频不随源码分发。请将有权使用的原曲放在 `audio/pdoom.mp3`，运行 `bash tools/prepare_audio.sh` 生成 `audio/song.m4a`。

Audio files are not distributed. Supply a lawfully obtained copy locally and run the preparation script.

- `pdoom.mp3`：原曲。**成片时间轴以它的 t=0 为准。**
- `song.m4a`：原曲前补 0.543 s 静音，引擎预览和 data/*.json 用它的时间轴（可用 `bash tools/prepare_audio.sh` 从 pdoom.mp3 重新生成）。

`tools/render.sh` 从引擎时间 t=0.543 开渲并混入 pdoom.mp3，导出的成片与原曲逐帧对齐。
歌曲及歌词版权归原作者所有，不在本仓库 MIT 许可范围内（见根目录 README 的致谢）。

`pdoom.mp3` is the original song (final renders align to its t=0); `song.m4a` is the same song with 0.543 s of lead-in, used by the engine.
The song and lyrics belong to their authors and are not covered by the MIT licence.
