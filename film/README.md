# Still True demo film

Source for film/still-true-demo-novo.mp4 (116.6 s, 1920x1080, silent track, narration timed in VO-FINAL.md).

- tools/scenes.mjs: records live-site scenes over CDP into capture/ (one owned tab id, no shared-tab actions)
- remotion/: bespoke scenes, captions, camera and callouts; remotion/beats.ts is the single source for picture, captions and VO
- tools/gen-vo.mjs: regenerates VO-FINAL.md from beats.ts and fails when a line cannot be spoken in its beat
- tools/resetup.mjs: Reset demo then Set up demo on the live site, leaving the demo-ready dataset
