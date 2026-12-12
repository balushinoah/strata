# Strata

A browser drone synthesizer: four wavetable oscillators, layering, an overtone layer and breakbeats.

**Play it:** https://seekelectricity.github.io/strata/ and press Start.

Play [Twin Suns](https://seekelectricity.github.io/strata/?patch=twin-suns) with the computer keys `A W S E D F T G Y H U J K` or slide across the pitch strip. A plays the original patch, K is an octave higher. Z and X shift octaves. All voices transpose together without restarting their phases. The most recently pressed key takes priority. Release it to return to any note still held. Hold sustains the last note. Switch it off for a release into the room and echo. Glide controls how long each transition takes. Performance transposition leaves the saved patch tuning intact.

## Layering

Play a note, press **L** or **+ Layer**, then play the next. **Shift + a note key** does both at once. Each new layer inherits the current sound and waits for a note or patch change. Up to four independent layers can run together. A sustained layer keeps its oscillator phases, drift, filter and effect tails when you move to another one.

Choose a layer with **1–4** or its name to edit and play it. Each strip has a level slider, **M** to mute and **×** to remove. The oscillator editor, tables and effects follow the selected layer. Output, Phase, History and REC use the sum. The bus trims gain as more layers sound.

Use the bookmark to save the selected patch or the entire stack locally. Reopen the bookmark and choose a saved stack to replace the current layers. Saving stores settings and held notes, not the current audio buffers or oscillator phases.

## Controls

- Select one of four oscillators by its name or waveform. M mutes, S solos. Solo more than one to isolate a combination. Level, coarse pitch relative to A1, tuning, drift and stereo position are independent.
- Drag a point in Harmonics vertically to change one of ten sine partials. Left and right arrows select the partial. Up and down change its weight. The curve between points is a visual guide. Reset restores this voice’s harmonics from the loaded patch.
- Drag the low-pass point horizontally for cutoff and vertically for resonance. The line plots the filter’s frequency response. The point marks the control values. Use the arrow keys for fine adjustments.
- Drive saturates the combined signal before the filter. Echo adds a dark 437 ms repeat. Space adds a synthesized stereo room. The output passes through soft limiting.
- Use the arrows or the name in the header to load a patch. The bookmark saves a named copy in this browser. Save edits before switching patches.
- REC starts a stereo recording. Save take downloads it in the format provided by the browser. Stop also ends recording.

## Views

The editor produces a 2,048-sample cycle per oscillator, peak-scaled when necessary. The AudioWorklet reads those arrays with linear interpolation. Edits crossfade over 25 ms without resetting phase. Tables shows a single source cycle before level, drift and effects. Oscillator strips show two cycles. Frequencies are nominal, before drift.

Artifact is a freely rotatable surface. Four rows of a floating-point texture hold the oscillator cycles, deforming 393,216 points. Their weights follow the audible voices. Stereo RMS drives the expansion.

Phase plots the stereo difference horizontally and sum vertically. History stacks about eight seconds of logarithmic spectra, newest in front. Scope, Spectrum and the peak reading use post-master samples from both channels. The FFT is 8,192 samples and the spectrum displays the stronger channel at each bin.

## Development

```
npm install
npm run dev
```

`npm run build` writes `dist/`. AudioWorklet requires localhost or HTTPS.

## Overtones

**Velvet** is a fifth, stereo layer fed by the actual sound of the entire stack, including distortion and effects. Hold **B** or press and hold Velvet to swell the layer into the mix. Release to let it recede. Tap Velvet to latch it on or off. The input stays live as notes, patches and layers change.

Open **+ Overtones** beside the scope to shape the layer. **Solo** leaves just this layer audible. Drag the edges of the orange spectrum band or use Low and High to find a cluster of harmonics. Gain and Pan adjust the return. **Mute** bypasses it. Closing the controls keeps the sound running.

**Soft** rolls off the upper edge and reduces the direct signal. **Body** blends in a damped octave below, read from overlapping half-speed windows. **Halo** adds dark stereo reflections. Only the two supporting paths are compressed. **Raw** bypasses these treatments for comparison. **Swell** sets the rise time with a longer release. **Breath** adds a repeating swell at the chosen period in seconds. Leave it off for manual phrasing.

**Freeze** loops up to eight seconds of the most recent mix with a short crossfade. The loop keeps the source audio before the band filters, so the edges remain adjustable even after muting the original layers. Pitch changes tape speed by up to an octave each way. **Unfreeze** returns to live input. **Load take** loops an audio file from this device instead, for example a previous REC download.

Save stack remembers the live layer settings. Frozen audio and imported files stay in the current session. Use Solo and REC to keep an isolated take before leaving the page. The filter isolates a frequency range, so it also passes anything else playing in that range.

## Breaks

Press **N** or tap **Breaks** to bring the drums in or out. **Beat** opens the editor without changing playback. Each of the six drum sounds alternates between two recorded takes. Quiet snare hits use separate soft strokes. The audio thread times the hits independently of the visualizer.

- Choose Crosscut, Slipstream, Half light, Razor or Low tide. Each loads a two-bar pattern, tempo, kit balance, stereo room send, kick release and starting values for Tone, Duck and Level. Changing grooves replaces grid edits and resets those three controls. Reseed keeps your mix.
- Each column is a sixteenth note. Tap a hit to toggle it, drag vertically to set its velocity, or Shift-click for a ghost stroke. A full-height hat opens and the next hat chokes it.
- **Reseed** keeps the anchors of the selected groove and generates new pickups and ghost hits. **Evolve** adds variations on the fourth bar and a turnaround on the eighth. Switch it off for an exact two-bar loop.
- Hold **R** or **Fill** to roll. Hold **C** or **Cut** for at least an eighth note to catch the next slice and repeat it in shorter subdivisions. Release to land back on the running groove.
- Swing delays alternate sixteenths. Tone sets the kit brightness. Duck briefly lowers the bass of the drone on each kick, with a lighter dip in the upper harmonics. Solo leaves only the drums audible.

The drums enter after Velvet, keeping the overtone capture clean. The meters and REC include drums. Save stack remembers the beat and its controls. Solo, Fill and Cut remain performance gestures.

Try [Half light over Twin Suns](https://seekelectricity.github.io/strata/?patch=twin-suns&beat=half-light) and press **N**. The kit sends mostly snare, hats and rim to a short stereo room. As the beat fades up, the drone narrows in the sub bass and dips around 185 Hz in the center. Turning the beat off or bringing Level to zero restores the original drone balance.


### Drum sources

The local kit uses [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) recordings by Versilian Studios under [CC0](https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE). Bass Drum 1 is pitched down over a short synthesized fundamental. Modern Snares 1 and 3 supply the head, wires, rim and ghost strokes. The hats use closed and loose Hi-Hat Cymbal strikes. The browser loads the finished 844 KiB reel on first use.

The reel holds two mono banks. The first contains close hits. The second is sliced from an original two-bar break printed at 110 BPM through a shared room, parallel compression and a 24 kHz resampling stage. The break is pitched up to 142 BPM before slicing. Hats and snares favor those slices, while the kick keeps its close low end. Changing tempo shifts the pitch of the upper slices within a limited range. A stereo compressor follows the summed hits before Cut captures them.

Run `python3 tools/kit.py` with NumPy, SciPy and SoundFile to rebuild the reel from the pinned sources. Use `SOLO=1 node tools/premix.cjs 'Half light'` to record the isolated kit.

The interface font is Adwaita Mono, under the SIL Open Font License.
