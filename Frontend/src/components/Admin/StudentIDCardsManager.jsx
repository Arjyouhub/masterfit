import React, { useState, useEffect, useRef } from 'react';
import { 
  CreditCard, Search, Filter, Printer, Download, RefreshCw, ShieldAlert, ShieldCheck,
  CheckCircle, Clock, Eye, AlertCircle, Sparkles, Check, ChevronDown, CheckSquare, Square,
  RotateCcw, Wifi, Copy, X
} from 'lucide-react';
import StudentIDCard from '../StudentPortal/StudentIDCard.jsx';

export default function StudentIDCardsManager({ apiBaseUrl, sessionToken, userRole, userBranch, userBatch, branches = [], batches = [] }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [wifiIp, setWifiIp] = useState('192.168.31.239');
  const [wifiCopied, setWifiCopied] = useState(false);
  const [hideWifiBanner, setHideWifiBanner] = useState(false);

  // Filters
  const [selectedBranch, setSelectedBranch] = useState(userBranch || 'All');
  const [selectedBatch, setSelectedBatch] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Selection
  const [previewingStudent, setPreviewingStudent] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [bulkPrintingMode, setBulkPrintingMode] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(null);

  // Sync selectedBranch if userBranch updates asynchronously
  useEffect(() => {
    if (userBranch && userRole !== 'superadmin' && userRole !== 'developer') {
      setSelectedBranch(userBranch);
    }
  }, [userBranch, userRole]);

  // Fetch local Wi-Fi IP for phone testing
  useEffect(() => {
    fetch(`${apiBaseUrl}/system/network-info`)
      .then(r => r.json())
      .then(d => {
        if (d && d.wifiIp) {
          setWifiIp(d.wifiIp);
          if (typeof window !== 'undefined') {
            window.__MASTERFIT_WIFI_IP__ = d.wifiIp;
          }
        }
      })
      .catch(() => {});
  }, [apiBaseUrl]);

  const fetchIdCardsList = async (currentSearch = searchQuery) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      const activeBranch = (userRole !== 'superadmin' && userRole !== 'developer')
        ? (userBranch || selectedBranch)
        : selectedBranch;

      if (activeBranch && activeBranch !== 'All') params.append('branch', activeBranch);
      if (selectedBatch && selectedBatch !== 'All') params.append('batch', selectedBatch);
      if (selectedStatus && selectedStatus !== 'All') params.append('status', selectedStatus);
      if (currentSearch && currentSearch.trim()) params.append('search', currentSearch.trim());

      const res = await fetch(`${apiBaseUrl}/admin/id-cards/list?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${sessionToken}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load student ID cards');
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIdCardsList();
  }, [selectedBranch, selectedBatch, selectedStatus]);

  // Debounced search on typing
  const searchTimeoutRef = useRef(null);
  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      fetchIdCardsList(val);
    }, 250);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    fetchIdCardsList(searchQuery);
  };

  // Quick Action: Regenerate QR Code
  const handleRegenerateQR = async (student) => {
    if (!window.confirm(`Are you sure you want to regenerate QR code for ${student.name} (${student.uniqueStudentId})? Any old printed cards will become inactive.`)) {
      return;
    }
    const studentIdentifier = student.id || student.uniqueStudentId;
    setActionInProgress(studentIdentifier);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/students/${studentIdentifier}/regenerate-qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to regenerate QR');
      setSuccessMsg(data.message || 'QR code regenerated successfully!');
      fetchIdCardsList();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionInProgress(null);
    }
  };

  // Quick Action: Revoke QR Code
  const handleRevokeQR = async (student) => {
    if (!window.confirm(`Revoke QR code for ${student.name}? The student won't be able to log in or mark attendance using this card.`)) {
      return;
    }
    const studentIdentifier = student.id || student.uniqueStudentId;
    setActionInProgress(studentIdentifier);
    // Optimistic UI update
    setStudents(prev => prev.map(s => 
      (s.id === student.id || (student.uniqueStudentId && s.uniqueStudentId === student.uniqueStudentId))
        ? { ...s, qrStatus: 'Revoked' } 
        : s
    ));
    try {
      const res = await fetch(`${apiBaseUrl}/admin/students/${studentIdentifier}/revoke-qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke QR');
      setSuccessMsg(data.message || 'QR code revoked!');
      fetchIdCardsList();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(err.message);
      fetchIdCardsList();
    } finally {
      setActionInProgress(null);
    }
  };

  // Quick Action: Unrevoke / Restore QR Code
  const handleUnrevokeQR = async (student) => {
    if (!window.confirm(`Unrevoke and restore ID card / QR code for ${student.name}? The student will be able to log in and mark attendance again.`)) {
      return;
    }
    const studentIdentifier = student.id || student.uniqueStudentId;
    setActionInProgress(studentIdentifier);
    // Optimistic UI update
    setStudents(prev => prev.map(s => 
      (s.id === student.id || (student.uniqueStudentId && s.uniqueStudentId === student.uniqueStudentId))
        ? { ...s, qrStatus: 'Active' } 
        : s
    ));
    try {
      const res = await fetch(`${apiBaseUrl}/admin/students/${studentIdentifier}/unrevoke-qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to restore QR code');
      setSuccessMsg(data.message || `QR code restored for ${student.name}!`);
      fetchIdCardsList();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(err.message);
      fetchIdCardsList();
    } finally {
      setActionInProgress(null);
    }
  };

  // Quick Action: Update ID Card Status
  const handleUpdateStatus = async (studentId, newStatus) => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/students/${studentId}/update-id-card-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        setStudents(prev => prev.map(s => s.id === studentId ? { ...s, idCardStatus: newStatus } : s));
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Selection toggle
  const toggleSelectStudent = (id) => {
    setSelectedStudentIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedStudentIds.length === students.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(students.map(s => s.id));
    }
  };

  // Bulk Print Trigger
  const handleBulkPrint = () => {
    if (selectedStudentIds.length === 0) {
      alert('Please select at least one student ID card to print.');
      return;
    }
    setBulkPrintingMode(true);
  };

  // Metric counts
  const totalCount = students.length;
  const generatedCount = students.filter(s => s.idCardStatus === 'Generated').length;
  const printedCount = students.filter(s => s.idCardStatus === 'Printed').length;
  const pendingCount = students.filter(s => s.idCardStatus === 'Pending' || !s.idCardStatus).length;

  // Check if running on local development network (localhost or LAN IP)
  const isLocalNetwork = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' || 
    window.location.hostname === '127.0.0.1' ||
    /^192\.168\./.test(window.location.hostname) ||
    /^10\./.test(window.location.hostname) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(window.location.hostname) ||
    window.location.hostname.endsWith('.local')
  );

  return (
    <div className="id-cards-admin-container">
      {/* Top Header */}
      <div className="id-cards-admin-header">
        <div>
          <h1 className="id-cards-admin-title">
            <CreditCard size={28} color="#eab308" />
            <span>Student ID Cards</span>
          </h1>
          <p className="id-cards-admin-subtitle">
            Generate, print, preview official MASTERFIT Academy ID cards with unique permanent IDs (MF-XXXX) and instant QR credentials.
          </p>
        </div>

        <div className="id-cards-header-actions">
          {selectedStudentIds.length > 0 && (
            <button 
              className="id-btn print-btn"
              onClick={handleBulkPrint}
            >
              <Printer size={16} />
              <span>Bulk Print ({selectedStudentIds.length})</span>
            </button>
          )}
          <button 
            className="id-btn secondary-btn"
            onClick={fetchIdCardsList}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spinning-icon' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Local Wi-Fi Mobile Testing Banner - Only shown in local development, completely hidden in live production */}
      {!hideWifiBanner && isLocalNetwork && (
        <div className="id-wifi-banner">
          <div className="id-wifi-banner-content">
            <div className="wifi-info-left">
              <Wifi size={18} color="#22c55e" />
              <span className="wifi-title">Mobile Testing (Local Wi-Fi):</span>
              <span className="wifi-desc">Connect phone to same Wi-Fi & open:</span>
              <code className="wifi-link">http://{wifiIp}:5173</code>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button 
                type="button" 
                className="copy-wifi-btn"
                onClick={() => {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(`http://${wifiIp}:5173`);
                    setWifiCopied(true);
                    setTimeout(() => setWifiCopied(false), 2500);
                  }
                }}
              >
                {wifiCopied ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
                <span>{wifiCopied ? 'Copied!' : 'Copy Mobile URL'}</span>
              </button>
              <button
                type="button"
                onClick={() => setHideWifiBanner(true)}
                title="Dismiss Banner"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: '4px'
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="id-metrics-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <div className="id-metric-card">
          <div className="metric-icon total"><CreditCard size={20} /></div>
          <div className="metric-data">
            <span className="metric-val">{totalCount}</span>
            <span className="metric-lbl">Total Students</span>
          </div>
        </div>
        <div className="id-metric-card">
          <div className="metric-icon generated"><CheckCircle size={20} /></div>
          <div className="metric-data">
            <span className="metric-val">{students.filter(s => s.qrStatus === 'Active' || !s.qrStatus).length}</span>
            <span className="metric-lbl">Active ID Cards</span>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="admin-id-alert error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="admin-id-alert success">
          <CheckCircle size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="id-filter-bar">
        <form onSubmit={handleSearchSubmit} className="id-search-form">
          <input 
            type="text" 
            placeholder="Search by student name or ID (e.g. Rahul or MF-0001)..." 
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {searchQuery && (
            <button type="button" onClick={() => { setSearchQuery(''); fetchIdCardsList(''); }} className="clear-search-btn">
              &times;
            </button>
          )}
        </form>

        <div className="id-filters-right">
          {/* Branch filter */}
          {(userRole === 'superadmin' || userRole === 'developer') && (
            <div className="id-select-wrap">
              <label>Branch:</label>
              <select value={selectedBranch} onChange={(e) => setSelectedBranch(e.target.value)}>
                <option value="All">All Branches</option>
                {(branches || []).map((b, idx) => {
                  const bName = typeof b === 'string' ? b : (b?.name || b?.branchName || '');
                  if (!bName) return null;
                  return <option key={idx} value={bName}>{bName}</option>;
                })}
              </select>
            </div>
          )}

          {/* Batch filter */}
          <div className="id-select-wrap">
            <label>Batch:</label>
            <select value={selectedBatch} onChange={(e) => setSelectedBatch(e.target.value)}>
              <option value="All">All Batches</option>
              {(batches || []).map((b, idx) => {
                const bName = typeof b === 'string' ? b : (b?.name || b?.batchName || b?.code || b?.id || '');
                if (!bName) return null;
                const bVal = typeof b === 'string' ? b : (b?.id || b?.code || b?.name || '');
                return <option key={idx} value={bVal}>{bName}</option>;
              })}
            </select>
          </div>


        </div>
      </div>

      {/* Main Student ID Table */}
      <div className="id-table-wrapper">
        <table className="id-cards-table responsive-table-cards">
          <thead>
            <tr>
              <th style={{ width: '40px', textAlign: 'center' }}>
                <button type="button" onClick={toggleSelectAll} className="checkbox-toggle-btn">
                  {selectedStudentIds.length === students.length && students.length > 0 ? (
                    <CheckSquare size={18} color="#eab308" />
                  ) : (
                    <Square size={18} color="#64748b" />
                  )}
                </button>
              </th>
              <th>Student Details</th>
              <th>Student ID</th>
              <th>Branch & Batch</th>
              <th>Belt Rank</th>
              <th>QR Status</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '40px' }}>
                  <RefreshCw size={24} className="spinning-icon" color="#eab308" style={{ margin: '0 auto 10px auto' }} />
                  <p style={{ color: '#94a3b8', margin: 0 }}>Loading student ID records...</p>
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '40px' }}>
                  <AlertCircle size={28} color="#64748b" style={{ margin: '0 auto 8px auto' }} />
                  <p style={{ color: '#cbd5e1', fontWeight: 600, margin: '0 0 4px 0' }}>No student ID cards found</p>
                  <span style={{ color: '#64748b', fontSize: '0.8rem' }}>Try clearing filters or search query</span>
                </td>
              </tr>
            ) : (
              students.map(student => {
                const studentKey = student.id || student._id || student.uniqueStudentId;
                const isSelected = selectedStudentIds.includes(studentKey);
                const initials = String(student.name || 'S')
                  .trim()
                  .split(/\s+/)
                  .map(n => n[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'S';

                return (
                  <tr key={studentKey} className={isSelected ? 'selected-row' : ''}>
                    <td data-label="Select" className="id-td-select" style={{ textAlign: 'center' }}>
                      <button 
                        type="button" 
                        onClick={() => toggleSelectStudent(studentKey)} 
                        className="checkbox-toggle-btn"
                        title="Select for bulk actions"
                      >
                        {isSelected ? (
                          <CheckSquare size={18} color="#eab308" />
                        ) : (
                          <Square size={18} color="#64748b" />
                        )}
                      </button>
                    </td>

                    <td data-label="Student" className="id-td-student">
                      <div className="id-student-cell">
                        {student.photo ? (
                          <img src={student.photo} alt="" className="id-table-avatar" />
                        ) : (
                          <div className="id-table-avatar-placeholder">{initials}</div>
                        )}
                        <div>
                          <div className="student-table-name">{student.name}</div>
                          <span className="student-table-sub">Enrolled: {student.joinDate || 'Active'}</span>
                        </div>
                      </div>
                    </td>

                    <td data-label="Student ID" className="id-td-id">
                      <span className="uid-table-badge">
                        {student.uniqueStudentId || `MF-${String(student.id).padStart(4, '0')}`}
                      </span>
                    </td>

                    <td data-label="Branch & Batch" className="id-td-batch">
                      <div className="id-batch-box">
                        <span className="id-batch-branch">{student.branch}</span>
                        <span className="id-batch-sub">{student.batch}</span>
                      </div>
                    </td>

                    <td data-label="Belt Rank" className="id-td-belt">
                      <span className="belt-rank-tag">{student.belt || 'White'}</span>
                    </td>

                    <td data-label="QR Status" className="id-td-qr">
                      {String(student.qrStatus || '').toLowerCase() === 'revoked' ? (
                        <div className="revoked-status-wrap">
                          <span className="qr-status-pill revoked">Revoked</span>
                          <button
                            type="button"
                            className="unrevoke-inline-btn"
                            onClick={() => handleUnrevokeQR(student)}
                            disabled={actionInProgress === (student.id || student.uniqueStudentId)}
                            title="Click to Unrevoke and activate ID Card QR code"
                          >
                            <RotateCcw size={12} />
                            <span>Unrevoke</span>
                          </button>
                        </div>
                      ) : (
                        <span className="qr-status-pill active">Active</span>
                      )}
                    </td>

                    <td data-label="Actions" className="id-td-actions" style={{ textAlign: 'center' }}>
                      <div className="id-action-buttons">
                        <button 
                          className="action-icon-btn preview"
                          onClick={() => setPreviewingStudent(student)}
                          title="Preview ID Card"
                        >
                          <Eye size={16} />
                          <span className="mobile-action-label">Preview</span>
                        </button>
                        <button 
                          className="action-icon-btn print"
                          onClick={() => setPreviewingStudent(student)}
                          title="Print / Download PDF"
                        >
                          <Printer size={16} />
                          <span className="mobile-action-label">Print Card</span>
                        </button>

                        {String(student.qrStatus || '').toLowerCase() === 'revoked' ? (
                          <button 
                            className="action-icon-btn unrevoke"
                            onClick={() => handleUnrevokeQR(student)}
                            disabled={actionInProgress === (student.id || student.uniqueStudentId)}
                            title="Unrevoke / Restore Card & QR Code"
                          >
                            <ShieldCheck size={16} />
                            <span className="mobile-action-label">Unrevoke</span>
                          </button>
                        ) : (
                          <button 
                            className="action-icon-btn revoke"
                            onClick={() => handleRevokeQR(student)}
                            disabled={actionInProgress === (student.id || student.uniqueStudentId)}
                            title="Revoke QR Code"
                          >
                            <ShieldAlert size={15} />
                            <span className="mobile-action-label">Revoke</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Single ID Card Preview Modal */}
      {previewingStudent && (
        <StudentIDCard 
          student={previewingStudent}
          onClose={() => setPreviewingStudent(null)}
          isModal={true}
        />
      )}

      {/* Bulk Print Modal Sheet */}
      {bulkPrintingMode && (
        <div className="id-card-modal-backdrop">
          <div className="id-card-modal-wrapper" style={{ maxWidth: '960px' }}>
            <div className="id-card-toolbar no-print">
              <div className="toolbar-title">
                <Printer size={20} color="#eab308" />
                <span>Bulk Print {selectedStudentIds.length} Student ID Cards</span>
              </div>
              <div className="toolbar-actions">
                <button className="id-btn print-btn" onClick={() => window.print()}>
                  <Printer size={16} />
                  <span>Print All {selectedStudentIds.length} Cards</span>
                </button>
                <button className="id-close-btn" onClick={() => setBulkPrintingMode(false)}>
                  &times;
                </button>
              </div>
            </div>

            <div id="printable-id-card" className="bulk-print-sheet">
              {students.filter(s => selectedStudentIds.includes(s.id)).map(student => (
                <div key={student.id} className="bulk-card-wrapper" style={{ margin: '14px' }}>
                  <StudentIDCard student={student} isModal={false} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scoped CSS */}
      <style>{`
        .id-cards-admin-container {
          padding: 24px;
          color: #f8fafc;
        }
        .id-cards-admin-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
        }
        .id-cards-admin-title {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 1.65rem;
          font-weight: 800;
          color: #f8fafc;
          margin: 0 0 6px 0;
        }
        .id-cards-admin-subtitle {
          color: #94a3b8;
          font-size: 0.85rem;
          margin: 0;
          max-width: 650px;
        }
        .id-cards-header-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .id-metrics-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 16px;
          margin-bottom: 24px;
        }
        .id-metric-card {
          background: #11141d;
          border: 1px solid #1f2738;
          border-radius: 14px;
          padding: 16px;
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .metric-icon {
          width: 44px;
          height: 44px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .metric-icon.total { background: rgba(59, 130, 246, 0.15); color: #3b82f6; }
        .metric-icon.generated { background: rgba(234, 179, 8, 0.15); color: #eab308; }
        .metric-icon.printed { background: rgba(34, 197, 94, 0.15); color: #22c55e; }
        .metric-icon.pending { background: rgba(249, 115, 22, 0.15); color: #f97316; }
        .metric-data { display: flex; flex-direction: column; }
        .metric-val { font-size: 1.45rem; font-weight: 800; color: #f8fafc; line-height: 1.1; }
        .metric-lbl { font-size: 0.72rem; color: #94a3b8; text-transform: uppercase; font-weight: 700; margin-top: 3px; }

        .id-filter-bar {
          background: #11141d;
          border: 1px solid #1f2738;
          border-radius: 12px;
          padding: 14px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 14px;
          margin-bottom: 20px;
        }
        .id-search-form {
          position: relative;
          display: flex;
          align-items: center;
          flex: 1;
          min-width: 260px;
        }
        .id-search-form input {
          width: 100%;
          background: #090c12;
          border: 1px solid #232b3e;
          border-radius: 8px;
          padding: 9px 36px 9px 14px;
          color: #f8fafc;
          font-size: 0.85rem;
          outline: none;
        }
        .clear-search-btn {
          position: absolute;
          right: 10px;
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 1.2rem;
          cursor: pointer;
        }
        .id-filters-right {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .id-select-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .id-select-wrap label {
          font-size: 0.78rem;
          color: #94a3b8;
          font-weight: 600;
        }
        .id-select-wrap select {
          background: #090c12;
          border: 1px solid #232b3e;
          color: #f8fafc;
          padding: 7px 10px;
          border-radius: 8px;
          font-size: 0.82rem;
          cursor: pointer;
        }

        .id-table-wrapper {
          background: #11141d;
          border: 1px solid #1f2738;
          border-radius: 14px;
          overflow-x: auto;
        }
        .id-cards-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }
        .id-cards-table th {
          background: #090c12;
          padding: 12px 16px;
          font-size: 0.75rem;
          text-transform: uppercase;
          color: #94a3b8;
          font-weight: 700;
          letter-spacing: 0.5px;
          border-bottom: 1px solid #1f2738;
        }
        .id-cards-table td {
          padding: 14px 16px;
          border-bottom: 1px solid #1a202c;
          font-size: 0.85rem;
        }
        .id-cards-table tr:hover {
          background: rgba(255, 255, 255, 0.02);
        }
        .id-cards-table tr.selected-row {
          background: rgba(234, 179, 8, 0.05);
        }
        .checkbox-toggle-btn {
          background: transparent;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }
        .id-student-cell {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .id-table-avatar {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          object-fit: cover;
          border: 1px solid rgba(255, 255, 255, 0.15);
        }
        .id-table-avatar-placeholder {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: #1e2638;
          color: #eab308;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 0.85rem;
        }
        .student-table-name {
          color: #f8fafc;
          font-weight: 700;
          font-size: 0.9rem;
        }
        .student-table-sub {
          color: #64748b;
          font-size: 0.72rem;
        }
        .uid-table-badge {
          background: rgba(234, 179, 8, 0.12);
          border: 1px solid rgba(234, 179, 8, 0.35);
          color: #facc15;
          padding: 3px 8px;
          border-radius: 6px;
          font-weight: 800;
          font-size: 0.78rem;
          letter-spacing: 0.5px;
        }
        .belt-rank-tag {
          background: #1e2638;
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.75rem;
          color: #e2e8f0;
          font-weight: 600;
        }
        .qr-status-pill {
          padding: 2px 7px;
          border-radius: 10px;
          font-size: 0.7rem;
          font-weight: 700;
          text-transform: uppercase;
        }
        .qr-status-pill.active {
          background: rgba(34, 197, 94, 0.15);
          color: #22c55e;
          border: 1px solid rgba(34, 197, 94, 0.3);
        }
        .qr-status-pill.revoked {
          background: rgba(239, 68, 68, 0.15);
          color: #ef4444;
          border: 1px solid rgba(239, 68, 68, 0.3);
        }
        .card-status-select {
          background: #090c12;
          border: 1px solid #232b3e;
          color: #f8fafc;
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 0.75rem;
          font-weight: 600;
        }
        .card-status-select.Printed {
          color: #22c55e;
          border-color: rgba(34, 197, 94, 0.4);
        }
        .card-status-select.Generated {
          color: #eab308;
          border-color: rgba(234, 179, 8, 0.4);
        }
        .card-status-select.Pending {
          color: #94a3b8;
        }
        .id-action-buttons {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }
        .action-icon-btn {
          width: 32px;
          height: 32px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #1e2638;
          border: 1px solid #2a3449;
          color: #cbd5e1;
          cursor: pointer;
          transition: all 0.2s;
        }
        .action-icon-btn.preview:hover { background: #3b82f6; color: #fff; }
        .action-icon-btn.print:hover { background: #eab308; color: #0b0e15; }
        .action-icon-btn.regen:hover { background: #10b981; color: #fff; }
        .action-icon-btn.revoke:hover { background: #ef4444; color: #fff; }
        .action-icon-btn.unrevoke {
          background: rgba(34, 197, 94, 0.15);
          color: #4ade80;
          border-color: rgba(34, 197, 94, 0.35);
        }
        .action-icon-btn.unrevoke:hover {
          background: #22c55e;
          color: #0b0e14;
          border-color: #22c55e;
          box-shadow: 0 0 10px rgba(34, 197, 94, 0.35);
        }

        .revoked-status-wrap {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .unrevoke-inline-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 6px;
          background: rgba(34, 197, 94, 0.15);
          color: #4ade80;
          border: 1px solid rgba(34, 197, 94, 0.4);
          font-size: 0.72rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }
        .unrevoke-inline-btn:hover {
          background: #22c55e;
          color: #0b0e14;
          border-color: #22c55e;
          box-shadow: 0 0 8px rgba(34, 197, 94, 0.3);
        }
        .unrevoke-inline-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .id-wifi-banner {
          background: linear-gradient(90deg, rgba(34, 197, 94, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%);
          border: 1px solid rgba(34, 197, 94, 0.25);
          border-radius: 12px;
          padding: 10px 16px;
          margin-bottom: 20px;
        }
        .id-wifi-banner-content {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
        }
        .wifi-info-left {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.82rem;
        }
        .wifi-title {
          font-weight: 700;
          color: #4ade80;
        }
        .wifi-desc {
          color: #94a3b8;
        }
        .wifi-link {
          background: #090c12;
          color: #facc15;
          padding: 3px 8px;
          border-radius: 6px;
          border: 1px solid rgba(234, 179, 8, 0.3);
          font-family: monospace;
          font-size: 0.82rem;
        }
        .copy-wifi-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 12px;
          border-radius: 6px;
          background: #1e2638;
          border: 1px solid #2a3449;
          color: #f8fafc;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .copy-wifi-btn:hover {
          background: #28334a;
          border-color: #3b82f6;
        }

        .admin-id-alert {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 10px;
          font-size: 0.85rem;
          margin-bottom: 16px;
        }
        .admin-id-alert.error {
          background: rgba(239, 68, 68, 0.12);
          border: 1px solid rgba(239, 68, 68, 0.3);
          color: #fca5a5;
        }
        .admin-id-alert.success {
          background: rgba(34, 197, 94, 0.12);
          border: 1px solid rgba(34, 197, 94, 0.3);
          color: #86efac;
        }
        .secondary-btn {
          background: #1e2638;
          color: #f8fafc;
          border: 1px solid #2a3449;
        }
        .secondary-btn:hover {
          background: #28334a;
        }
        .bulk-print-sheet {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
        }
        .mobile-action-label {
          display: none;
        }
        .id-batch-box {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .id-batch-branch {
          color: #f8fafc;
          font-weight: 600;
          font-size: 0.82rem;
        }
        .id-batch-sub {
          color: #94a3b8;
          font-size: 0.74rem;
        }

        /* -------------------------------------------------------------
           RESPONSIVE MEDIA QUERIES (Mobile, Tablet, Desktop)
        ------------------------------------------------------------- */
        @media (max-width: 900px) {
          .id-cards-admin-container {
            padding: 16px 12px;
          }
          .id-cards-admin-header {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;
            margin-bottom: 16px;
          }
          .id-cards-admin-title {
            font-size: 1.35rem;
          }
          .id-cards-header-actions {
            width: 100%;
            display: flex;
            gap: 8px;
          }
          .id-cards-header-actions .id-btn {
            flex: 1;
            justify-content: center;
          }
        }

        @media (max-width: 768px) {
          .id-filter-bar {
            flex-direction: column;
            align-items: stretch;
            padding: 12px;
            gap: 10px;
          }
          .id-search-form {
            width: 100%;
            min-width: 0;
          }
          .id-search-form input {
            padding: 9px 34px 9px 12px;
            font-size: 0.82rem;
          }
          .id-filters-right {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr;
            gap: 8px;
          }
          .id-select-wrap {
            width: 100%;
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 4px;
          }
          .id-select-wrap select {
            width: 100%;
            padding: 8px 10px;
            font-size: 0.82rem;
          }

          /* Mobile Cards Transformation for Table */
          .id-table-wrapper {
            background: transparent;
            border: none;
            overflow-x: visible;
          }
          .id-cards-table.responsive-table-cards,
          .id-cards-table.responsive-table-cards tbody {
            display: block;
            width: 100%;
          }
          .id-cards-table.responsive-table-cards thead {
            display: none !important;
          }
          .id-cards-table.responsive-table-cards tr {
            display: flex !important;
            flex-direction: column !important;
            background: #11141d;
            border: 1px solid #1f2738;
            border-radius: 14px;
            padding: 14px 16px;
            margin-bottom: 12px;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
            gap: 8px;
            box-sizing: border-box;
            width: 100%;
          }
          .id-cards-table.responsive-table-cards tr.selected-row {
            border-color: rgba(234, 179, 8, 0.5);
            background: rgba(234, 179, 8, 0.05);
          }
          .id-cards-table.responsive-table-cards td {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            padding: 6px 0 !important;
            border: none !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.05) !important;
            font-size: 0.86rem !important;
            width: 100% !important;
            box-sizing: border-box !important;
            text-align: right;
          }
          .id-cards-table.responsive-table-cards td:before {
            content: attr(data-label);
            font-size: 0.72rem;
            font-weight: 700;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            text-align: left;
            flex-shrink: 0;
          }
          .id-cards-table.responsive-table-cards td[data-label="Select"] {
            border-bottom: none !important;
            padding: 0 0 4px 0 !important;
            justify-content: flex-start !important;
            align-self: flex-start;
          }
          .id-cards-table.responsive-table-cards td[data-label="Select"]:before {
            display: none !important;
          }
          .id-cards-table.responsive-table-cards td[data-label="Student"] {
            padding-top: 0 !important;
            padding-bottom: 10px !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important;
            justify-content: flex-start !important;
          }
          .id-cards-table.responsive-table-cards td[data-label="Student"]:before {
            display: none !important;
          }
          .id-cards-table.responsive-table-cards td[data-label="Actions"] {
            border-bottom: none !important;
            padding-top: 10px !important;
            margin-top: 4px !important;
            justify-content: center !important;
          }
          .id-cards-table.responsive-table-cards td[data-label="Actions"]:before {
            display: none !important;
          }
          .id-cards-table.responsive-table-cards .id-action-buttons {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
          }
          .id-cards-table.responsive-table-cards .action-icon-btn {
            width: 100%;
            height: 38px;
            border-radius: 8px;
            font-size: 0.8rem;
            gap: 6px;
            padding: 0 10px;
          }
          .mobile-action-label {
            display: inline !important;
            font-weight: 600;
          }
          .id-batch-box {
            align-items: flex-end;
          }
          .id-card-print-modal {
            width: 96% !important;
            padding: 12px !important;
            max-height: 94vh !important;
          }
          .bulk-card-wrapper {
            margin: 8px 0 !important;
          }
        }

        @media (max-width: 500px) {
          .id-metrics-grid {
            grid-template-columns: 1fr 1fr !important;
            gap: 10px;
            margin-bottom: 16px;
          }
          .id-metric-card {
            padding: 10px 12px;
            gap: 10px;
          }
          .metric-icon {
            width: 36px;
            height: 36px;
          }
          .metric-val {
            font-size: 1.25rem;
          }
          .metric-lbl {
            font-size: 0.65rem;
          }
          .id-cards-admin-title {
            font-size: 1.15rem;
          }
        }
      `}</style>
    </div>
  );
}

