# click.mp3 provenance

`click.mp3` is an original sound, synthesised locally by `scripts/generate-click-sound.sh`
with ffmpeg's `aevalsrc` (a decaying 2.4 kHz tick, a 180 Hz body and a 4 ms noise
transient). It is an original work made for this repository and contains no recorded
samples, third-party material or output from any AI or cloud service.

- 0.157 s, 44.1 kHz mono MP3 at 128 kbit/s, 2944 bytes, peak -3.6 dBFS
- sha256 `a19030f69c7ac6ce8e0136b5a7051486ae275abefe5eff796107784f146c65eb`
  (ffmpeg 5.1 with libmp3lame; other encoder versions may change the bytes, not the sound)

Because the file ships in the package, `sounds: true` click sounds work with no
ElevenLabs API key. Keypress and return sounds are still generated with ElevenLabs.
