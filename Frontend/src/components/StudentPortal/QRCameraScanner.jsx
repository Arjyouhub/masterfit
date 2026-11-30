import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  Camera, X, AlertCircle, RefreshCw, Zap, Upload, ArrowRight, 
  CameraOff, Smartphone, CheckCircle2 
} from 'lucide-react';

export default function QRCameraScanner({ onScanSuccess, onClose, title = "Scan MASTERFIT ID Card" }) {
  const [cameraError, setCameraError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [processingFile, setProcessingFile] = useState(false);
  const [manualIdInput, setManualIdInput] = useState('');
  const [isInsecureOrigin, setIsInsecureOrigin] = useState(false);

  const html5QrCodeRef = useRef(null);
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const scannerContainerId = 'reader-qr-canvas-container';

  useEffect(() => {
    // Check if running on an insecure HTTP context (e.g. http://192.168.x.x on mobile)
    const isSecure = typeof window !== 'undefined' && (
      window.isSecureContext || 
      window.location.hostname === 'localhost' || 
      window.location.hostname === '127.0.0.1'
    );
    if (!isSecure) {
      setIsInsecureOrigin(true);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const startScanner = async () => {
      try {
        setCameraError('');
        setScanning(true);

        const html5QrCode = new Html5Qrcode(scannerContainerId);
        html5QrCodeRef.current = html5QrCode;

        const config = {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0
        };

        await html5QrCode.start(
          { facingMode: "environment" },
          config,
          (decodedText) => {
            if (isMounted) {
              stopAndCleanUp().then(() => {
                onScanSuccess(decodedText);
              });
            }
          },
          () => {} // Frame scan failure (expected on empty frames, ignore)
        );
      } catch (err) {
        console.warn("Camera scanner start error:", err);
        if (isMounted) {
          const errStr = String(err?.message || err || '');
          let friendlyMsg = 'Camera access was declined or is unavailable on this device.';

          if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
            friendlyMsg = 'Mobile browsers block live camera on HTTP local network addresses. Please use the "Take Photo with Camera" button below to snap your ID card QR code directly!';
          } else if (errStr.includes('NotAllowedError') || errStr.includes('Permission')) {
            friendlyMsg = 'Camera permission was declined in your browser. Please tap the "Take Photo with Camera" button below or allow camera in site settings.';
          } else if (errStr.includes('NotFoundError') || errStr.includes('DevicesNotFoundError')) {
            friendlyMsg = 'No camera device found on this machine. You can take/upload a photo of the QR code or enter your ID below.';
          }

          setCameraError(friendlyMsg);
          setScanning(false);
        }
      }
    };

    const stopAndCleanUp = async () => {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        try {
          await html5QrCodeRef.current.stop();
        } catch (e) {
          console.warn("Camera stop error:", e);
        }
      }
    };

    startScanner();

    return () => {
      isMounted = false;
      stopAndCleanUp();
    };
  }, []);

  const handleClose = async () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      try {
        await html5QrCodeRef.current.stop();
      } catch (e) {}
    }
    onClose();
  };

  const toggleTorch = async () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      try {
        await html5QrCodeRef.current.applyVideoConstraints({
          advanced: [{ torch: !torchOn }]
        });
        setTorchOn(!torchOn);
      } catch (e) {
        console.warn("Torch not supported on this device:", e);
      }
    }
  };

  // Scan QR Code from Photo (Camera Snap or Upload)
  const handleFileScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessingFile(true);
    setCameraError('');

    try {
      // Stop live camera if running
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        try {
          await html5QrCodeRef.current.stop();
        } catch (err) {}
      }

      let scanner = html5QrCodeRef.current;
      if (!scanner) {
        scanner = new Html5Qrcode(scannerContainerId);
        html5QrCodeRef.current = scanner;
      }

      const decodedText = await scanner.scanFile(file, false);
      if (decodedText) {
        onScanSuccess(decodedText);
      } else {
        throw new Error('No QR code detected in this photo.');
      }
    } catch (err) {
      console.warn("File QR scan error:", err);
      setCameraError('Could not detect a clear QR code in this photo. Please hold your camera closer to the MASTERFIT ID Card QR code with good lighting and snap again.');
    } finally {
      setProcessingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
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
      {/* Hidden File Inputs for native mobile camera shutter & gallery */}
      <input 
        type="file" 
        accept="image/*" 
        capture="environment" 
        ref={fileInputRef} 
        onChange={handleFileScan} 
        style={{ display: 'none' }} 
      />
      <input 
        type="file" 
        accept="image/*" 
        ref={galleryInputRef} 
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
          {/* Always mount reader container in DOM so scanFile has a target element */}
          <div 
            className="camera-viewfinder-wrapper"
            style={{ display: cameraError ? 'none' : 'block' }}
          >
            <div id={scannerContainerId} className="camera-feed-area"></div>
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

              {/* Shutter photo action */}
              <div className="fallback-scan-actions">
                <button 
                  type="button" 
                  className="photo-shutter-btn primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingFile}
                >
                  <Camera size={18} />
                  <span>{processingFile ? 'Processing Photo...' : '📷 Take Photo of ID Card QR'}</span>
                </button>

                <button 
                  type="button" 
                  className="photo-shutter-btn secondary"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={processingFile}
                >
                  <Upload size={16} />
                  <span>Upload QR Image</span>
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
          {!cameraError && (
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
        .camera-feed-area {
          width: 100% !important;
          height: 100% !important;
        }
        .camera-feed-area video {
          object-fit: cover !important;
          width: 100% !important;
          height: 100% !important;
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
        .photo-shutter-btn.secondary {
          background: #1e2638;
          border: 1px solid #2a3449;
          color: #f8fafc;
        }
        .photo-shutter-btn.secondary:hover {
          background: #28334a;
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
