import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLipSyncEngine, type LipSyncSample } from '../engines/AudioLipSyncEngine';

export interface LoadedAudioFileInfo {
  name: string;
  size: number;
  durationSec: number;
  objectUrl: string;
}

const SILENT_SAMPLE: LipSyncSample = {
  opening: 0,
  widthScale: 1,
  smileBias: 0,
  headPulse: 0,
  level: 0,
  viseme: 'sil',
};

export function useAudioAnalysis(mouthSize: number, micSensitivity: number) {
  const engineRef = useRef<AudioLipSyncEngine>(new AudioLipSyncEngine());
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const [micActive, setMicActive] = useState(false);
  const [micStatus, setMicStatus] = useState<'idle' | 'requesting' | 'active' | 'denied' | 'error'>('idle');
  const [micError, setMicError] = useState<string | null>(null);

  const [audioFile, setAudioFile] = useState<LoadedAudioFileInfo | null>(null);
  const [isPlayingFile, setIsPlayingFile] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [detectedViseme, setDetectedViseme] = useState<'sil' | 'aa' | 'ee' | 'oh' | 'mbp'>('sil');

  const mouthSizeRef = useRef(mouthSize);
  mouthSizeRef.current = mouthSize;
  const sensitivityRef = useRef(micSensitivity);
  sensitivityRef.current = micSensitivity;

  const onPlaybackEndedRef = useRef<(() => void) | null>(null);

  const startMic = useCallback(async (): Promise<boolean> => {
    setMicError(null);
    setMicStatus('requesting');
    try {
      await engineRef.current.startMicrophone();
      setMicActive(true);
      setMicStatus('active');
      return true;
    } catch (err) {
      setMicActive(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
        setMicError('Microphone permission denied. Please allow microphone access in browser settings.');
      } else {
        setMicStatus('error');
        setMicError(err instanceof Error ? err.message : 'Unable to access microphone.');
      }
      return false;
    }
  }, []);

  const stopMic = useCallback(() => {
    engineRef.current.stopMicrophone();
    setMicActive(false);
    setMicStatus('idle');
    setMicError(null);
    setAudioLevel(0);
  }, []);

  const toggleMic = useCallback(async () => {
    if (micActive) stopMic();
    else await startMic();
  }, [micActive, startMic, stopMic]);

  const loadAudioFile = useCallback((file: File) => {
    setAudioError(null);
    const isAudio =
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|webm|flac)$/i.test(file.name);
    if (!isAudio) {
      setAudioError('Unsupported audio format. Please select MP3, WAV, OGG, M4A, or WEBM.');
      return;
    }

    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }
    engineRef.current.detachAudioElement();

    setAudioFile((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });

    const objectUrl = URL.createObjectURL(file);
    const el = new Audio(objectUrl);
    el.preload = 'metadata';

    el.onloadedmetadata = () => {
      setAudioFile({
        name: file.name,
        size: file.size,
        durationSec: Number.isFinite(el.duration) ? el.duration : 0,
        objectUrl,
      });
    };
    el.ontimeupdate = () => setCurrentTimeSec(el.currentTime);
    el.onended = () => {
      setIsPlayingFile(false);
      setCurrentTimeSec(0);
      setAudioLevel(0);
      onPlaybackEndedRef.current?.();
    };
    el.onerror = () => {
      setAudioError('Unable to decode the selected audio file.');
      setIsPlayingFile(false);
    };

    audioElementRef.current = el;
  }, []);

  const playAudio = useCallback(async (fromStart = false): Promise<boolean> => {
    const el = audioElementRef.current;
    if (!el) return false;
    setAudioError(null);
    try {
      if (fromStart) el.currentTime = 0;
      engineRef.current.attachAudioElement(el);
      await el.play();
      setIsPlayingFile(true);
      return true;
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play audio file.');
      setIsPlayingFile(false);
      return false;
    }
  }, []);

  const pauseAudio = useCallback(() => {
    const el = audioElementRef.current;
    if (!el) return;
    el.pause();
    setIsPlayingFile(false);
  }, []);

  const stopAudio = useCallback(() => {
    const el = audioElementRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsPlayingFile(false);
    setCurrentTimeSec(0);
    setAudioLevel(0);
  }, []);

  const sampleLipSyncFrame = useCallback((): LipSyncSample => {
    if (!micActive && !isPlayingFile) return SILENT_SAMPLE;
    return engineRef.current.sampleMouthOpening(
      mouthSizeRef.current,
      sensitivityRef.current,
    );
  }, [micActive, isPlayingFile]);

  const getRecordingAudioStream = useCallback((): MediaStream | null => {
    return engineRef.current.getActiveAudioStreamForRecording();
  }, []);

  useEffect(() => {
    if (!micActive && !isPlayingFile) {
      setAudioLevel(0);
      setDetectedViseme('sil');
      return;
    }
    const timer = window.setInterval(() => {
      const sample = engineRef.current.sampleMouthOpening(
        mouthSizeRef.current,
        sensitivityRef.current,
      );
      setAudioLevel(sample.level);
      setDetectedViseme(sample.viseme);
    }, 66);
    return () => window.clearInterval(timer);
  }, [micActive, isPlayingFile]);

  useEffect(() => {
    const engine = engineRef.current;
    return () => {
      if (audioElementRef.current) audioElementRef.current.pause();
      engine.dispose();
    };
  }, []);

  return {
    micActive,
    micStatus,
    micError,
    toggleMic,
    stopMic,
    audioFile,
    isPlayingFile,
    currentTimeSec,
    audioError,
    audioLevel,
    detectedViseme,
    adapterInfo: engineRef.current.getAdapterInfo(),
    loadAudioFile,
    playAudio,
    pauseAudio,
    stopAudio,
    sampleLipSyncFrame,
    getRecordingAudioStream,
    onPlaybackEndedRef,
  };
}
