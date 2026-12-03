import React, { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface CameraPreviewModalProps {
  open: boolean;
  onClose: () => void;
}

export const CameraPreviewModal: React.FC<CameraPreviewModalProps> = ({ open, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let activeStream: MediaStream | null = null;
    setError(null);

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        activeStream = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Camera permission was denied or no camera device is available.'
        );
      });

    return () => {
      activeStream?.getTracks().forEach((track) => track.stop());
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl bg-[#0D1424] border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Camera className="w-4 h-4 text-cyan-400" />
            <span>Live Camera Viewfinder</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-[#060A12]">
          {error ? (
            <div className="py-12 text-center text-sm text-red-300">{error}</div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full aspect-video rounded-xl bg-black object-cover"
            />
          )}
        </div>
      </div>
    </div>
  );
};
