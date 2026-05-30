"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseCameraResult {
  setVideoRef: (node: HTMLVideoElement | null) => void;
  isActive: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

function describeCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
      case "SecurityError":
        return "Camera access was denied. Enable camera permissions and try again.";
      case "NotFoundError":
      case "OverconstrainedError":
        return "No camera was found on this device.";
      case "NotReadableError":
        return "The camera is already in use by another app.";
      default:
        return "Unable to access the camera. Please try again.";
    }
  }
  return "Unable to access the camera. Please try again.";
}

export function useCamera(): UseCameraResult {
  const videoNodeRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attachStream = useCallback((node: HTMLVideoElement) => {
    if (!streamRef.current) return;
    node.srcObject = streamRef.current;
    void node.play().catch(() => {});
  }, []);

  const setVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      videoNodeRef.current = node;
      if (node) {
        attachStream(node);
      }
    },
    [attachStream],
  );

  const stop = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoNodeRef.current) {
      videoNodeRef.current.srcObject = null;
    }
    setIsActive(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoNodeRef.current) {
        attachStream(videoNodeRef.current);
      }
      setIsActive(true);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(describeCameraError(err));
      setIsActive(false);
    }
  }, [attachStream]);

  useEffect(() => stop, [stop]);

  return { setVideoRef, isActive, error, start, stop };
}
