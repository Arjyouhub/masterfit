import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, CreditCard, CalendarCheck, History, Bell, User, LogOut,
  CheckCircle2, Clock, AlertTriangle, XCircle, ChevronRight, UploadCloud,
  FileText, ArrowRight, Shield, Award, MapPin, Calendar, Smartphone, RefreshCw,
  ExternalLink, Eye, ChevronLeft, AlertCircle, Sparkles, Check, Copy, Users, ShieldCheck, Share2, Printer
} from 'lucide-react';
import StudentIDCard from './StudentIDCard.jsx';

export default function StudentPortal({ apiBaseUrl, initialStudent, token, sessionToken, onLogout }) {
  const authToken = token || sessionToken || (typeof localStorage !== 'undefined' ? localStorage.getItem('umai_student_token') : '');
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [student, setStudent] = useState(initialStudent || {});
  const [showIdCardModal, setShowIdCardModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const beltData = getBeltData(student.belt);

  // Portal Data States
  const [profileData, setProfileData] = useState(null);
  const [feeData, setFeeData] = useState({ feeRecords: [], summary: {} });
  const [paymentHistory, setPaymentHistory] = useState({ submissions: [], officialPayments: [] });
  const [attendanceData, setAttendanceData] = useState({ month: '', days: [], presentCount: 0, absentCount: 0, percentage: 100 });
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);

  // Modals
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [selectedMonthsForPay, setSelectedMonthsForPay] = useState([]);
  const [payFormData, setPayFormData] = useState({
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI',
    transactionId: '',
    proofImage: ''
  });
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [paySuccessMsg, setPaySuccessMsg] = useState('');
  const [payErrorMsg, setPayErrorMsg] = useState('');

  // Proof Viewer Modal
  const [viewProofModal, setViewProofModal] = useState(null);

  // Month selector for attendance
  const [selectedAttMonth, setSelectedAttMonth] = useState(new Date().toISOString().slice(0, 7));

  // Copy feedback state
  const [copiedField, setCopiedField] = useState(null);

  const handleCopy = (text, fieldName) => {
    if (!text || text === 'N/A') return;
    try {
      navigator.clipboard.writeText(String(text).trim());
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 1800);
    } catch (e) {
      console.error(e);
    }
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr || dateStr === 'N/A') return 'Not Specified';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  const [fetchError, setFetchError] = useState(false);

  // Fetch all initial data
  const loadPortalData = async () => {
    try {
      setRefreshing(true);
      setFetchError(false);
      const headers = { 'Authorization': `Bearer ${authToken}` };

      // 1. Profile / Me
      const meRes = await fetch(`${apiBaseUrl}/student/me`, { headers });
      if (meRes.status === 401 || meRes.status === 403) {
        if (onLogout) {
          onLogout();
          return;
        }
      }
      if (meRes.ok) {
        const meJson = await meRes.json();
        setProfileData(meJson);
        if (meJson.student) {
          setStudent(prev => ({ ...prev, ...meJson.student }));
          try {
            localStorage.setItem('umai_student_data', JSON.stringify(meJson.student));
          } catch (e) {}
        }
        setUnreadNotifsCount(meJson.unreadNotifications || 0);
      } else {
        setFetchError(true);
      }

      // 2. Fees
      const feeRes = await fetch(`${apiBaseUrl}/student/fees`, { headers });
      if (feeRes.ok) {
        const feeJson = await feeRes.json();
        setFeeData(feeJson);
      }

      // 3. Payment History
      const payRes = await fetch(`${apiBaseUrl}/student/payments/history`, { headers });
      if (payRes.ok) {
        const payJson = await payRes.json();
        setPaymentHistory(payJson);
      }

      // 4. Attendance
      const attRes = await fetch(`${apiBaseUrl}/student/attendance?month=${selectedAttMonth}`, { headers });
      if (attRes.ok) {
        const attJson = await attRes.json();
        setAttendanceData(attJson);
      }

      // 5. Notifications
      const notifRes = await fetch(`${apiBaseUrl}/student/notifications`, { headers });
      if (notifRes.ok) {
        const notifJson = await notifRes.json();
        setNotifications(notifJson.notifications || []);
        setUnreadNotifsCount(notifJson.unreadCount || 0);
      }
    } catch (err) {
      console.error('Error loading student portal data:', err);
      setFetchError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPortalData();
  }, [selectedAttMonth]);

  // Handle Pay Modal Opening
  const handleOpenPayModal = (preselectedMonth = null) => {
    setPayErrorMsg('');
    setPaySuccessMsg('');
    const pendingMonths = feeData.feeRecords.filter(r => r.status === 'PENDING' || r.status === 'REJECTED');

    if (preselectedMonth) {
      setSelectedMonthsForPay([preselectedMonth]);
    } else {
      setSelectedMonthsForPay(pendingMonths.map(p => p.feeMonth));
    }
    setPayFormData({
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      transactionId: '',
      proofImage: ''
    });
    setIsPayModalOpen(true);
  };

  const toggleSelectMonth = (ym) => {
    setSelectedMonthsForPay(prev => {
      if (prev.includes(ym)) {
        return prev.filter(m => m !== ym);
      } else {
        return [...prev, ym];
      }
    });
  };

  const handleProofImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setPayErrorMsg('File size must be under 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPayFormData(prev => ({ ...prev, proofImage: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    setPayErrorMsg('');
    setPaySuccessMsg('');

    if (selectedMonthsForPay.length === 0) {
      setPayErrorMsg('Please select at least one fee month to pay');
      return;
    }
    if (!payFormData.proofImage) {
      setPayErrorMsg('Please upload a screenshot or receipt of your payment');
      return;
    }

    const monthlyRate = student.monthlyRate || profileData?.student?.monthlyRate || 1000;
    const totalAmount = selectedMonthsForPay.length * monthlyRate;

    const feeAllocations = selectedMonthsForPay.map(ym => ({
      feeMonth: ym,
      feeType: 'monthly',
      amount: monthlyRate,
      description: `${ym} Fee`
    }));

    setPaySubmitting(true);
    try {
      const res = await fetch(`${apiBaseUrl}/student/payments/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          paymentDate: payFormData.paymentDate,
          totalAmount,
          paymentMethod: payFormData.paymentMethod,
          transactionId: payFormData.transactionId,
          feeAllocations,
          proofImage: payFormData.proofImage
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit payment proof');
      }

      setPaySuccessMsg('Payment submitted successfully! It is now under admin verification.');
      await loadPortalData();
      setTimeout(() => {
        setIsPayModalOpen(false);
        setPaySuccessMsg('');
      }, 2000);
    } catch (err) {
      setPayErrorMsg(err.message);
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleShareSubmissionSlip = (sub) => {
    if (!sub) return;
    const text = `🥋 *MASTERFIT ACADEMY - PAYMENT SUBMISSION SLIP*
━━━━━━━━━━━━━━━━━━━━━━━━━━
🔖 *Submission ID:* ${sub.submissionId}
👤 *Student:* ${student.name || profileData?.student?.name || sub.studentName || 'Student'}
🏢 *Branch:* ${student.branch || sub.branch || ''}
📅 *Date:* ${sub.paymentDate}
💰 *Amount:* ₹${Number(sub.totalAmount || 0).toLocaleString('en-IN')}
💳 *Method:* ${sub.paymentMethod}
🏷️ *Txn Ref / UTR:* ${sub.transactionId || 'N/A'}
📋 *Months:* ${sub.feeAllocations?.map(a => a.feeMonth).join(', ')}
⏳ *Status:* ${sub.status}
━━━━━━━━━━━━━━━━━━━━━━━━━━
_Submitted via Masterfit Student Portal_ 🙏`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: `Payment Submission Slip - ${sub.submissionId}`,
        text
      }).catch(err => {
        if (err.name !== 'AbortError') {
          window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
        }
      });
      return;
    }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleShareOfficialPayment = (payment) => {
    if (!payment) return;
    const portalBatch = payment.batchName || (student.batch && !/^batch[_\d]/i.test(student.batch) ? student.batch : '');
    const text = `🥋 *MASTERFIT ACADEMY - OFFICIAL RECEIPT*
━━━━━━━━━━━━━━━━━━━━━━━━━━
🧾 *Receipt No:* ${payment.receiptNumber || 'N/A'}
👤 *Student:* ${student.name || profileData?.student?.name || payment.studentName || 'Student'}
🏢 *Branch:* ${student.branch || payment.branch || ''}
${portalBatch ? `🥋 *Batch:* ${portalBatch}\n` : ''}📅 *Payment Date:* ${payment.paymentDate}
💳 *Method:* ${payment.paymentMethod || 'Cash'}
💰 *Amount Paid:* ₹${Number(payment.amountPaid || 0).toLocaleString('en-IN')}
📋 *Fee Month:* ${payment.feeMonth || 'N/A'}
✅ *Status:* Approved & Recorded
━━━━━━━━━━━━━━━━━━━━━━━━━━
_Masterfit Academy Student Portal Verification_ 🙏`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: `Fee Receipt #${payment.receiptNumber}`,
        text
      }).catch(err => {
        if (err.name !== 'AbortError') {
          window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
        }
      });
      return;
    }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleMarkNotifRead = async (id) => {
    try {
      await fetch(`${apiBaseUrl}/student/notifications/${id}/read`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
      setUnreadNotifsCount(prev => Math.max(0, prev - 1));
    } catch (e) {
      console.error('Error marking notification as read:', e);
    }
  };

  return (
    <div className="student-portal-wrapper">
      {/* Desktop Sidebar */}
      <aside className="student-sidebar">
        <div className="student-sidebar-brand">
          <div className="student-brand-icon-sm">
            <Shield size={22} />
          </div>
          <div className="student-brand-text">
            <span className="brand-title">MASTER FIT</span>
            <span className="brand-badge">STUDENT PORTAL</span>
          </div>
        </div>

        <nav className="student-sidebar-nav">
          <button
            className={`nav-item ${currentTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setCurrentTab('dashboard')}
          >
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </button>
          <button
            className={`nav-item ${currentTab === 'fees' ? 'active' : ''}`}
            onClick={() => setCurrentTab('fees')}
          >
            <CreditCard size={20} />
            <span>My Fees</span>
            {feeData.summary?.pendingMonthsCount > 0 && (
              <span className="nav-badge pending">{feeData.summary.pendingMonthsCount}</span>
            )}
          </button>
          <button
            className={`nav-item ${currentTab === 'payments' ? 'active' : ''}`}
            onClick={() => setCurrentTab('payments')}
          >
            <History size={20} />
            <span>Payment History</span>
          </button>
          <button
            className={`nav-item ${currentTab === 'attendance' ? 'active' : ''}`}
            onClick={() => setCurrentTab('attendance')}
          >
            <CalendarCheck size={20} />
            <span>Attendance</span>
          </button>
          <button
            className={`nav-item ${currentTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setCurrentTab('notifications')}
          >
            <Bell size={20} />
            <span>Notifications</span>
            {unreadNotifsCount > 0 && (
              <span className="nav-badge notif">{unreadNotifsCount}</span>
            )}
          </button>
          <button
            className={`nav-item ${currentTab === 'profile' ? 'active' : ''}`}
            onClick={() => setCurrentTab('profile')}
          >
            <User size={20} />
            <span>Profile</span>
          </button>
          <button
            className={`nav-item ${currentTab === 'id-card' ? 'active' : ''}`}
            onClick={() => setCurrentTab('id-card')}
          >
            <ShieldCheck size={20} />
            <span>Digital ID Card</span>
          </button>
        </nav>

        <div className="student-sidebar-footer">
          <div className="student-user-card">
            <div className="user-avatar">
              {student.name ? student.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <div className="user-info">
              <span className="user-name">{student.name || 'Student'}</span>
              <span className="user-id">ID: {student.uniqueStudentId || `#${student.id}`}</span>
            </div>
          </div>
          <button onClick={onLogout} className="logout-btn" title="Sign Out">
            <LogOut size={18} />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Portal View */}
      <main className="student-main-content">
        {/* Top Header */}
        <header className="student-header">
          <div className="student-header-title">
            <h1>{currentTab === 'dashboard' ? (student.name ? `Hi, ${student.name.split(' ')[0]}` : 'Dashboard') : currentTab.charAt(0).toUpperCase() + currentTab.slice(1).replace('-', ' ')}</h1>
          </div>

          <div className="student-header-actions">
            <button
              onClick={loadPortalData}
              className={`refresh-btn ${refreshing ? 'spinning' : ''}`}
              title="Refresh Data"
            >
              <RefreshCw size={17} />
            </button>
            <button
              onClick={() => setCurrentTab('notifications')}
              className="notif-header-btn"
              title="Notifications"
            >
              <Bell size={18} />
              {unreadNotifsCount > 0 && <span className="notif-dot"></span>}
            </button>
            <button onClick={onLogout} className="mobile-logout-btn" title="Sign Out">
              <LogOut size={17} />
            </button>
          </div>
        </header>

        {/* Dynamic Tab Body */}
        <div className="student-tab-viewport">
          {fetchError && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fca5a5', fontSize: '0.85rem' }}>
                <AlertCircle size={18} />
                <span>Connecting to academy server. Tap retry to sync your records.</span>
              </div>
              <button 
                type="button" 
                onClick={loadPortalData}
                style={{
                  background: '#1e2638',
                  border: '1px solid #3b82f6',
                  color: '#60a5fa',
                  padding: '5px 12px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                ↻ Retry
              </button>
            </div>
          )}
          {/* TAB: DASHBOARD */}
          {currentTab === 'dashboard' && (
            <div className="student-dashboard-view">
              {/* Profile Card Banner with Belt Highlight */}
              <div className="student-hero-card" style={{ '--belt-glow': beltData.glowColor, '--belt-border': beltData.accentBorder }}>
                <div className="hero-profile-row">
                  <div 
                    className="hero-avatar-wrap" 
                    style={{
                      borderColor: beltData.primaryColor,
                      boxShadow: `0 0 20px ${beltData.glowColor}`
                    }}
                  >
                    {student.photo ? (
                      <img src={student.photo} alt={student.name} className="hero-avatar" />
                    ) : (
                      <div 
                        className="hero-avatar-fallback"
                        style={{ background: `linear-gradient(135deg, ${beltData.primaryColor}, #0f172a)` }}
                      >
                        {student.name ? student.name.charAt(0).toUpperCase() : 'S'}
                      </div>
                    )}
                    <span className="hero-avatar-belt-tag" style={{ background: beltData.primaryColor }}></span>
                  </div>

                  <div className="hero-info-col">
                    <div className="hero-name-row">
                      <h2>{student.name}</h2>
                      <span className="student-status-badge active">
                        <CheckCircle2 size={12} /> Active Student
                      </span>
                    </div>

                    <div className="hero-meta-chips">
                      <button 
                        type="button" 
                        className="hero-chip copyable"
                        onClick={() => handleCopy(student.uniqueStudentId || `#${student.id}`, 'studentId')}
                        title="Click to copy Student ID"
                      >
                        <strong>ID:</strong> {student.uniqueStudentId || `#${student.id}`}
                        {copiedField === 'studentId' ? (
                          <Check size={12} color="#4ade80" />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                      <span className="hero-chip join-chip">
                        <Calendar size={12} color="#ef4444" />
                        <strong>Joined:</strong> {formatDisplayDate(student.joinDate || profileData?.student?.joinDate)}
                      </span>
                      <span className="hero-chip"><MapPin size={12} /> {student.branch || 'Main Dojo'}</span>
                      <span className="hero-chip">🥋 {student.batchName || student.batch || 'Regular'}</span>
                      <span 
                        className="hero-chip belt-chip" 
                        style={{ 
                          borderColor: beltData.accentBorder, 
                          color: beltData.isLightBelt && beltData.baseColor === 'yellow' ? '#fde047' : (beltData.isLightBelt ? '#f8fafc' : beltData.primaryColor) 
                        }}
                      >
                        <Award size={12} color={beltData.primaryColor} /> {student.belt || beltData.name}
                      </span>
                    </div>
                  </div>

                  <div className="hero-action-col">
                    <button 
                      type="button"
                      onClick={() => setShowIdCardModal(true)}
                      className="hero-idcard-btn"
                      title="View, Print & Download your ID Card"
                    >
                      <ShieldCheck size={16} />
                      <span>My ID Card</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>

                {/* Embedded Highlighted Belt Showcase */}
                <MartialBeltShowcase 
                  student={student} 
                  beltData={beltData} 
                  onOpenIdCard={() => setShowIdCardModal(true)} 
                  formatDisplayDate={formatDisplayDate}
                />
              </div>

              {/* Stat Cards Grid */}
              <div className="student-stats-row">
                {/* Attendance Stat */}
                <div className="student-stat-card att-card" onClick={() => setCurrentTab('attendance')}>
                  <div className="stat-card-header">
                    <span className="stat-label">This Month Attendance</span>
                    <div className="stat-icon-wrap att">
                      <CalendarCheck size={18} />
                    </div>
                  </div>
                  <div className="stat-main-number">
                    {profileData?.attendance?.attendancePercentage ?? 100}%
                  </div>
                  
                  {/* Attendance Progress Track */}
                  <div className="stat-progress-track">
                    <div 
                      className="stat-progress-fill" 
                      style={{ 
                        width: `${Math.min(100, Math.max(0, profileData?.attendance?.attendancePercentage ?? 100))}%`,
                        background: (profileData?.attendance?.attendancePercentage ?? 100) >= 80 ? '#22c55e' : (profileData?.attendance?.attendancePercentage ?? 100) >= 60 ? '#38bdf8' : '#ef4444'
                      }}
                    ></div>
                  </div>

                  <div className="stat-sub-info">
                    <span className="green-pill">{profileData?.attendance?.presentCount || 0} Present</span>
                    <span className="red-pill">{profileData?.attendance?.absentCount || 0} Absent</span>
                    <span className="stat-click-hint">Calendar →</span>
                  </div>
                </div>

                {/* Fees Stat */}
                <div className="student-stat-card fee-card" onClick={() => setCurrentTab('fees')}>
                  <div className="stat-card-header">
                    <span className="stat-label">Tuition / Pending Dues</span>
                    <div className="stat-icon-wrap fee">
                      <CreditCard size={18} />
                    </div>
                  </div>
                  <div className={`stat-main-number ${feeData.summary?.totalPendingAmount > 0 ? 'red' : 'green'}`}>
                    ₹{(feeData.summary?.totalPendingAmount || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="stat-sub-info">
                    {feeData.summary?.totalPendingAmount > 0 ? (
                      <span className="dues-badge pending">
                        <AlertCircle size={13} /> {feeData.summary.pendingMonthsCount} month(s) pending
                      </span>
                    ) : (
                      <span className="dues-badge cleared">
                        <CheckCircle2 size={13} /> All dues cleared
                      </span>
                    )}
                    <span className="stat-click-hint">Fees →</span>
                  </div>
                </div>

                {/* Quick Pay Action */}
                <div className="student-stat-card action-card" onClick={() => handleOpenPayModal()}>
                  <div className="stat-card-header">
                    <span className="stat-label">Quick Settlement</span>
                    <div className="stat-icon-wrap action">
                      <Sparkles size={18} />
                    </div>
                  </div>
                  <div className="stat-action-body">
                    <span className="pay-prompt">Pay Online & Instant Receipt</span>
                    <button className="mini-pay-btn" type="button">
                      <span>Pay Fees Now</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Lower Section: Recent Submissions + Notifications */}
              <div className="student-dashboard-split">
                {/* Recent Submissions */}
                <div className="student-content-panel">
                  <div className="panel-header">
                    <h3>Recent Payment Activities</h3>
                    <button onClick={() => setCurrentTab('payments')} className="panel-link">
                      View All <ChevronRight size={14} />
                    </button>
                  </div>

                  <div className="panel-body">
                    {paymentHistory.submissions?.length === 0 && paymentHistory.officialPayments?.length === 0 ? (
                      <div className="empty-panel">
                        <FileText size={32} />
                        <p>No recent payment submissions found.</p>
                      </div>
                    ) : (
                      <div className="activity-list">
                        {paymentHistory.submissions?.slice(0, 3).map((sub) => (
                          <div key={sub._id || sub.submissionId} className="activity-item">
                            <div className="activity-icon-wrap">
                              {getStatusIcon(sub.status)}
                            </div>
                            <div className="activity-details">
                              <div className="activity-title">
                                ₹{sub.totalAmount?.toLocaleString('en-IN')} — {sub.paymentMethod}
                              </div>
                              <div className="activity-sub">
                                Covered: {sub.feeAllocations?.map(a => a.feeMonth).join(', ')} • {sub.paymentDate}
                              </div>
                            </div>
                            <span className={`status-badge-mini ${getStatusClass(sub.status)}`}>
                              {sub.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent Notifications */}
                <div className="student-content-panel">
                  <div className="panel-header">
                    <h3>Academy Announcements</h3>
                    <button onClick={() => setCurrentTab('notifications')} className="panel-link">
                      View All <ChevronRight size={14} />
                    </button>
                  </div>

                  <div className="panel-body">
                    {notifications.length === 0 ? (
                      <div className="empty-panel">
                        <Bell size={32} />
                        <p>No new notifications at this time.</p>
                      </div>
                    ) : (
                      <div className="activity-list">
                        {notifications.slice(0, 3).map((n) => (
                          <div
                            key={n._id}
                            className={`notif-item-preview ${n.isRead ? 'read' : 'unread'}`}
                            onClick={() => handleMarkNotifRead(n._id)}
                          >
                            <div className="notif-dot-col">
                              {!n.isRead && <span className="blue-dot"></span>}
                            </div>
                            <div className="notif-content">
                              <div className="notif-title">{n.title}</div>
                              <div className="notif-desc">{n.message}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: MY FEES */}
          {currentTab === 'fees' && (
            <div className="student-fees-view">
              <div className="fees-banner-card">
                <div className="fees-banner-content">
                  <h2>Fee Management</h2>
                  <p>View your monthly fee schedule, pending balances, and submit digital payment receipts.</p>
                  <div className="fee-summary-strip">
                    <div className="strip-item">
                      <span className="strip-label">Monthly Rate</span>
                      <span className="strip-value">₹{(student.monthlyRate || profileData?.student?.monthlyRate || 1000).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="strip-item">
                      <span className="strip-label">Pending Dues</span>
                      <span className="strip-value red">₹{(feeData.summary?.totalPendingAmount || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="strip-item">
                      <span className="strip-label">Total Paid Months</span>
                      <span className="strip-value green">{feeData.summary?.paidMonthsCount || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="fees-banner-cta">
                  <button onClick={() => handleOpenPayModal()} className="student-btn primary">
                    <CreditCard size={15} />
                    <span>Pay Pending Fees</span>
                  </button>
                </div>
              </div>

              {/* Fee Schedule Container: Desktop Table + Mobile App Cards */}
              <div className="student-card table-card fee-schedule-card">
                <div className="card-header-row">
                  <div className="card-title-group">
                    <h3>Fee Schedule</h3>
                    <span className="schedule-hint">Monthly fee records from academy billing registry</span>
                  </div>
                  {feeData.summary?.pendingMonthsCount > 0 && (
                    <span className="pending-counter-badge">
                      {feeData.summary.pendingMonthsCount} Pending
                    </span>
                  )}
                </div>

                {/* Desktop View: Table */}
                <div className="fees-desktop-table-wrap">
                  <table className="student-table">
                    <thead>
                      <tr>
                        <th>Fee Month</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Details</th>
                        <th className="action-col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feeData.feeRecords?.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="empty-table-td">No fee records found.</td>
                        </tr>
                      ) : (
                        feeData.feeRecords.map((item) => (
                          <tr key={item.feeMonth}>
                            <td className="month-td">
                              <span className="month-name">{formatMonthName(item.feeMonth)}</span>
                              <span className="month-raw">({item.feeMonth})</span>
                            </td>
                            <td className="amount-td">₹{item.amount?.toLocaleString('en-IN')}</td>
                            <td>
                              <span className={`status-pill ${getStatusClass(item.status)}`}>
                                {item.status}
                              </span>
                            </td>
                            <td className="details-td">
                              {item.status === 'PAID' && (
                                <span className="green-sub-text">Paid & Verified</span>
                              )}
                              {item.status === 'PAYMENT UNDER REVIEW' && (
                                <span className="amber-sub-text">Awaiting Admin Verification</span>
                              )}
                              {item.status === 'REJECTED' && (
                                <span className="red-sub-text">Reason: {item.rejectionReason || 'Receipt Unverified'}</span>
                              )}
                              {item.status === 'PENDING' && (
                                <span className="gray-sub-text">Due for settlement</span>
                              )}
                            </td>
                            <td className="action-col">
                              {item.status !== 'PAID' && item.status !== 'PAYMENT UNDER REVIEW' ? (
                                <button
                                  onClick={() => handleOpenPayModal(item.feeMonth)}
                                  className="table-pay-btn"
                                >
                                  Pay Now
                                </button>
                              ) : (
                                <span className="completed-check">
                                  <Check size={16} />
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile View: High-End Native App Month Cards */}
                <div className="fees-mobile-cards-list">
                  {feeData.feeRecords?.length === 0 ? (
                    <div className="empty-fee-records">
                      <CreditCard size={32} />
                      <p>No fee records found for this student account.</p>
                    </div>
                  ) : (
                    feeData.feeRecords.map((item) => (
                      <div key={item.feeMonth} className={`fee-mobile-card ${item.status === 'PAID' ? 'is-paid' : item.status === 'PENDING' ? 'is-pending' : ''}`}>
                        <div className="f-mob-header">
                          <div className="f-mob-title">
                            <span className="f-mob-month">{formatMonthName(item.feeMonth)}</span>
                            <span className="f-mob-code">{item.feeMonth}</span>
                          </div>
                          <span className={`status-pill ${getStatusClass(item.status)}`}>
                            {item.status}
                          </span>
                        </div>

                        <div className="f-mob-action-row">
                          <div className="f-mob-amount-block">
                            <span className="f-mob-amount">₹{item.amount?.toLocaleString('en-IN')}</span>
                            <div className="f-mob-status-note">
                              {item.status === 'PAID' && (
                                <span className="green-sub-text">Paid & Verified</span>
                              )}
                              {item.status === 'PAYMENT UNDER REVIEW' && (
                                <span className="amber-sub-text">Under Review</span>
                              )}
                              {item.status === 'REJECTED' && (
                                <span className="red-sub-text">Receipt Rejected</span>
                              )}
                              {item.status === 'PENDING' && (
                                <span className="gray-sub-text">Due for settlement</span>
                              )}
                            </div>
                          </div>

                          <div className="f-mob-btn-wrap">
                            {item.status !== 'PAID' && item.status !== 'PAYMENT UNDER REVIEW' ? (
                              <button
                                onClick={() => handleOpenPayModal(item.feeMonth)}
                                className="f-mob-pay-btn"
                              >
                                <CreditCard size={13} />
                                <span>Pay Now</span>
                                <ChevronRight size={12} style={{ marginLeft: '1px', opacity: 0.85 }} />
                              </button>
                            ) : item.status === 'PAID' ? (
                              <div className="f-mob-cleared-badge">
                                <Check size={14} />
                                <span>Settled</span>
                              </div>
                            ) : (
                              <div className="f-mob-review-badge">
                                <Clock size={14} />
                                <span>In Review</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {item.status === 'REJECTED' && item.rejectionReason && (
                          <div className="f-mob-reject-reason">
                            Reason: {item.rejectionReason}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: PAYMENTS (HISTORY & PROOF) */}
          {currentTab === 'payments' && (
            <div className="student-payments-view">
              <div className="payments-header-row">
                <div>
                  <h2>Payment Submissions & Receipts</h2>
                  <p>Track all digital receipts, approved payments, and submitted proof screenshots</p>
                </div>
                <button onClick={() => handleOpenPayModal()} className="student-btn primary">
                  <UploadCloud size={18} />
                  <span>Submit New Payment Proof</span>
                </button>
              </div>

              {/* Submissions List */}
              <div className="submissions-grid">
                {paymentHistory.submissions?.length === 0 && paymentHistory.officialPayments?.length === 0 ? (
                  <div className="empty-card">
                    <History size={40} />
                    <p>No payment submissions recorded yet.</p>
                  </div>
                ) : (
                  paymentHistory.submissions?.map((sub) => (
                    <div key={sub._id || sub.submissionId} className="payment-record-card">
                      <div className="record-header">
                        <div className="record-title-group">
                          <span className="record-id">{sub.submissionId}</span>
                          <span className="record-date">{sub.paymentDate}</span>
                        </div>
                        <span className={`status-pill ${getStatusClass(sub.status)}`}>
                          {sub.status}
                        </span>
                      </div>

                      <div className="record-body">
                        <div className="record-amount-strip">
                          <span className="amt-label">Amount Paid</span>
                          <span className="amt-val">₹{sub.totalAmount?.toLocaleString('en-IN')}</span>
                        </div>

                        <div className="record-info-grid">
                          <div><strong>Method:</strong> {sub.paymentMethod}</div>
                          <div><strong>UTR / Ref:</strong> {sub.transactionId || 'N/A'}</div>
                          <div><strong>Submitted:</strong> {new Date(sub.submittedAt).toLocaleDateString()}</div>
                          <div>
                            <strong>Covered Months:</strong>{' '}
                            {sub.feeAllocations?.map(a => a.feeMonth).join(', ')}
                          </div>
                        </div>

                        {sub.status === 'REJECTED' && sub.rejectionReason && (
                          <div className="rejection-box">
                            <AlertTriangle size={16} />
                            <span><strong>Rejection Reason:</strong> {sub.rejectionReason}</span>
                          </div>
                        )}
                      </div>

                      <div className="record-footer" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {sub.proofImage ? (
                          <button
                            onClick={() => setViewProofModal(sub)}
                            className="view-proof-btn"
                          >
                            <Eye size={15} />
                            <span>View Submitted Proof</span>
                          </button>
                        ) : (
                          <span className="no-proof-txt">No image attached</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleShareSubmissionSlip(sub)}
                          className="view-proof-btn"
                          style={{ background: 'rgba(37, 211, 102, 0.15)', borderColor: 'rgba(37, 211, 102, 0.3)', color: '#25D366' }}
                        >
                          <Share2 size={15} />
                          <span>Share Details</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {paymentHistory.officialPayments && paymentHistory.officialPayments.length > 0 && (
                <div style={{ marginTop: '2.5rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '1.25rem', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FileText size={20} color="#FFD700" /> Official Fee Receipts
                    </h3>
                    <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', margin: '4px 0 0' }}>
                      Approved and finalized payment receipts issued by the academy
                    </p>
                  </div>

                  <div className="submissions-grid">
                    {paymentHistory.officialPayments.map(p => (
                      <div key={p._id || p.receiptNumber} className="payment-record-card" style={{ borderLeft: '4px solid #51CF66' }}>
                        <div className="record-header">
                          <div className="record-title-group">
                            <span className="record-id" style={{ color: '#FFD700', fontFamily: 'monospace' }}>{p.receiptNumber}</span>
                            <span className="record-date">{p.paymentDate}</span>
                          </div>
                          <span className="status-pill status-approved">
                            PAID ✓
                          </span>
                        </div>

                        <div className="record-body">
                          <div className="record-amount-strip">
                            <span className="amt-label">Total Amount Paid</span>
                            <span className="amt-val" style={{ color: '#51CF66' }}>₹{p.amountPaid?.toLocaleString('en-IN')}</span>
                          </div>

                          <div className="record-info-grid">
                            <div><strong>Fee Month:</strong> {p.feeMonth}</div>
                            <div><strong>Payment Mode:</strong> {p.paymentMethod || 'Cash'}</div>
                            <div><strong>Collected By:</strong> {p.collectedBy || 'Admin'}</div>
                            {p.transactionRef && <div><strong>UTR / Ref:</strong> {p.transactionRef}</div>}
                          </div>
                        </div>

                        <div className="record-footer">
                          <button
                            type="button"
                            onClick={() => handleShareOfficialPayment(p)}
                            className="view-proof-btn"
                            style={{ background: '#25D366', color: '#fff', border: 'none', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <Share2 size={15} />
                            <span>Share Receipt via WhatsApp</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: ATTENDANCE */}
          {currentTab === 'attendance' && (
            <div className="student-attendance-view">
              <div className="attendance-controls-row">
                <div>
                  <h2>Training Attendance</h2>
                  <p>Read-only record of training sessions attended at your registered branch</p>
                </div>

                <div className="month-picker-wrap">
                  <Calendar size={16} />
                  <input
                    type="month"
                    value={selectedAttMonth}
                    onChange={(e) => setSelectedAttMonth(e.target.value)}
                    className="month-input"
                  />
                </div>
              </div>

              {/* Attendance Summary Strip */}
              <div className="attendance-stat-strip">
                <div className="att-box">
                  <span className="att-label">Attendance Rate</span>
                  <span className="att-val green">{attendanceData.percentage || 100}%</span>
                </div>
                <div className="att-box">
                  <span className="att-label">Present Sessions</span>
                  <span className="att-val green">{attendanceData.presentCount || 0}</span>
                </div>
                <div className="att-box">
                  <span className="att-label">Absent Sessions</span>
                  <span className="att-val red">{attendanceData.absentCount || 0}</span>
                </div>
                <div className="att-box">
                  <span className="att-label">Total Scheduled</span>
                  <span className="att-val">{attendanceData.totalClasses || 0}</span>
                </div>
              </div>

              {/* Monthly Calendar Day View */}
              <div className="student-card att-calendar-card">
                <div className="calendar-header-legend">
                  <h3>Training Calendar: {formatMonthName(selectedAttMonth)}</h3>
                  <div className="legend-items">
                    <span className="legend-item"><span className="legend-dot green"></span> Present</span>
                    <span className="legend-item"><span className="legend-dot red"></span> Absent</span>
                    <span className="legend-item"><span className="legend-dot gray"></span> Non-Class Day</span>
                  </div>
                </div>

                <div className="att-days-grid">
                  {attendanceData.days?.length === 0 ? (
                    <div className="empty-calendar-td">No attendance logs found for this calendar month.</div>
                  ) : (
                    attendanceData.days?.map((d) => (
                      <div
                        key={d.date}
                        className={`calendar-day-box ${
                          d.status === 'present' 
                            ? 'day-present' 
                            : d.status === 'absent' 
                            ? 'day-absent' 
                            : d.status === 'non_class' 
                            ? 'day-non-class' 
                            : d.status === 'upcoming' 
                            ? 'day-upcoming' 
                            : 'day-none'
                        }`}
                      >
                        <div className="day-number">{parseInt(d.date.slice(-2), 10)}</div>
                        <div className="day-status-label">
                          {d.status === 'present' ? 'Present' : d.status === 'absent' ? 'Absent' : d.status === 'non_class' ? 'Non-Class' : d.status === 'upcoming' ? 'Upcoming' : '—'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: NOTIFICATIONS */}
          {currentTab === 'notifications' && (
            <div className="student-notifications-view">
              <div className="notifications-header-row">
                <div>
                  <h2>Notifications & Alerts</h2>
                  <p>Official academy announcements, payment approval confirmations, and fee reminders</p>
                </div>
                {unreadNotifsCount > 0 && (
                  <span className="unread-pill">{unreadNotifsCount} Unread</span>
                )}
              </div>

              <div className="notifications-list-container">
                {notifications.length === 0 ? (
                  <div className="empty-card">
                    <Bell size={40} />
                    <p>No notifications available.</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n._id}
                      className={`notif-card ${n.isRead ? 'read' : 'unread'}`}
                      onClick={() => !n.isRead && handleMarkNotifRead(n._id)}
                    >
                      <div className="notif-icon-col">
                        <div className={`notif-type-icon ${n.type || 'general'}`}>
                          <Bell size={18} />
                        </div>
                      </div>
                      <div className="notif-body-col">
                        <div className="notif-card-header">
                          <h4>{n.title}</h4>
                          <span className="notif-time">{new Date(n.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="notif-message-text">{n.message}</p>
                      </div>
                      {!n.isRead && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarkNotifRead(n._id);
                          }}
                          className="mark-read-action"
                          title="Mark as Read"
                        >
                          <Check size={16} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: PROFILE */}
          {currentTab === 'profile' && (
            <div className="student-profile-view">
              <div className="profile-top-card" style={{ '--belt-glow': beltData.glowColor }}>
                <div className="profile-photo-col">
                  {student.photo ? (
                    <img 
                      src={student.photo} 
                      alt={student.name} 
                      className="profile-large-photo" 
                      style={{ borderColor: beltData.primaryColor, boxShadow: `0 0 20px ${beltData.glowColor}` }}
                    />
                  ) : (
                    <div 
                      className="profile-photo-placeholder"
                      style={{ background: `linear-gradient(135deg, ${beltData.primaryColor}, #0f172a)` }}
                    >
                      {student.name ? student.name.charAt(0).toUpperCase() : 'S'}
                    </div>
                  )}
                  <div className="profile-belt-badge" style={{ backgroundColor: beltData.primaryColor, color: beltData.isLightBelt ? '#0f172a' : '#ffffff' }}>
                    {beltData.name}
                  </div>
                </div>

                <div className="profile-header-info">
                  <h2>{student.name}</h2>
                  <p className="student-id-tag">Student ID: {student.uniqueStudentId || `#${student.id}`}</p>
                  <div className="profile-badges-row">
                    <span className="p-pill join-pill">
                      <Calendar size={12} color="#ef4444" /> Joined: {formatDisplayDate(student.joinDate || profileData?.student?.joinDate)}
                    </span>
                    <span className="p-pill">{student.branch || 'Main Dojo'} Branch</span>
                    <span className="p-pill">
                      {String(student.batchName || student.batch || 'General').toLowerCase().includes('batch')
                        ? (student.batchName || student.batch)
                        : `${student.batchName || student.batch || 'General'} Batch`}
                    </span>
                    <span className="p-pill status-active">
                      <CheckCircle2 size={12} /> Active Student
                    </span>
                  </div>
                </div>
              </div>

              {/* Belt Rank Highlight Card in Profile View */}
              <MartialBeltShowcase 
                student={student} 
                beltData={beltData} 
                onOpenIdCard={() => setShowIdCardModal(true)} 
                formatDisplayDate={formatDisplayDate}
              />

              <div className="profile-modern-container">
                {/* Section 1: Martial Arts & Academy Details */}
                <div className="profile-modern-card">
                  <div className="profile-section-header">
                    <div className="section-icon-badge martial">
                      <Award size={20} />
                    </div>
                    <div>
                      <h3>Martial Arts & Training</h3>
                      <p>Academy membership, rank and active batch allocation</p>
                    </div>
                  </div>

                  <div className="details-tiles-list">
                    {/* Belt Rank */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap" style={{ background: `${getBeltColor(student?.belt)}22`, color: getBeltColor(student?.belt), border: `1px solid ${getBeltColor(student?.belt)}44` }}>
                        <Award size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Belt Rank</span>
                        <div className="tile-value-row">
                          <span className="tile-value">{student?.belt || 'White'} Belt</span>
                          <span className="tile-rank-pill" style={{ borderColor: getBeltColor(student?.belt), color: getBeltColor(student?.belt) }}>
                            Verified Rank
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Academy Branch */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap branch">
                        <MapPin size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Branch</span>
                        <span className="tile-value">{student?.branch || 'Main Branch'}</span>
                      </div>
                    </div>

                    {/* Training Batch */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap batch">
                        <Clock size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Batch</span>
                        <span className="tile-value">{student?.batchName || student?.batch || 'General Training'}</span>
                      </div>
                    </div>

                    {/* Join / Admission Date */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap join">
                        <CalendarCheck size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Admission Date</span>
                        <span className="tile-value">{formatDisplayDate(student?.joinDate)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Personal Identification */}
                <div className="profile-modern-card">
                  <div className="profile-section-header">
                    <div className="section-icon-badge personal">
                      <User size={20} />
                    </div>
                    <div>
                      <h3>Personal Identification</h3>
                      <p>Registered identification and verified academy records</p>
                    </div>
                  </div>

                  <div className="details-tiles-list">
                    {/* Full Name */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap user">
                        <User size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Full Name</span>
                        <span className="tile-value">{student?.name || 'Student'}</span>
                      </div>
                    </div>

                    {/* Permanent Student ID Tile */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap user">
                        <CreditCard size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Permanent Student ID</span>
                        <span className="tile-value">{student?.uniqueStudentId || `#${student?.id}`}</span>
                      </div>
                      <button
                        type="button"
                        className="tile-copy-btn"
                        onClick={() => handleCopy(student?.uniqueStudentId || student?.id, 'sid')}
                        title="Copy Student ID"
                      >
                        {copiedField === 'sid' ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
                      </button>
                    </div>

                    {/* Date of Birth */}
                    <div className="modern-detail-tile">
                      <div className="tile-icon-wrap dob">
                        <Calendar size={18} />
                      </div>
                      <div className="tile-info">
                        <span className="tile-label">Date of Birth</span>
                        <span className="tile-value">{formatDisplayDate(student?.dob)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Verified Record Trust Banner */}
                <div className="modern-verified-banner">
                  <div className="verified-shield-glow">
                    <ShieldCheck size={20} />
                  </div>
                  <div className="verified-banner-content">
                    <h4>Verified Academy Record</h4>
                    <p>
                      Critical registration information (Branch, Batch, Belt Rank, and Official Fee Records) is authenticated and protected by Master Fit Academy. For updates or corrections, please contact your branch administrator.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: ID CARD */}
          {currentTab === 'id-card' && (
            <div className="student-id-card-viewport" style={{ padding: '20px 0' }}>
              <StudentIDCard student={student} isModal={false} />
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="student-bottom-nav">
        <button
          className={`b-nav-item ${currentTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setCurrentTab('dashboard')}
        >
          <LayoutDashboard size={20} />
          <span>Home</span>
        </button>
        <button
          className={`b-nav-item ${currentTab === 'fees' ? 'active' : ''}`}
          onClick={() => setCurrentTab('fees')}
        >
          <CreditCard size={20} />
          <span>Fees</span>
          {feeData.summary?.pendingMonthsCount > 0 && <span className="b-dot"></span>}
        </button>
        <button
          className={`b-nav-item ${currentTab === 'payments' ? 'active' : ''}`}
          onClick={() => setCurrentTab('payments')}
        >
          <History size={20} />
          <span>History</span>
        </button>
        <button
          className={`b-nav-item ${currentTab === 'attendance' ? 'active' : ''}`}
          onClick={() => setCurrentTab('attendance')}
        >
          <CalendarCheck size={20} />
          <span>Attend</span>
        </button>
        <button
          className={`b-nav-item ${currentTab === 'profile' ? 'active' : ''}`}
          onClick={() => setCurrentTab('profile')}
        >
          <User size={20} />
          <span>Profile</span>
        </button>
        <button
          className={`b-nav-item ${currentTab === 'id-card' ? 'active' : ''}`}
          onClick={() => setCurrentTab('id-card')}
        >
          <ShieldCheck size={20} />
          <span>ID Card</span>
        </button>
      </nav>

      {/* Multi-Month Fee Pay & Proof Upload Modal */}
      {isPayModalOpen && (
        <div className="student-modal-overlay" onClick={() => setIsPayModalOpen(false)}>
          <div className="student-modal-card pay-modal" onClick={(e) => e.stopPropagation()}>
            <div className="student-modal-header">
              <div className="student-icon-badge primary">
                <CreditCard size={24} />
              </div>
              <h2>Submit Fee Payment</h2>
              <p>Select the pending fee months to cover and upload your payment transaction proof.</p>
            </div>

            {payErrorMsg && (
              <div className="student-alert error">
                <AlertCircle size={18} />
                <span>{payErrorMsg}</span>
              </div>
            )}
            {paySuccessMsg && (
              <div className="student-alert success">
                <CheckCircle2 size={18} />
                <span>{paySuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handlePaymentSubmit} className="student-pay-form">
              {/* Month Selection Checklist */}
              <div className="pay-section">
                <label className="section-heading">1. Select Fee Month(s) to Pay:</label>
                <div className="month-checkbox-grid">
                  {feeData.feeRecords?.filter(r => r.status === 'PENDING' || r.status === 'REJECTED').length === 0 ? (
                    <div className="no-pending-txt">You have no pending monthly dues!</div>
                  ) : (
                    feeData.feeRecords?.filter(r => r.status === 'PENDING' || r.status === 'REJECTED').map(m => (
                      <label
                        key={m.feeMonth}
                        className={`month-check-pill ${selectedMonthsForPay.includes(m.feeMonth) ? 'selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedMonthsForPay.includes(m.feeMonth)}
                          onChange={() => toggleSelectMonth(m.feeMonth)}
                        />
                        <div className="pill-content">
                          <span className="p-month">{formatMonthName(m.feeMonth)}</span>
                          <span className="p-amt">₹{m.amount?.toLocaleString('en-IN')}</span>
                        </div>
                      </label>
                    ))
                  )}
                </div>

                {/* Live Amount Total Banner */}
                <div className="pay-total-banner">
                  <span>Total Payment Amount:</span>
                  <strong className="total-val">
                    ₹{(selectedMonthsForPay.length * (student.monthlyRate || profileData?.student?.monthlyRate || 1000)).toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              {/* Academy Bank / UPI Payment Instructions */}
              <div className="pay-instructions-card">
                <div className="inst-title">Academy Payment Destination:</div>
                <div className="inst-details">
                  <div><strong>Account Name:</strong> Master Fit Academy</div>
                </div>
                <div className="inst-note">
                  Please complete the payment transfer, take a screenshot of the receipt, and fill in the details below.
                </div>
              </div>

              {/* Form Inputs */}
              <div className="pay-fields-grid">
                <div className="student-input-group">
                  <label>Payment Date</label>
                  <input
                    type="date"
                    value={payFormData.paymentDate}
                    onChange={(e) => setPayFormData({ ...payFormData, paymentDate: e.target.value })}
                    required
                  />
                </div>

                <div className="student-input-group">
                  <label>Payment Method</label>
                  <select
                    value={payFormData.paymentMethod}
                    onChange={(e) => setPayFormData({ ...payFormData, paymentMethod: e.target.value })}
                  >
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT / IMPS</option>
                    <option value="Cash">Cash at Academy Office</option>
                    <option value="Card">Debit / Credit Card</option>
                  </select>
                </div>

                <div className="student-input-group full-w">
                  <label>Transaction ID / UTR / Reference Number</label>
                  <input
                    type="text"
                    placeholder="e.g. UTR 481928491823"
                    value={payFormData.transactionId}
                    onChange={(e) => setPayFormData({ ...payFormData, transactionId: e.target.value })}
                  />
                </div>

                <div className="student-input-group full-w">
                  <label>Upload Payment Receipt / Screenshot (JPG / PNG)</label>
                  <div className="file-upload-dropzone">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/jpg"
                      onChange={handleProofImageUpload}
                      required
                      id="proof-upload-input"
                    />
                    <label htmlFor="proof-upload-input" className="dropzone-label">
                      <UploadCloud size={28} />
                      <span>{payFormData.proofImage ? 'Change Receipt Screenshot' : 'Click to Upload Receipt Screenshot'}</span>
                      <small>Max file size 5MB (JPG, PNG)</small>
                    </label>
                  </div>
                  {payFormData.proofImage && (
                    <div className="proof-preview-thumbnail">
                      <img src={payFormData.proofImage} alt="Receipt Preview" />
                      <span className="preview-label">Preview Ready</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="modal-buttons-row">
                <button
                  type="button"
                  className="student-btn secondary"
                  onClick={() => setIsPayModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paySubmitting || selectedMonthsForPay.length === 0 || !payFormData.proofImage}
                  className="student-btn primary"
                >
                  {paySubmitting ? 'Submitting Verification...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Proof Fullsize Modal */}
      {viewProofModal && (
        <div className="student-modal-overlay" onClick={() => setViewProofModal(null)}>
          <div className="student-modal-card proof-modal" onClick={(e) => e.stopPropagation()}>
            <div className="student-modal-header">
              <h2>Payment Proof Details</h2>
              <p>Submission ID: {viewProofModal.submissionId}</p>
            </div>

            <div className="proof-full-preview">
              <img src={viewProofModal.proofImage} alt="Payment Proof" />
            </div>

            <div className="proof-meta-strip">
              <div><strong>Amount:</strong> ₹{viewProofModal.totalAmount}</div>
              <div><strong>Date:</strong> {viewProofModal.paymentDate}</div>
              <div><strong>Status:</strong> {viewProofModal.status}</div>
              <div><strong>UTR:</strong> {viewProofModal.transactionId || 'N/A'}</div>
            </div>

            <button
              onClick={() => setViewProofModal(null)}
              className="student-btn secondary full"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Student ID Card Modal */}
      {showIdCardModal && (
        <StudentIDCard 
          student={student} 
          onClose={() => setShowIdCardModal(false)} 
          isModal={true} 
        />
      )}
    </div>
  );
}

// Martial Arts Belt Showcase Sub-Component
function MartialBeltShowcase({ student, beltData, onOpenIdCard, formatDisplayDate }) {
  if (!beltData) return null;

  return (
    <div 
      className="belt-showcase-panel"
      style={{
        '--belt-glow': beltData.glowColor,
        '--belt-border': beltData.accentBorder,
        '--belt-primary': beltData.primaryColor
      }}
    >
      <div className="belt-showcase-top">
        <div className="belt-title-block">
          <div 
            className="belt-icon-emblem"
            style={{
              background: beltData.badgeBg,
              border: `1px solid ${beltData.accentBorder}`,
              boxShadow: `0 0 16px ${beltData.glowColor}`
            }}
          >
            <Award size={22} style={{ color: beltData.primaryColor }} />
          </div>
          <div className="belt-title-texts">
            <div className="belt-rank-title-row">
              <h3 className="belt-rank-main-name">
                {student?.belt || beltData.name}
              </h3>
              <span 
                className="belt-honor-badge"
                style={{
                  background: beltData.badgeBg,
                  color: beltData.isLightBelt ? (beltData.baseColor === 'yellow' ? '#fde047' : '#f8fafc') : beltData.primaryColor,
                  borderColor: beltData.accentBorder
                }}
              >
                {beltData.honor}
              </span>
            </div>
            <div className="belt-grade-subtext">
              <span>{beltData.levelName}</span>
              <span className="sub-dot">•</span>
              <span className="kanji-text">{beltData.kanji}</span>
            </div>
          </div>
        </div>

        <div className="belt-top-right-badges">
          <div className="belt-milestone-pill" title="Next Belt Promotion Goal">
            <Sparkles size={13} color="#ef4444" />
            <span>Next: <strong style={{ color: '#fca5a5' }}>{beltData.nextMilestone}</strong></span>
          </div>
          <div className="belt-verified-pill">
            <ShieldCheck size={14} color="#4ade80" />
            <span>Verified Belt</span>
          </div>
        </div>
      </div>

      {/* Realistic Stitched Martial Arts Belt Graphic - Dynamic Belt Color */}
      <div className="martial-belt-graphic-container">
        <div 
          className="martial-belt-strap"
          style={{
            background: beltData.strapGradient,
            borderTop: `2px solid ${beltData.strapBorder || 'rgba(255,255,255,0.3)'}`,
            borderBottom: `2px solid ${beltData.strapBorder || 'rgba(0,0,0,0.3)'}`,
            boxShadow: `0 6px 22px rgba(0,0,0,0.55), inset 0 2px 2px rgba(255,255,255,0.3), inset 0 -2px 3px rgba(0,0,0,0.4)`
          }}
        >
          {/* Stitched fabric overlay */}
          <div className="belt-stitch-overlay"></div>

          {/* Clean embroidered academy branding with perfect contrast */}
          <div className="belt-embroidery">
            <span 
              className="embroidery-name"
              style={{
                color: beltData.embroideryColor,
                textShadow: beltData.embroideryShadow
              }}
            >
              MASTERFIT MARTIAL ARTS ACADEMY
            </span>
            <span 
              className="embroidery-kanji"
              style={{
                color: beltData.kanjiColor,
                textShadow: beltData.embroideryShadow
              }}
            >
              空手道 · 武道
            </span>
          </div>

          {/* Martial Arts Belt Rank Sleeve (Rank Bar) */}
          <div 
            className="belt-rank-bar"
            style={{
              background: beltData.barColor,
              borderColor: beltData.barBorder
            }}
          >
            {beltData.stripes > 0 ? (
              <div className="belt-stripes-row">
                {Array.from({ length: Math.min(beltData.stripes, 5) }).map((_, i) => (
                  <span 
                    key={i} 
                    className="belt-stripe-bar" 
                    style={{ background: beltData.stripeColor }}
                    title={`Rank Stripe ${i + 1}`}
                  />
                ))}
              </div>
            ) : (
              <span 
                className="belt-rank-text-badge"
                style={{ color: beltData.barTextColor }}
              >
                {student?.belt ? student.belt.replace(/\s*Belt$/i, '').toUpperCase() : 'BELT'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Belt Details Footer Strip - Includes Date of Join */}
      <div className="belt-showcase-metrics">
        <div className="b-metric">
          <span className="b-metric-label">CURRENT RANK</span>
          <span className="b-metric-val belt-highlight-rank" style={{ color: beltData.primaryColor }}>
            {student?.belt || 'White Belt'}
          </span>
        </div>
        <div className="b-metric-sep"></div>
        <div className="b-metric">
          <span className="b-metric-label">STRIPES / GRADE</span>
          <span className="b-metric-val">
            {beltData.stripes > 0 ? `${beltData.stripes} Stripe(s) Active` : 'Base Grade'}
          </span>
        </div>
        <div className="b-metric-sep"></div>
        <div className="b-metric highlight-join-metric">
          <span className="b-metric-label">DATE OF JOIN</span>
          <span className="b-metric-val join-val">
            {formatDisplayDate ? formatDisplayDate(student?.joinDate) : (student?.joinDate || 'Active')}
          </span>
        </div>
        <div className="b-metric-sep"></div>
        <div className="b-metric">
          <span className="b-metric-label">TRAINING BATCH</span>
          <span className="b-metric-val">{student?.batchName || student?.batch || 'General'}</span>
        </div>
        <div className="b-metric-sep"></div>
        <div className="b-metric">
          <span className="b-metric-label">DOJO BRANCH</span>
          <span className="b-metric-val">{student?.branch || 'Main Dojo'}</span>
        </div>
      </div>
    </div>
  );
}

// Helpers
function formatMonthName(ym) {
  if (!ym) return '';
  const [yr, mo] = ym.split('-');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mIndex = parseInt(mo, 10) - 1;
  return `${months[mIndex]} ${yr}`;
}

export function getNextBelt(currentBelt = '') {
  const belts = [
    'White', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple',
    'Brown 1', 'Brown 2', 'Brown 3', 'Brown 4', 'Black'
  ];
  const curr = String(currentBelt || '').trim().replace(/\s*belt$/i, '');
  const idx = belts.findIndex(b => b.toLowerCase() === curr.toLowerCase());
  if (idx !== -1) {
    return idx < belts.length - 1 ? `${belts[idx + 1]} Belt` : 'Black Belt (Master)';
  }
  if (curr.toLowerCase() === 'brown') return 'Brown 1 Belt';
  if (curr.toLowerCase() === 'black') return 'Black Belt (2nd Dan)';
  return 'Next Kyu Promotion';
}

export function getBeltData(beltRaw = '') {
  const raw = String(beltRaw || '').trim();
  const lower = raw.toLowerCase();

  let baseColor = 'white';
  let stripes = 0;

  if (lower.includes('yellow')) baseColor = 'yellow';
  else if (lower.includes('orange')) baseColor = 'orange';
  else if (lower.includes('green')) baseColor = 'green';
  else if (lower.includes('blue')) baseColor = 'blue';
  else if (lower.includes('purple')) baseColor = 'purple';
  else if (lower.includes('brown')) baseColor = 'brown';
  else if (lower.includes('red')) baseColor = 'red';
  else if (lower.includes('black')) baseColor = 'black';
  else if (lower.includes('level') || lower.includes('pro')) baseColor = 'level';
  else baseColor = 'white';

  const stripeMatch = raw.match(/(\d+)/);
  if (stripeMatch) {
    stripes = parseInt(stripeMatch[1], 10);
  }

  const configs = {
    white: {
      name: 'White Belt',
      levelName: 'Novice Grade (10th Kyu)',
      honor: 'FOUNDATION RANK',
      primaryColor: '#f8fafc',
      secondaryColor: '#cbd5e1',
      strapGradient: 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 50%, #e2e8f0 100%)',
      strapBorder: '#cbd5e1',
      embroideryColor: '#0f172a',
      embroideryShadow: '0 1px 1px rgba(255, 255, 255, 0.8), 0 0 2px rgba(0, 0, 0, 0.3)',
      kanjiColor: '#b91c1c',
      barColor: '#090d16',
      barBorder: 'rgba(255, 255, 255, 0.3)',
      barTextColor: '#f8fafc',
      stripeColor: '#ffffff',
      glowColor: 'rgba(248, 250, 252, 0.25)',
      accentBorder: 'rgba(248, 250, 252, 0.25)',
      badgeBg: 'rgba(255, 255, 255, 0.12)',
      kanji: '白帯 · SHIRO OBI',
      isLightBelt: true
    },
    yellow: {
      name: 'Yellow Belt',
      levelName: 'Beginner Grade (9th Kyu)',
      honor: 'ACTIVE KYU GRADE',
      primaryColor: '#eab308',
      secondaryColor: '#ca8a04',
      strapGradient: 'linear-gradient(180deg, #fde047 0%, #eab308 50%, #ca8a04 100%)',
      strapBorder: '#a16207',
      embroideryColor: '#0f172a',
      embroideryShadow: '0 1px 1px rgba(254, 240, 138, 0.7), 0 0 2px rgba(0, 0, 0, 0.3)',
      kanjiColor: '#b91c1c',
      barColor: '#090d16',
      barBorder: '#ca8a04',
      barTextColor: '#fde047',
      stripeColor: '#ffffff',
      glowColor: 'rgba(234, 179, 8, 0.35)',
      accentBorder: 'rgba(234, 179, 8, 0.35)',
      badgeBg: 'rgba(234, 179, 8, 0.15)',
      kanji: '黄帯 · KI OBI',
      isLightBelt: true
    },
    orange: {
      name: 'Orange Belt',
      levelName: 'Novice Grade (8th Kyu)',
      honor: 'PROGRESSION RANK',
      primaryColor: '#f97316',
      secondaryColor: '#ea580c',
      strapGradient: 'linear-gradient(180deg, #fb923c 0%, #f97316 50%, #c2410c 100%)',
      strapBorder: '#9a3412',
      embroideryColor: '#0f172a',
      embroideryShadow: '0 1px 1px rgba(254, 215, 170, 0.6), 0 0 2px rgba(0, 0, 0, 0.3)',
      kanjiColor: '#ffffff',
      barColor: '#090d16',
      barBorder: '#ea580c',
      barTextColor: '#fed7aa',
      stripeColor: '#ffffff',
      glowColor: 'rgba(249, 115, 22, 0.35)',
      accentBorder: 'rgba(249, 115, 22, 0.35)',
      badgeBg: 'rgba(249, 115, 22, 0.15)',
      kanji: '橙帯 · DAIDAI OBI',
      isLightBelt: true
    },
    green: {
      name: 'Green Belt',
      levelName: 'Intermediate Grade (7th Kyu)',
      honor: 'INTERMEDIATE RANK',
      primaryColor: '#22c55e',
      secondaryColor: '#16a34a',
      strapGradient: 'linear-gradient(180deg, #22c55e 0%, #16a34a 50%, #15803d 100%)',
      strapBorder: '#166534',
      embroideryColor: '#ffffff',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.5)',
      kanjiColor: '#fef08a',
      barColor: '#090d16',
      barBorder: '#16a34a',
      barTextColor: '#bbf7d0',
      stripeColor: '#ffffff',
      glowColor: 'rgba(34, 197, 94, 0.35)',
      accentBorder: 'rgba(34, 197, 94, 0.35)',
      badgeBg: 'rgba(34, 197, 94, 0.15)',
      kanji: '緑帯 · MIDORI OBI'
    },
    blue: {
      name: 'Blue Belt',
      levelName: 'Intermediate Grade (6th Kyu)',
      honor: 'ADVANCED RANK',
      primaryColor: '#3b82f6',
      secondaryColor: '#2563eb',
      strapGradient: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 50%, #1d4ed8 100%)',
      strapBorder: '#1e40af',
      embroideryColor: '#ffffff',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.5)',
      kanjiColor: '#bfdbfe',
      barColor: '#090d16',
      barBorder: '#2563eb',
      barTextColor: '#bfdbfe',
      stripeColor: '#ffffff',
      glowColor: 'rgba(59, 130, 246, 0.35)',
      accentBorder: 'rgba(59, 130, 246, 0.35)',
      badgeBg: 'rgba(59, 130, 246, 0.15)',
      kanji: '青帯 · AO OBI'
    },
    purple: {
      name: 'Purple Belt',
      levelName: 'Advanced Grade (5th Kyu)',
      honor: 'SENIOR GRADE',
      primaryColor: '#a855f7',
      secondaryColor: '#9333ea',
      strapGradient: 'linear-gradient(180deg, #a855f7 0%, #9333ea 50%, #7e22ce 100%)',
      strapBorder: '#6b21a8',
      embroideryColor: '#ffffff',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.5)',
      kanjiColor: '#f3e8ff',
      barColor: '#090d16',
      barBorder: '#9333ea',
      barTextColor: '#e9d5ff',
      stripeColor: '#ffffff',
      glowColor: 'rgba(168, 85, 247, 0.35)',
      accentBorder: 'rgba(168, 85, 247, 0.35)',
      badgeBg: 'rgba(168, 85, 247, 0.15)',
      kanji: '紫帯 · MURASAKI OBI'
    },
    brown: {
      name: stripes > 0 ? `Brown Belt (Grade ${stripes})` : 'Brown Belt',
      levelName: stripes === 1 ? '4th Kyu Senior' : stripes === 2 ? '3rd Kyu Senior' : stripes === 3 ? '2nd Kyu Senior' : stripes >= 4 ? '1st Kyu Pre-Black' : 'Senior Kyu Grade',
      honor: 'ADVANCED SENIOR',
      primaryColor: '#b45309',
      secondaryColor: '#78350f',
      strapGradient: 'linear-gradient(180deg, #92400e 0%, #78350f 50%, #451a03 100%)',
      strapBorder: '#451a03',
      embroideryColor: '#fef08a',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.7)',
      kanjiColor: '#ffffff',
      barColor: '#090d16',
      barBorder: '#b45309',
      barTextColor: '#fed7aa',
      stripeColor: '#ffffff',
      glowColor: 'rgba(180, 83, 9, 0.35)',
      accentBorder: 'rgba(180, 83, 9, 0.35)',
      badgeBg: 'rgba(180, 83, 9, 0.15)',
      kanji: '茶帯 · CHA OBI'
    },
    red: {
      name: stripes > 0 ? `Red Belt (Grade ${stripes})` : 'Red Belt',
      levelName: 'Senior Master Grade',
      honor: 'EXECUTIVE GRADE',
      primaryColor: '#ef4444',
      secondaryColor: '#dc2626',
      strapGradient: 'linear-gradient(180deg, #ef4444 0%, #dc2626 50%, #991b1b 100%)',
      strapBorder: '#7f1d1d',
      embroideryColor: '#ffffff',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.6)',
      kanjiColor: '#fef08a',
      barColor: '#090d16',
      barBorder: '#dc2626',
      barTextColor: '#fee2e2',
      stripeColor: '#ffffff',
      glowColor: 'rgba(239, 68, 68, 0.35)',
      accentBorder: 'rgba(239, 68, 68, 0.35)',
      badgeBg: 'rgba(239, 68, 68, 0.15)',
      kanji: '赤帯 · AKA OBI'
    },
    black: {
      name: stripes > 0 ? `Black Belt (${stripes}${stripes === 1 ? 'st' : stripes === 2 ? 'nd' : stripes === 3 ? 'rd' : 'th'} Dan)` : 'Black Belt (1st Dan)',
      levelName: stripes > 0 ? `${stripes} Dan Master Grade` : '1st Dan Yudansha',
      honor: 'MASTER DAN GRADE',
      primaryColor: '#e50914',
      secondaryColor: '#1e293b',
      strapGradient: 'linear-gradient(180deg, #1e293b 0%, #0f172a 50%, #020617 100%)',
      strapBorder: '#e50914',
      embroideryColor: '#fbbf24',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 8px rgba(251, 191, 36, 0.4)',
      kanjiColor: '#ef4444',
      barColor: '#b91c1c',
      barBorder: '#ef4444',
      barTextColor: '#ffffff',
      stripeColor: '#ffffff',
      glowColor: 'rgba(229, 9, 20, 0.45)',
      accentBorder: 'rgba(229, 9, 20, 0.35)',
      badgeBg: 'rgba(229, 9, 20, 0.15)',
      kanji: '黒帯 · KURO OBI',
      isBlackBelt: true
    },
    level: {
      name: raw || 'Level 1',
      levelName: 'Academy Fitness & Martial Level',
      honor: 'OFFICIAL RANK',
      primaryColor: '#06b6d4',
      secondaryColor: '#0891b2',
      strapGradient: 'linear-gradient(180deg, #06b6d4 0%, #0891b2 50%, #0e7490 100%)',
      strapBorder: '#155e75',
      embroideryColor: '#ffffff',
      embroideryShadow: '0 1px 3px rgba(0, 0, 0, 0.9)',
      kanjiColor: '#cffafe',
      barColor: '#090d16',
      barBorder: '#06b6d4',
      barTextColor: '#cffafe',
      stripeColor: '#ffffff',
      glowColor: 'rgba(6, 182, 212, 0.35)',
      accentBorder: 'rgba(6, 182, 212, 0.35)',
      badgeBg: 'rgba(6, 182, 212, 0.15)',
      kanji: '段位 · GRADE LEVEL'
    }
  };

  const cfg = configs[baseColor] || configs.white;
  return {
    ...cfg,
    rawBelt: raw || 'White Belt',
    stripes: stripes,
    baseColor: baseColor,
    nextMilestone: getNextBelt(raw)
  };
}

function getBeltColor(belt = '') {
  return getBeltData(belt).primaryColor;
}

function getStatusClass(status = '') {
  const s = String(status).toUpperCase();
  if (s === 'PAID' || s === 'APPROVED') return 'status-paid';
  if (s === 'PAYMENT UNDER REVIEW') return 'status-review';
  if (s === 'REJECTED') return 'status-rejected';
  return 'status-pending';
}

function getStatusIcon(status = '') {
  const s = String(status).toUpperCase();
  if (s === 'PAID' || s === 'APPROVED') return <CheckCircle2 size={18} className="green-text" />;
  if (s === 'PAYMENT UNDER REVIEW') return <Clock size={18} className="amber-text" />;
  if (s === 'REJECTED') return <XCircle size={18} className="red-text" />;
  return <AlertCircle size={18} className="gray-text" />;
}
