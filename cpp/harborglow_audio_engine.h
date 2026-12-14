#pragma once

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Command ring ABI, protocol v3 (mirrored in src/systems/audio/audioProtocol.ts).
 *
 * Every record is DSP_AUDIO_COMMAND_BYTES, little-endian:
 *
 *    0 int32   type            1 NoteOn, 2 NoteOff, 3 StopAll, 4 SetEffects
 *    4 int32   voice_id
 *    8 float   frequency       NoteOn
 *   12 float   velocity        NoteOn
 *   16 int32   waveform        NoteOn
 *   20 float   attack/decay/sustain/release (4 × float, NoteOn)
 *   36 float   lowpass_hz      SetEffects
 *   40 float   distortion      SetEffects
 *   44 int32   bit_depth       SetEffects
 *   48 float   delay_seconds / delay_feedback / chorus_depth (SetEffects)
 *   60 uint8   room_preset     SetEffects
 *   61 uint8   room_mix × 255  SetEffects
 *   62 uint8   delay_mix × 255 SetEffects: level of the delay / chorus tap.
 *                              The tap is silent while delay_seconds and
 *                              chorus_depth are both 0, whatever this says
 *   63 uint8   reserved
 *   64 double  frame           AudioContext frame the command takes effect at;
 *                              any frame at or before the current quantum
 *                              applies at the start of that quantum
 *   72 uint32  note_id         NoteOn tags the voice; a NoteOff with a nonzero
 *                              note_id only releases the note it tags
 *   76 uint32  reserved
 *
 * v3 (from v2): delay_mix at 62. Before it the tap was always summed at full
 * level, so dry settings rendered x[n] + x[n-1].
 *
 * StopAll ignores `frame`: it silences every voice and drops every command
 * queued before it, at the start of the quantum that drains it.
 */
int dsp_audio_engine_protocol_version(void);
int dsp_audio_engine_command_bytes(void);

int dsp_audio_engine_init(float sample_rate);
void dsp_audio_engine_note_on(
    int voice_id, float frequency, float velocity, int waveform,
    float attack, float decay, float sustain, float release);
void dsp_audio_engine_note_off(int voice_id);
/** lowpass_hz >= 20000 bypasses the low-pass; mixes are 0..1. */
void dsp_audio_engine_set_effects(
    float lowpass_hz, float distortion, int bit_depth,
    float delay_seconds, float delay_feedback, float delay_mix,
    float chorus_depth, int room_preset, float room_mix);
/** Render immediately, ignoring the scheduled command queue. */
void dsp_audio_engine_render(float* out_left, float* out_right, int frame_count);
void dsp_audio_engine_stop_all(void);
float dsp_audio_engine_rms(void);
float dsp_audio_engine_peak(void);

/** Queue one command record; returns 0 when the queue is full. */
int dsp_audio_engine_enqueue(const void* record);
/** Move records from a dsp_ring_* command ring into the queue; returns the count moved. */
int dsp_audio_engine_drain(void* command_ring);
/** Commands waiting for their frame. */
int dsp_audio_engine_pending(void);
/**
 * Render `frame_count` frames starting at absolute frame `start_frame`,
 * applying queued commands at their frames by splitting the block.
 */
void dsp_audio_engine_process(
    float* out_left, float* out_right, int frame_count, double start_frame);

#ifdef __cplusplus
}
#endif
