import { useCallback, useEffect, useRef, useState } from 'react';
import {
  captureCanvasScreenshot,
  downloadBlob,
  RecordingEngine,
} from '../engines/RecordingEngine';

export function useRecording() {
  const engineRef = useRef<RecordingEngine>(new RecordingEngine());
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [lastExportMessage, setLastExportMessage] = useState<string | null>(null);

  const startTimerRef = useRef<number>(0);

  const startRecording = useCallback(
    (canvas: HTMLCanvasElement | null, audioStream: MediaStream | null) => {
      if (!canvas) {
        setRecordingError('Preview canvas is not ready for recording.');
        return false;
      }
      if (engineRef.current.isRecording()) return true;

      setRecordingError(null);
      setLastExportMessage(null);
      startTimerRef.current = performance.now();
      setElapsedMs(0);

      engineRef.current.startRecording(
        canvas,
        audioStream,
        (result) => {
          setIsRecording(false);
          setElapsedMs(0);
          const filename = `live-photo-avatar-${new Date()
            .toISOString()
            .replace(/[:.]/g, '-')}.webm`;
          downloadBlob(result.blob, filename);
          setLastExportMessage(
            `Saved ${filename} (${(result.durationMs / 1000).toFixed(1)}s)`,
          );
        },
        (msg) => {
          setIsRecording(false);
          setElapsedMs(0);
          setRecordingError(msg);
        },
      );

      setIsRecording(true);
      return true;
    },
    [],
  );

  const stopRecording = useCallback(() => {
    engineRef.current.stopRecording();
  }, []);

  const takeScreenshot = useCallback((canvas: HTMLCanvasElement | null): boolean => {
    if (!canvas) {
      setRecordingError('Preview canvas is not ready for screenshot.');
      return false;
    }
    const ok = captureCanvasScreenshot(canvas);
    if (ok) {
      setRecordingError(null);
      setLastExportMessage('PNG screenshot downloaded.');
    } else {
      setRecordingError('Failed to capture PNG screenshot.');
    }
    return ok;
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setElapsedMs(performance.now() - startTimerRef.current);
    }, 200);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    const eng = engineRef.current;
    return () => {
      if (eng.isRecording()) {
        eng.stopRecording();
      }
    };
  }, []);

  return {
    isRecording,
    elapsedMs,
    recordingError,
    lastExportMessage,
    startRecording,
    stopRecording,
    takeScreenshot,
    clearMessages: () => {
      setRecordingError(null);
      setLastExportMessage(null);
    },
  };
}
