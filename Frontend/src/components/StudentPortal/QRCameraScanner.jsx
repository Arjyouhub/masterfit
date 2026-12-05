import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { 
  Camera, X, Zap, ArrowRight, CameraOff
} from 'lucide-react';

export default function QRCameraScanner({ onScanSuccess, onClose, title = "Scan MASTERFIT ID Card" }) {
  const [cameraError, setCameraError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [processingFile, setProcessingFile] = useState(false);
  const [manualIdInput, setManualIdInput] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const fileInputRef = useRef(null);
  const hasScannedRef = useRef(false);
  const barcodeDetectorRef = useRef(null);
  const onScanSuccessRef = useRef(onScanSuccess);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors during cleanup
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let isMounted = true;
    hasScannedRef.current = false;

    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        barcodeDetectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        barcodeDetectorRef.current = null;
      }
    }

    const startCamera = async () => {
      try {
        setCameraError('');
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera API not supported in this browser or insecure HTTP context.');
        }

        const constraints = {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        };

        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch {
          // Fallback to any available camera
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          const caps = typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {};
          if (caps.torch) setTorchSupported(true);
          if (caps.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            try {
              await videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
            } catch {
              // Continuous autofocus not supported on this device
            }
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }

        let lastScanTime = 0;
        let detecting = false;

        const scanFrame = async (timestamp) => {
          if (!isMounted || hasScannedRef.current) return;

          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth > 0 && timestamp - lastScanTime >= 70 && !detecting) {
            lastScanTime = timestamp;
            detecting = true;

            try {
              let decodedText = null;

              // 1. Try native hardware-accelerated BarcodeDetector if available
              if (barcodeDetectorRef.current) {
                try {
                  const codes = await barcodeDetectorRef.current.detect(video);
                  if (codes && codes.length > 0 && codes[0].rawValue) {
                    decodedText = codes[0].rawValue;
                  }
                } catch {
                  // Fallback to jsQR
                }
              }

              // 2. Fallback / parallel jsQR decode on canvas
              if (!decodedText) {
                const canvas = canvasRef.current || document.createElement('canvas');
                canvasRef.current = canvas;

                // Scale down to max 720px wide for fast, accurate jsQR scanning
                const scale = Math.min(1, 720 / video.videoWidth);
                const w = Math.max(1, Math.round(video.videoWidth * scale));
                const h = Math.max(1, Math.round(video.videoHeight * scale));

                if (canvas.width !== w || canvas.height !== h) {
                  canvas.width = w;
                  canvas.height = h;
                }

                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(video, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
                if (qr && qr.data) {
                  decodedText = qr.data;
                }
              }

              if (decodedText && isMounted && !hasScannedRef.current) {
                hasScannedRef.current = true;
                stopCamera();
                onScanSuccessRef.current?.(decodedText);
                return;
              }
            } finally {
              detecting = false;
            }
          }

          if (isMounted && !hasScannedRef.current) {
            rafRef.current = requestAnimationFrame(scanFrame);
          }
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        console.warn("Camera scanner start error:", err);
        if (!isMounted) return;

        const errStr = String(err?.message || err || '');
        let friendlyMsg = 'Camera access was declined or is unavailable on this device.';

        if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          friendlyMsg = 'Mobile browsers block live camera on HTTP addresses. Please tap "Take Photo of ID Card QR" below to scan directly with your camera!';
        } else if (errStr.includes('NotAllowedError') || errStr.includes('Permission')) {
          friendlyMsg = 'Camera permission was declined in your browser. Please tap "Take Photo of ID Card QR" below or allow camera in site settings.';
        } else if (errStr.includes('NotFoundError') || errStr.includes('DevicesNotFoundError')) {
          friendlyMsg = 'No live camera detected. You can take a photo of the QR code or enter your Student ID below.';
        }

        setCameraError(friendlyMsg);
      }
    };

    startCamera();

    return () => {
      isMounted = false;
      stopCamera();
    };
  }, []);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      setTorchOn(!torchOn);
    } catch (e) {
      console.warn("Torch not supported on this device:", e);
    }
  };

  // Decode QR from captured camera photo using BarcodeDetector + jsQR (full + center-crop)
  const scanImageFileReliably = async (file) => {
    const bitmap = await createImageBitmap(file);

    try {
      // 1. Native BarcodeDetector on full bitmap
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const codes = await detector.detect(bitmap);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            return codes[0].rawValue;
          }
        } catch {
          // Fallback to jsQR
        }
      }

      // 2. jsQR on downscaled full image (max 1200px)
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0, w, h);

      const fullData = ctx.getImageData(0, 0, w, h);
      const fullQr = jsQR(fullData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (fullQr && fullQr.data) return fullQr.data;

      // 3. jsQR on 60% center crop (helps when QR is small in center of camera photo)
      const cropSize = Math.round(Math.min(bitmap.width, bitmap.height) * 0.6);
      const sx = Math.max(0, Math.round((bitmap.width - cropSize) / 2));
      const sy = Math.max(0, Math.round((bitmap.height - cropSize) / 2));

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = 900;
      cropCanvas.height = 900;
      const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
      cropCtx.drawImage(bitmap, sx, sy, cropSize, cropSize, 0, 0, 900, 900);

      const cropData = cropCtx.getImageData(0, 0, 900, 900);
      const cropQr = jsQR(cropData.data, 900, 900, { inversionAttempts: 'attemptBoth' });
      if (cropQr && cropQr.data) return cropQr.data;

      return null;
    } finally {
      bitmap.close?.();
    }
  };

  // Scan QR Code from Camera Photo
  const handleFileScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessingFile(true);
    setCameraError('');

    try {
      stopCamera();
      const decodedText = await scanImageFileReliably(file);
      if (decodedText) {
        onScanSuccess(decodedText);
      } else {
        throw new Error('No QR code detected in this photo.');
      }
    } catch (err) {
      console.warn("Camera photo QR scan error:", err);
      setCameraError('Could not detect a clear QR code in this photo. Please hold your camera closer to the MASTERFIT ID Card QR code with good lighting and try again.');
    } finally {
      setProcessingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Direct manual ID submit fallback
  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualIdInput.trim();
    if (clean) {
      handleClose();
      onScanSuccess(clean);
    }
  };

  return (
    <div className="qr-modal-backdrop">
      {/* Hidden File Input for native mobile camera shutter ONLY (no gallery upload) */}
      <input 
        type="file" 
        accept="image/*" 
        capture="environment" 
        ref={fileInputRef} 
        onChange={handleFileScan} 
        style={{ display: 'none' }} 
      />

      <div className="qr-modal-content">
        <div className="qr-modal-header">
          <div className="qr-modal-title">
            <Camera size={20} color="#ef4444" />
            <span>{title}</span>
          </div>
          <button className="qr-modal-close" onClick={handleClose} title="Close Scanner">
            <X size={20} />
          </button>
        </div>

        <div className="qr-modal-body">
          {/* Live Native Video Viewfinder */}
          <div 
            className="camera-viewfinder-wrapper"
            style={{ display: cameraError ? 'none' : 'block' }}
          >
            <video 
              ref={videoRef} 
              className="camera-feed-video" 
              playsInline 
              muted 
              autoPlay 
            />
            <div className="viewfinder-overlay">
              <div className="scan-corner top-left"></div>
              <div className="scan-corner top-right"></div>
              <div className="scan-corner bottom-left"></div>
              <div className="scan-corner bottom-right"></div>
              <div className="scan-laser-line"></div>
            </div>
          </div>

          {/* Fallback View when camera access is declined / blocked on HTTP / unavailable */}
          {cameraError && (
            <div className="camera-error-container">
              <div className="error-icon-circle">
                <CameraOff size={32} color="#f87171" />
              </div>
              <h4>Live Camera Access Unavailable</h4>
              <p className="camera-error-msg">{cameraError}</p>

              {/* Shutter photo action (Camera only, no upload or retry button) */}
              <div className="fallback-scan-actions">
                <button 
                  type="button" 
                  className="photo-shutter-btn primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingFile}
                >
                  <Camera size={18} />
                  <span>{processingFile ? 'Scanning Photo...' : 'Take Photo of ID Card QR'}</span>
                </button>
              </div>

              {/* Manual ID Input Fallback */}
              <div className="manual-id-fallback-box">
                <div className="fallback-divider">
                  <span>OR SIGN IN WITH STUDENT ID</span>
                </div>
                <form onSubmit={handleManualSubmit} className="manual-id-form">
                  <input 
                    type="text" 
                    placeholder="e.g. MF-KTY-0001 or 1"
                    value={manualIdInput}
                    onChange={(e) => setManualIdInput(e.target.value)}
                    className="manual-id-input"
                  />
                  <button type="submit" disabled={!manualIdInput.trim()} className="manual-id-submit-btn">
                    <span>Continue</span>
                    <ArrowRight size={15} />
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Active Live Scanner Instructions & Snap Photo Quick Action */}
          {!cameraError && (
            <div className="qr-modal-instructions">
              <p>Align the QR code on your MASTERFIT ID Card inside the camera frame</p>
              
              <div className="quick-snap-alternative">
                <span>Camera blurry or slow?</span>
                <button 
                  type="button" 
                  className="quick-photo-link"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={14} />
                  <span>Take Quick Photo Instead</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="qr-modal-footer">
          {!cameraError && torchSupported && (
            <button 
              type="button" 
              className={`torch-toggle-btn ${torchOn ? 'active' : ''}`}
              onClick={toggleTorch}
              title="Toggle Flashlight"
            >
              <Zap size={16} />
              <span>{torchOn ? 'Torch ON' : 'Torch OFF'}</span>
            </button>
          )}

          <button 
            type="button" 
            className="photo-action-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Take Photo with phone camera"
          >
            <Camera size={15} />
            <span>Snap Photo</span>
          </button>

          <button type="button" className="student-btn secondary" onClick={handleClose}>
            Close
          </button>
        </div>
      </div>

      <style>{`
        .qr-modal-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.88);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 100000;
          padding: 16px;
        }
        .qr-modal-content {
          background: #11141d;
          border: 1px solid #232b3e;
          border-radius: 18px;
          max-width: 460px;
          width: 100%;
          overflow: hidden;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.85);
          animation: qrModalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes qrModalPop {
          from { opacity: 0; transform: scale(0.94); }
          to { opacity: 1; transform: scale(1); }
        }
        .qr-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 20px;
          border-bottom: 1px solid #1f2738;
          background: #090c12;
        }
        .qr-modal-title {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #f8fafc;
          font-weight: 700;
          font-size: 1.05rem;
        }
        .qr-modal-close {
          background: transparent;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          border-radius: 6px;
          transition: all 0.2s;
        }
        .qr-modal-close:hover {
          color: #f87171;
          background: rgba(239, 68, 68, 0.1);
        }
        .qr-modal-body {
          padding: 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .camera-viewfinder-wrapper {
          position: relative;
          width: 100%;
          max-width: 320px;
          height: 320px;
          border-radius: 14px;
          overflow: hidden;
          background: #000;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        }
        .camera-feed-video {
          object-fit: cover;
          width: 100%;
          height: 100%;
          display: block;
          border-radius: 14px;
        }
        .viewfinder-overlay {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          pointer-events: none;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .scan-corner {
          position: absolute;
          width: 28px;
          height: 28px;
          border-color: #ef4444;
          border-style: solid;
        }
        .scan-corner.top-left {
          top: 30px;
          left: 30px;
          border-width: 3px 0 0 3px;
          border-top-left-radius: 6px;
        }
        .scan-corner.top-right {
          top: 30px;
          right: 30px;
          border-width: 3px 3px 0 0;
          border-top-right-radius: 6px;
        }
        .scan-corner.bottom-left {
          bottom: 30px;
          left: 30px;
          border-width: 0 0 3px 3px;
          border-bottom-left-radius: 6px;
        }
        .scan-corner.bottom-right {
          bottom: 30px;
          right: 30px;
          border-width: 0 3px 3px 0;
          border-bottom-right-radius: 6px;
        }
        .scan-laser-line {
          position: absolute;
          width: calc(100% - 60px);
          height: 2px;
          background: linear-gradient(90deg, transparent, #ef4444, #f87171, #ef4444, transparent);
          box-shadow: 0 0 8px #ef4444;
          animation: scanLaser 2.2s infinite ease-in-out;
        }
        @keyframes scanLaser {
          0% { top: 35px; opacity: 0.3; }
          50% { top: calc(100% - 35px); opacity: 1; }
          100% { top: 35px; opacity: 0.3; }
        }
        .qr-modal-instructions {
          margin-top: 14px;
          text-align: center;
        }
        .qr-modal-instructions p {
          color: #94a3b8;
          font-size: 0.85rem;
          margin: 0;
        }
        .quick-snap-alternative {
          margin-top: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.78rem;
          color: #64748b;
        }
        .quick-photo-link {
          background: transparent;
          border: none;
          color: #f87171;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-weight: 600;
          font-size: 0.78rem;
          cursor: pointer;
          text-decoration: underline;
        }
        .camera-error-container {
          text-align: center;
          padding: 16px 12px;
          display: flex;
          flex-direction: column;
          align-items: center;
          width: 100%;
          box-sizing: border-box;
        }
        .error-icon-circle {
          width: 58px;
          height: 58px;
          border-radius: 50%;
          background: rgba(239, 68, 68, 0.12);
          border: 1px solid rgba(239, 68, 68, 0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 12px;
        }
        .camera-error-container h4 {
          color: #f8fafc;
          margin: 0 0 6px 0;
          font-size: 1.08rem;
          font-weight: 700;
        }
        .camera-error-msg {
          color: #94a3b8;
          font-size: 0.82rem;
          line-height: 1.45;
          margin: 0 0 16px 0;
          max-width: 360px;
        }
        .fallback-scan-actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
          width: 100%;
          max-width: 340px;
        }
        .photo-shutter-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 18px;
          border-radius: 12px;
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }
        .photo-shutter-btn.primary {
          background: linear-gradient(135deg, #e50914 0%, #b20710 100%);
          border: none;
          color: #ffffff;
          box-shadow: 0 4px 16px rgba(229, 9, 20, 0.35);
        }
        .photo-shutter-btn.primary:hover {
          background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
          transform: translateY(-1px);
        }
        .manual-id-fallback-box {
          margin-top: 18px;
          width: 100%;
          max-width: 340px;
        }
        .fallback-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 12px;
          position: relative;
        }
        .fallback-divider span {
          background: #11141d;
          padding: 0 8px;
          color: #64748b;
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.5px;
        }
        .manual-id-form {
          display: flex;
          gap: 8px;
        }
        .manual-id-input {
          flex: 1;
          background: #090c12;
          border: 1px solid #232b3e;
          border-radius: 8px;
          padding: 9px 12px;
          color: #f8fafc;
          font-size: 0.85rem;
          outline: none;
        }
        .manual-id-input:focus {
          border-color: #ef4444;
        }
        .manual-id-submit-btn {
          display: flex;
          align-items: center;
          gap: 4px;
          background: linear-gradient(135deg, #e50914 0%, #b20710 100%);
          border: none;
          color: #ffffff;
          padding: 0 14px;
          border-radius: 8px;
          font-size: 0.82rem;
          font-weight: 700;
          cursor: pointer;
        }
        .manual-id-submit-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .qr-modal-footer {
          padding: 12px 20px;
          border-top: 1px solid #1f2738;
          background: #090c12;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .torch-toggle-btn, .photo-action-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: #1e2638;
          border: 1px solid #2a3449;
          color: #cbd5e1;
          padding: 7px 12px;
          border-radius: 8px;
          font-size: 0.78rem;
          cursor: pointer;
          transition: all 0.2s;
        }
        .torch-toggle-btn.active {
          background: #e50914;
          color: #ffffff;
          font-weight: 700;
        }
        .photo-action-btn:hover, .torch-toggle-btn:hover {
          background: #28334a;
          color: #f8fafc;
        }
        .student-btn.secondary {
          background: transparent;
          border: 1px solid #2a3449;
          color: #94a3b8;
          padding: 7px 14px;
          border-radius: 8px;
          font-size: 0.78rem;
          cursor: pointer;
        }
        .student-btn.secondary:hover {
          color: #f8fafc;
          border-color: #475569;
        }
      `}</style>
    </div>
  );
}
