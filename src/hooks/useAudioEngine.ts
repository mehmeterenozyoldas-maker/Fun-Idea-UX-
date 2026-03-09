import { useState, useEffect, useRef, useCallback } from 'react';

// Synthetic impulse response generator for reverb
function createImpulseResponse(audioContext: AudioContext, duration: number, decay: number) {
  const sampleRate = audioContext.sampleRate;
  const length = sampleRate * duration;
  const impulse = audioContext.createBuffer(2, length, sampleRate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const n = length - i;
    left[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
    right[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
  }
  return impulse;
}

export function useAudioEngine() {
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  
  // Nodes
  const masterGainRef = useRef<GainNode | null>(null);
  const lowPassFilterRef = useRef<BiquadFilterNode | null>(null);
  const lowShelfFilterRef = useRef<BiquadFilterNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sweetSpotGainRef = useRef<GainNode | null>(null);
  const slideGainRef = useRef<GainNode | null>(null);
  const slideFilterRef = useRef<BiquadFilterNode | null>(null);

  const initAudio = useCallback(() => {
    if (audioCtxRef.current) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioContextClass();
    audioCtxRef.current = ctx;

    const masterGain = ctx.createGain();
    masterGainRef.current = masterGain;

    const sweetSpotGain = ctx.createGain();
    sweetSpotGain.gain.value = 1.0;
    sweetSpotGainRef.current = sweetSpotGain;

    // Create a simple synth sequence instead of loading an external file
    // to avoid CORS and loading issues.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 110; // A2

    const synthGain = ctx.createGain();
    synthGain.gain.value = 0;

    osc.connect(synthGain);
    synthGain.connect(sweetSpotGain);
    
    osc.start();

    // Simple sequencer
    let step = 0;
    const notes = [110, 110, 220, 110, 164.81, 146.83, 110, 82.41]; // A2, A2, A3, A2, E3, D3, A2, E2
    
    const playStep = () => {
      if (!isPlayingRef.current) return;
      
      const t = ctx.currentTime;
      osc.frequency.setValueAtTime(notes[step % notes.length], t);
      
      // Envelope
      synthGain.gain.cancelScheduledValues(t);
      synthGain.gain.setValueAtTime(0, t);
      synthGain.gain.linearRampToValueAtTime(0.5, t + 0.05);
      synthGain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);
      
      step++;
      setTimeout(playStep, 500); // 120 BPM (500ms per beat)
    };

    // Store references for play/pause
    (ctx as any).synthOsc = osc;
    (ctx as any).synthGain = synthGain;
    (ctx as any).playStep = playStep;

    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 20000; // Start fully open
    lowPass.Q.value = 1.0;
    lowPassFilterRef.current = lowPass;

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 150; // Bass frequencies
    lowShelf.gain.value = 0; // Start flat
    lowShelfFilterRef.current = lowShelf;

    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 2.5, 2.0); // 2.5s reverb, decay 2.0
    convolverRef.current = convolver;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1.0;
    dryGainRef.current = dryGain;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.0;
    wetGainRef.current = wetGain;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyserRef.current = analyser;

    // Sliding Sound (White Noise)
    const bufferSize = ctx.sampleRate * 2; // 2 seconds of noise
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;
    noiseSource.start(0);

    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'bandpass';
    slideFilter.frequency.value = 1000;
    slideFilter.Q.value = 1.0;
    slideFilterRef.current = slideFilter;

    const slideGain = ctx.createGain();
    slideGain.gain.value = 0; // Silent by default
    slideGainRef.current = slideGain;

    noiseSource.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(masterGain); // Connect to master so it gets reverb too

    // Routing
    // Synth -> SweetSpotGain -> LowShelf -> LowPass -> [Dry/Wet Split]
    // Dry -> MasterGain
    // Wet -> Convolver -> MasterGain
    // MasterGain -> Analyser -> Destination

    sweetSpotGain.connect(lowShelf);
    lowShelf.connect(lowPass);

    // Split
    lowPass.connect(dryGain);
    lowPass.connect(convolver);
    convolver.connect(wetGain);

    // Merge
    dryGain.connect(masterGain);
    wetGain.connect(masterGain);

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    setIsReady(true);
  }, []);

  const togglePlay = useCallback(() => {
    if (!audioCtxRef.current) {
      initAudio();
    }
    
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume();
    }

    const newIsPlaying = !isPlayingRef.current;
    isPlayingRef.current = newIsPlaying;
    setIsPlaying(newIsPlaying);

    if (newIsPlaying && audioCtxRef.current) {
      const playStep = (audioCtxRef.current as any).playStep;
      if (playStep) playStep();
    }
  }, [initAudio]);

  // Update audio parameters based on normalized distance (0 to 1) and normalized depth (0 to 1)
  // nd: 0 = exactly at sweet spot, 1 = far away
  // ny: 0 = deep in the sink, 1 = at the rim
  const updateAcoustics = useCallback((nd: number, ny: number, submersion: number = 0) => {
    if (!audioCtxRef.current) return;

    const t = audioCtxRef.current.currentTime + 0.05; // Small lookahead for smooth ramping

    // 1. Depth (Y-axis) affects Low-Pass (muffling) and Reverb (wet mix)
    // Deep in sink (ny=0) -> Muffled (low cutoff), High Reverb
    // At rim (ny=1) -> Clear (high cutoff), Low Reverb
    const minCutoff = 800;
    const maxCutoff = 20000;
    let targetCutoff = minCutoff + (maxCutoff - minCutoff) * ny;
    
    // Apply submersion muffle (drastically cuts frequencies when underwater)
    if (submersion > 0) {
      const muffleFreq = 20000 - (submersion * 19700); // Down to 300Hz
      targetCutoff = Math.min(targetCutoff, muffleFreq);
    }

    lowPassFilterRef.current?.frequency.exponentialRampToValueAtTime(Math.max(targetCutoff, 10), t);

    const maxWet = 0.8;
    const minWet = 0.1;
    const targetWet = maxWet - (maxWet - minWet) * ny;
    wetGainRef.current?.gain.linearRampToValueAtTime(targetWet, t);
    dryGainRef.current?.gain.linearRampToValueAtTime(1.0 - targetWet * 0.5, t); // Reduce dry slightly when wet is high

    // 2. Sweet Spot (Parabolic focal point) affects Gain and Bass EQ
    // At sweet spot (nd=0) -> High Gain, High Bass
    // Away from sweet spot (nd=1) -> Normal Gain, Normal Bass
    const maxGain = 2.5;
    const normalGain = 1.0;
    // Use an exponential curve for the sweet spot effect so it's very pronounced right at the center
    const sweetSpotFactor = Math.pow(1.0 - nd, 4); 
    
    const targetGain = normalGain + (maxGain - normalGain) * sweetSpotFactor;
    sweetSpotGainRef.current?.gain.linearRampToValueAtTime(targetGain, t);

    const maxBassBoost = 15; // dB
    const targetBass = maxBassBoost * sweetSpotFactor;
    lowShelfFilterRef.current?.gain.linearRampToValueAtTime(targetBass, t);

  }, []);

  const getAnalyserData = useCallback(() => {
    if (!analyserRef.current) return new Uint8Array(0);
    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);
    return dataArray;
  }, []);

  const updateSlideSound = useCallback((speed: number, submersion: number = 0) => {
    if (!audioCtxRef.current || !slideGainRef.current || !slideFilterRef.current) return;

    const t = audioCtxRef.current.currentTime + 0.05;
    
    // Map speed (0 to ~1) to volume and frequency
    let targetGain = Math.min(speed * 0.5, 0.3); // Max volume 0.3
    const targetFreq = 500 + speed * 2000; // Pitch goes up with speed

    if (submersion >= 1) {
      targetGain = 0;
    }

    slideGainRef.current.gain.linearRampToValueAtTime(targetGain, t);
    slideFilterRef.current.frequency.linearRampToValueAtTime(targetFreq, t);

    // Auto-fade out if speed drops
    slideGainRef.current.gain.setTargetAtTime(0, t + 0.1, 0.1);
  }, []);

  return {
    isReady,
    isPlaying,
    togglePlay,
    updateAcoustics,
    updateSlideSound,
    getAnalyserData,
    initAudio
  };
}
