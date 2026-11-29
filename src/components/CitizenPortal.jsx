import React, { useState, useEffect, useCallback } from 'react';
import {
  Flame,
  AlertTriangle,
  Navigation,
  FileText,
  CloudRain,
  Camera,
  CheckCircle2,
  Clock,
  Sparkles,
  MapPin,
  ThumbsUp,
  Search,
  Crosshair,
  Shield,
  ArrowRight,
  ListFilter,
  Menu
} from 'lucide-react';
import SafeRoutesMap from './SafeRoutesMap';
import {
  hazardApi,
  complaintApi,
  emergencyApi,
  routesApi,
  weatherApi,
  aiDamageApi
} from '../services/platformApi';
import { wsService } from '../services/websocketService';

export default function CitizenPortal({ currentUser, citizenView = 'sos', onSelectView, onOpenMobileMenu }) {
  const [activeTab, setActiveTab] = useState(citizenView || 'sos');

  // SOS State
  const [sosForm, setSosForm] = useState({
    contact_name: currentUser?.full_name || 'Concerned Citizen',
    contact_phone: currentUser?.phone || '9876543210',
    location_name: 'Tribune Chowk, Chandigarh',
    latitude: 30.7061,
    longitude: 76.7905,
    emergency_type: 'Road Crash',
    severity: 'Critical',
    description: ''
  });
  const [activeSos, setActiveSos] = useState(null);
  const [sosLoading, setSosLoading] = useState(false);
  const [sosNotification, setSosNotification] = useState('');

  // Hazard Reporting & AI Scan
  const [hazardsList, setHazardsList] = useState([]);
  const [hazardForm, setHazardForm] = useState({
    category: 'Pothole',
    title: '',
    description: '',
    severity: 'Medium',
    location_name: 'Madhya Marg, Sector 26',
    latitude: 30.7250,
    longitude: 76.8010
  });
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [aiScanLoading, setAiScanLoading] = useState(false);
  const [aiScanResult, setAiScanResult] = useState(null);
  const [hazardSubmitting, setHazardSubmitting] = useState(false);
  const [hazardSuccess, setHazardSuccess] = useState('');

  // Safer Route
  const [landmarks, setLandmarks] = useState([]);
  const [routeOrigin, setRouteOrigin] = useState('Sector 17 Plaza');
  const [routeDest, setRouteDest] = useState('Tribune Chowk');
  const [routeResult, setRouteResult] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);

  // Complaint Tracking & Filing
  const [complaintsList, setComplaintsList] = useState([]);
  const [trackingIdSearch, setTrackingIdSearch] = useState('');
  const [trackedComplaint, setTrackedComplaint] = useState(null);
  const [trackingError, setTrackingError] = useState('');
  const [newComplaint, setNewComplaint] = useState({
    title: '',
    category: 'Pothole & Surface Damage',
    description: '',
    location_name: 'Sector 35 Roundabout, Chandigarh',
    priority: 'Medium'
  });
  const [complaintSubmitting, setComplaintSubmitting] = useState(false);
  const [complaintSuccess, setComplaintSuccess] = useState('');

  // Live Weather
  const [weatherData, setWeatherData] = useState(null);

  // Sync activeTab with sidebar
  useEffect(() => {
    if (citizenView) {
      setActiveTab(citizenView);
    }
  }, [citizenView]);

  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    if (onSelectView) onSelectView(tab);
  };

  const loadInitialData = useCallback(async () => {
    try {
      const [hazRes, lmRes, wRes, compRes] = await Promise.allSettled([
        hazardApi.getHazards({ limit: 30 }),
        routesApi.getLandmarks(),
        weatherApi.getCurrent(),
        complaintApi.getComplaints({ limit: 20 })
      ]);

      if (hazRes.status === 'fulfilled') setHazardsList(hazRes.value.items || hazRes.value || []);
      if (lmRes.status === 'fulfilled') setLandmarks(lmRes.value.landmarks || []);
      if (wRes.status === 'fulfilled') setWeatherData(wRes.value);
      if (compRes.status === 'fulfilled') setComplaintsList(compRes.value.items || compRes.value || []);
    } catch (e) {
      console.warn('Initial data load warning:', e);
    }
  }, []);

  useEffect(() => {
    loadInitialData();

    // Real-Time WebSocket updates for Citizen
    const unsubSos = wsService.subscribe('emergency_status_update', (data) => {
      setActiveSos((prev) => {
        if (!prev) return prev;
        if (prev.id === data.id || prev.emergency_uid === data.emergency_uid) {
          setSosNotification(`Status Updated: Emergency Dispatch has updated your SOS to "${data.status}"`);
          return { ...prev, ...data };
        }
        return prev;
      });
    });

    const unsubHazard = wsService.subscribe('hazard_status_update', (data) => {
      setHazardsList((prev) => prev.map((h) => (h.id === data.id ? { ...h, ...data } : h)));
    });

    const unsubComplaint = wsService.subscribe('complaint_status_update', (data) => {
      if (trackedComplaint && trackedComplaint.id === data.id) {
        setTrackedComplaint(data);
      }
      setComplaintsList((prev) => prev.map((c) => (c.id === data.id ? { ...c, ...data } : c)));
    });

    const unsubWeather = wsService.subscribe('new_weather_alert', () => {
      weatherApi.getCurrent().then(setWeatherData).catch(() => {});
    });

    return () => {
      unsubSos();
      unsubHazard();
      unsubComplaint();
      unsubWeather();
    };
  }, [activeSos, trackedComplaint, loadInitialData]);

  // ---------------------------------------------------------------------------
  // SOS TRIGGER
  // ---------------------------------------------------------------------------
  const handleTriggerSOS = async (e) => {
    e.preventDefault();
    setSosLoading(true);
    setSosNotification('');
    try {
      const res = await emergencyApi.triggerSOS(sosForm);
      setActiveSos(res);
      setSosNotification(`🚨 Emergency SOS broadcasted! Ambulance & Police notified. Tracking UID: ${res.emergency_uid}`);
    } catch (err) {
      alert(`SOS trigger error: ${err.message}`);
    } finally {
      setSosLoading(false);
    }
  };

  const handleCancelSOS = async () => {
    if (!activeSos) return;
    try {
      await emergencyApi.cancelEmergency(activeSos.id, 'Cancelled by citizen');
      setActiveSos(null);
      setSosNotification('Emergency SOS cancelled.');
    } catch (err) {
      alert(`Failed to cancel SOS: ${err.message}`);
    }
  };

  const handleDetectGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setSosForm((prev) => ({
            ...prev,
            latitude: Number(pos.coords.latitude.toFixed(5)),
            longitude: Number(pos.coords.longitude.toFixed(5)),
            location_name: `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
          }));
        },
        () => alert('Could not detect location. Please check browser GPS permissions.')
      );
    }
  };

  // ---------------------------------------------------------------------------
  // AI ROAD DAMAGE SCANNER & REPORTING
  // ---------------------------------------------------------------------------
  const handlePhotoSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedPhoto(file);
      setPhotoPreview(URL.createObjectURL(file));
      setAiScanResult(null);
    }
  };

  const handleRunAiScan = async () => {
    if (!selectedPhoto) return;
    setAiScanLoading(true);
    try {
      const res = await aiDamageApi.detectDamage(selectedPhoto);
      setAiScanResult(res);
      if (res.detections && res.detections.length > 0) {
        const top = res.detections[0];
        setHazardForm((prev) => ({
          ...prev,
          category: top.damage_type.includes('Pothole') ? 'Pothole' : 'Damaged Road Surface',
          severity: res.overall_severity || 'High',
          title: `AI Detected ${top.damage_type} (${res.overall_severity})`,
          description: `${res.detection_summary}. Action: ${res.recommended_action}`
        }));
      }
    } catch (err) {
      alert(`AI Scan error: ${err.message}`);
    } finally {
      setAiScanLoading(false);
    }
  };

  const handleSubmitHazard = async (e) => {
    e.preventDefault();
    setHazardSubmitting(true);
    setHazardSuccess('');
    try {
      const created = await hazardApi.createHazard({
        ...hazardForm,
        image_url: aiScanResult?.image_url || null,
        ai_scan_data: aiScanResult ? JSON.stringify(aiScanResult) : null
      });

      if (selectedPhoto && !aiScanResult) {
        await hazardApi.uploadHazardImage(created.id, selectedPhoto).catch(() => {});
      }

      setHazardSuccess(`Hazard reported successfully! Tracking ID: ${created.report_uid}`);
      setHazardForm({
        category: 'Pothole',
        title: '',
        description: '',
        severity: 'Medium',
        location_name: 'Piccadilly Chowk, Sector 34',
        latitude: 30.7225,
        longitude: 76.7682
      });
      setSelectedPhoto(null);
      setPhotoPreview(null);
      setAiScanResult(null);
      loadInitialData();
    } catch (err) {
      alert(`Failed to submit report: ${err.message}`);
    } finally {
      setHazardSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // SAFER ROUTING
  // ---------------------------------------------------------------------------
  const handleCalculateRoute = async (e) => {
    e.preventDefault();
    setRouteLoading(true);
    try {
      const res = await routesApi.calculateSaferRoute({
        origin: routeOrigin,
        destination: routeDest
      });
      setRouteResult(res);
    } catch (err) {
      alert(`Route calculation error: ${err.message}`);
    } finally {
      setRouteLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // COMPLAINT TRACKING & SUBMISSION
  // ---------------------------------------------------------------------------
  const handleTrackComplaint = async (e) => {
    e.preventDefault();
    if (!trackingIdSearch.trim()) return;
    setTrackingError('');
    setTrackedComplaint(null);
    try {
      const res = await complaintApi.trackComplaint(trackingIdSearch.trim());
      setTrackedComplaint(res);
    } catch (err) {
      setTrackingError(err.message || 'Complaint not found');
    }
  };

  const handleCreateComplaint = async (e) => {
    e.preventDefault();
    setComplaintSubmitting(true);
    setComplaintSuccess('');
    try {
      const res = await complaintApi.createComplaint(newComplaint);
      setComplaintSuccess(`Complaint registered! Tracking ID: ${res.tracking_id}`);
      setNewComplaint({
        title: '',
        category: 'Pothole & Surface Damage',
        description: '',
        location_name: 'Sector 22 Market Road',
        priority: 'Medium'
      });
      loadInitialData();
    } catch (err) {
      alert(`Failed to submit complaint: ${err.message}`);
    } finally {
      setComplaintSubmitting(false);
    }
  };

  const hazardPins = hazardsList
    .filter((h) => h.latitude && h.longitude)
    .map((h) => ({
      lat: h.latitude,
      lng: h.longitude,
      title: h.title,
      type: 'hazard',
      badge: h.category,
      description: `${h.location_name} • Status: ${h.status}`
    }));

  return (
    <div className="dashboard-container" style={{ background: '#F4F7FB', minHeight: '100vh' }}>
      {/* Top Header */}
      <div style={{ marginBottom: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            {onOpenMobileMenu && (
              <button
                onClick={onOpenMobileMenu}
                className="mobile-menu-btn"
                title="Open Navigation"
                aria-label="Open Navigation"
                style={{ marginTop: '4px' }}
              >
                <Menu size={18} />
              </button>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 8px',
                  borderRadius: '20px',
                  background: '#ECFDF5',
                  color: '#059669',
                  fontSize: '11px',
                  fontWeight: 700
                }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#059669' }} className="beacon-dot"></span>
                  Emergency Services Connected
                </span>
                <span style={{ fontSize: '11px', color: '#64748B' }}>• Chandigarh Municipal Safety Grid</span>
              </div>
              <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#17243A', margin: 0, letterSpacing: '-0.02em' }}>
                Your City. Your Safety.
              </h1>
              <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 0 0' }}>
                Instant emergency SOS dispatch, AI road damage reporting, and crash-avoidance navigation.
              </p>
            </div>
          </div>

          {/* Quick Helpline Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href="tel:112"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                background: '#FEE2E2',
                color: '#DC2626',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '11px',
                border: '1px solid #FECACA'
              }}
            >
              🚨 112 National
            </a>
            <a
              href="tel:108"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                background: '#EFF6FF',
                color: '#2563EB',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '11px',
                border: '1px solid #DBEAFE'
              }}
            >
              🚑 108 Ambulance
            </a>
            <a
              href="tel:1073"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                background: '#FFFBEB',
                color: '#D97706',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '11px',
                border: '1px solid #FDE68A'
              }}
            >
              👮 1073 Traffic
            </a>
          </div>
        </div>
      </div>

      {/* 4 MAIN ACTION HERO CARDS (Mobile-First Quick Access) */}
      <div className="kpi-grid">
        {/* Action 1: Emergency SOS */}
        <div
          onClick={() => handleTabSwitch('sos')}
          className="saas-card"
          style={{
            padding: '18px',
            cursor: 'pointer',
            borderColor: activeTab === 'sos' ? '#DC2626' : '#FECACA',
            background: activeTab === 'sos' ? '#FFF5F5' : '#FFFFFF',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{
              background: '#DC2626',
              color: '#FFFFFF',
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(220, 38, 38, 0.35)'
            }} className="sos-pulsing-beacon">
              <Flame size={18} />
            </div>
            <span style={{ fontSize: '10px', fontWeight: 800, background: '#FEE2E2', color: '#DC2626', padding: '2px 8px', borderRadius: '12px' }}>
              CRITICAL
            </span>
          </div>
          <div style={{ marginTop: '12px' }}>
            <strong style={{ fontSize: '14px', color: '#17243A', display: 'block' }}>Emergency SOS</strong>
            <span style={{ fontSize: '11px', color: '#64748B' }}>1-Tap Live GPS Ambulance & Police Dispatch</span>
          </div>
        </div>

        {/* Action 2: Report Road Hazard */}
        <div
          onClick={() => handleTabSwitch('hazards')}
          className="saas-card"
          style={{
            padding: '18px',
            cursor: 'pointer',
            borderColor: activeTab === 'hazards' ? '#D97706' : '#E2E8F0',
            background: activeTab === 'hazards' ? '#FFFBEB' : '#FFFFFF'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{
              background: '#D97706',
              color: '#FFFFFF',
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(217, 119, 6, 0.25)'
            }}>
              <Camera size={18} />
            </div>
            <span style={{ fontSize: '10px', fontWeight: 800, background: '#FEF3C7', color: '#92400E', padding: '2px 8px', borderRadius: '12px' }}>
              AI SCAN
            </span>
          </div>
          <div style={{ marginTop: '12px' }}>
            <strong style={{ fontSize: '14px', color: '#17243A', display: 'block' }}>Report Road Hazard</strong>
            <span style={{ fontSize: '11px', color: '#64748B' }}>AI Camera Scan for Potholes & Damage</span>
          </div>
        </div>

        {/* Action 3: Find Safer Route */}
        <div
          onClick={() => handleTabSwitch('routes')}
          className="saas-card"
          style={{
            padding: '18px',
            cursor: 'pointer',
            borderColor: activeTab === 'routes' ? '#059669' : '#E2E8F0',
            background: activeTab === 'routes' ? '#ECFDF5' : '#FFFFFF'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{
              background: '#059669',
              color: '#FFFFFF',
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)'
            }}>
              <Navigation size={18} />
            </div>
            <span style={{ fontSize: '10px', fontWeight: 800, background: '#D1FAE5', color: '#065F46', padding: '2px 8px', borderRadius: '12px' }}>
              62% SAFER
            </span>
          </div>
          <div style={{ marginTop: '12px' }}>
            <strong style={{ fontSize: '14px', color: '#17243A', display: 'block' }}>Find Safer Route</strong>
            <span style={{ fontSize: '11px', color: '#64748B' }}>Avoid Crash Blackspots & Waterlogged Corridors</span>
          </div>
        </div>

        {/* Action 4: Track Complaint */}
        <div
          onClick={() => handleTabSwitch('complaints')}
          className="saas-card"
          style={{
            padding: '18px',
            cursor: 'pointer',
            borderColor: activeTab === 'complaints' ? '#2563EB' : '#E2E8F0',
            background: activeTab === 'complaints' ? '#EFF6FF' : '#FFFFFF'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{
              background: '#2563EB',
              color: '#FFFFFF',
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)'
            }}>
              <FileText size={18} />
            </div>
            <span style={{ fontSize: '10px', fontWeight: 800, background: '#DBEAFE', color: '#1E40AF', padding: '2px 8px', borderRadius: '12px' }}>
              TRACKING
            </span>
          </div>
          <div style={{ marginTop: '12px' }}>
            <strong style={{ fontSize: '14px', color: '#17243A', display: 'block' }}>Track Complaint</strong>
            <span style={{ fontSize: '11px', color: '#64748B' }}>Search by CMP Tracking ID & Resolution Status</span>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div style={{
        display: 'flex',
        gap: '6px',
        borderBottom: '1px solid #E2E8F0',
        marginBottom: '20px',
        overflowX: 'auto',
        paddingBottom: '2px'
      }}>
        {[
          { id: 'sos', label: 'Emergency SOS' },
          { id: 'hazards', label: 'Report Road Hazard' },
          { id: 'routes', label: 'Safer Route Navigation' },
          { id: 'complaints', label: 'Track Complaint' },
          { id: 'nearby', label: 'Nearby Road Hazards' },
          { id: 'weather', label: 'Weather Safety Alerts' },
          { id: 'my_reports', label: 'My Reports & History' },
          { id: 'helplines', label: 'Emergency Helplines' }
        ].map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => handleTabSwitch(t.id)}
              style={{
                padding: '8px 14px',
                border: 'none',
                background: isActive ? '#FFFFFF' : 'transparent',
                borderBottom: isActive ? '2px solid #2563EB' : '2px solid transparent',
                color: isActive ? '#2563EB' : '#64748B',
                fontWeight: isActive ? 700 : 500,
                fontSize: '12px',
                cursor: 'pointer',
                borderRadius: '6px 6px 0 0',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: EMERGENCY SOS (Highly Visible Clean Action Card)
          ===================================================================== */}
      {activeTab === 'sos' && (
        <div className="split-layout-grid">
          {/* Left: SOS Form */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '24px', border: '1px solid #fee2e2' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <div style={{ background: '#fee2e2', color: '#dc2626', padding: '8px', borderRadius: '6px' }}>
                <Flame size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#991b1b', margin: 0 }}>
                  Immediate Emergency SOS
                </h2>
                <span style={{ fontSize: '11px', color: '#64748b' }}>Dispatches distress signal with live GPS coordinates</span>
              </div>
            </div>

            {sosNotification && (
              <div style={{
                background: activeSos ? '#f0fdf4' : '#fef2f2',
                color: activeSos ? '#166534' : '#991b1b',
                padding: '10px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                marginBottom: '14px',
                fontWeight: 500,
                border: activeSos ? '1px solid #bbf7d0' : '1px solid #fecaca'
              }}>
                {sosNotification}
              </div>
            )}

            {activeSos ? (
              <div style={{ background: '#fff1f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '20px', textAlign: 'center' }}>
                <span style={{ background: '#dc2626', color: '#fff', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '12px' }}>
                  ACTIVE DISTRESS BEACON
                </span>
                <h3 style={{ fontSize: '1.3rem', color: '#881337', margin: '10px 0 4px' }}>{activeSos.emergency_uid}</h3>
                <div style={{ fontSize: '13px', color: '#4c0519', marginBottom: '8px' }}>
                  Location: <b>{activeSos.location_name}</b><br />
                  Current Dispatch Status: <b style={{ color: '#dc2626' }}>{activeSos.status}</b>
                </div>

                {/* 5-Stage Live Dispatch Progress Tracker */}
                <div style={{ margin: '14px 0', padding: '12px', background: '#FFFFFF', borderRadius: '8px', border: '1px solid #FECACA' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#991B1B', marginBottom: '8px', textTransform: 'uppercase' }}>
                    Live Dispatch Progression:
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '4px', textAlign: 'center' }}>
                    {[
                      { key: 'Acknowledged', label: '1. Ack' },
                      { key: 'Ambulance Assigned', label: '2. Assigned' },
                      { key: 'En Route', label: '3. En Route' },
                      { key: 'Arrived', label: '4. Arrived' },
                      { key: 'Completed', label: '5. Delivered' }
                    ].map((step) => {
                      const stages = ['SOS Triggered', 'Acknowledged', 'Ambulance Assigned', 'En Route', 'Arrived', 'Completed'];
                      const currentIdx = stages.indexOf(activeSos.status);
                      const stepIdx = stages.indexOf(step.key);
                      const isDone = currentIdx >= stepIdx && currentIdx > 0;
                      const isCurrent = activeSos.status === step.key;
                      return (
                        <div key={step.key} style={{
                          padding: '6px 4px',
                          borderRadius: '4px',
                          background: isCurrent ? '#DC2626' : (isDone ? '#DCFCE7' : '#F1F5F9'),
                          color: isCurrent ? '#FFFFFF' : (isDone ? '#166534' : '#94A3B8'),
                          fontSize: '10px',
                          fontWeight: 700
                        }}>
                          {step.label}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ fontSize: '11px', color: '#9f1239', marginBottom: '16px' }}>
                  Emergency Operations Command has received your GPS coordinates ({activeSos.latitude}, {activeSos.longitude}).
                </div>
                <button
                  type="button"
                  onClick={handleCancelSOS}
                  style={{
                    background: '#64748b',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Cancel Accidental Trigger
                </button>
              </div>
            ) : (
              <form onSubmit={handleTriggerSOS}>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Incident Type
                  </label>
                  <select
                    value={sosForm.emergency_type}
                    onChange={(e) => setSosForm({ ...sosForm, emergency_type: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Road Crash">Road Crash (Multi-Vehicle)</option>
                    <option value="Severe Trauma / Bleeding">Severe Trauma / Bleeding</option>
                    <option value="Pedestrian Struck">Pedestrian Struck</option>
                    <option value="Hit & Run">Hit & Run</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Caller Name
                    </label>
                    <input
                      type="text"
                      required
                      value={sosForm.contact_name}
                      onChange={(e) => setSosForm({ ...sosForm, contact_name: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Contact Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={sosForm.contact_phone}
                      onChange={(e) => setSosForm({ ...sosForm, contact_phone: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569' }}>
                      Incident Location / Landmark
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectGPS}
                      style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                    >
                      <Crosshair size={12} /> Detect GPS
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={sosForm.location_name}
                    onChange={(e) => setSosForm({ ...sosForm, location_name: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  />
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                    Coordinates: {sosForm.latitude}, {sosForm.longitude}
                  </div>
                </div>

                <div style={{ marginBottom: '18px' }}>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Incident Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={sosForm.description}
                    onChange={(e) => setSosForm({ ...sosForm, description: e.target.value })}
                    placeholder="e.g. 2 injured, car flipped near traffic light"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  />
                </div>

                {/* Big Red SOS Button */}
                <button
                  type="submit"
                  disabled={sosLoading}
                  style={{
                    width: '100%',
                    padding: '14px',
                    background: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '14px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <Flame size={18} />
                  <span>{sosLoading ? 'TRANSMITTING...' : 'TRIGGER EMERGENCY SOS'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Right: Map with SOS Location */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 10px 0' }}>
              Emergency Geolocation Map
            </h3>
            <SafeRoutesMap
              height="360px"
              center={[sosForm.latitude, sosForm.longitude]}
              zoom={13}
              markers={[
                {
                  lat: sosForm.latitude,
                  lng: sosForm.longitude,
                  title: 'SOS Incident Pin',
                  type: 'emergency',
                  badge: sosForm.emergency_type,
                  description: sosForm.location_name
                },
                ...hazardPins
              ]}
              onMapClick={(coords) => {
                setSosForm((prev) => ({
                  ...prev,
                  latitude: Number(coords.lat.toFixed(5)),
                  longitude: Number(coords.lng.toFixed(5)),
                  location_name: `Point (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                }));
              }}
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: REPORT ROAD HAZARD & AI COMPUTER VISION SCAN
          ===================================================================== */}
      {activeTab === 'hazards' && (
        <div className="split-layout-grid">
          {/* Submission Form */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <div style={{ background: '#fef3c7', color: '#d97706', padding: '8px', borderRadius: '6px' }}>
                <AlertTriangle size={18} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Report Road Hazard
                </h2>
                <span style={{ fontSize: '11px', color: '#64748b' }}>Submitted to Municipal Corporation of Chandigarh</span>
              </div>
            </div>

            {hazardSuccess && (
              <div style={{ background: '#f0fdf4', color: '#166534', padding: '10px 14px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px', border: '1px solid #bbf7d0' }}>
                {hazardSuccess}
              </div>
            )}

            {/* AI Image Scan Integration Box */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '12px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Sparkles size={14} color="#2563eb" /> AI Road Damage Image Inspection
                </span>
                <span style={{ fontSize: '10px', background: '#dbeafe', color: '#1d4ed8', padding: '1px 6px', borderRadius: '3px', fontWeight: 600 }}>
                  Pillow CV
                </span>
              </div>
              <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 8px 0' }}>
                Upload a photo to automatically detect potholes, crack contours, and severity.
              </p>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="file" accept="image/*" onChange={handlePhotoSelect} style={{ fontSize: '11px' }} />
                {selectedPhoto && (
                  <button
                    type="button"
                    onClick={handleRunAiScan}
                    disabled={aiScanLoading}
                    style={{
                      background: '#2563eb',
                      color: '#fff',
                      border: 'none',
                      padding: '5px 10px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Sparkles size={12} /> {aiScanLoading ? 'Scanning...' : 'Scan with AI'}
                  </button>
                )}
              </div>

              {photoPreview && (
                <div style={{ marginTop: '10px', display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <img src={photoPreview} alt="Preview" style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #cbd5e1' }} />
                  {aiScanResult && (
                    <div style={{ fontSize: '11px' }}>
                      <strong style={{ color: aiScanResult.overall_severity === 'Critical' ? '#dc2626' : '#d97706' }}>
                        ● AI Verdict: {aiScanResult.overall_severity} ({Math.round(aiScanResult.confidence_score * 100)}% confidence)
                      </strong>
                      <div style={{ color: '#64748b', marginTop: '2px' }}>{aiScanResult.detection_summary}</div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitHazard}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Category
                  </label>
                  <select
                    value={hazardForm.category}
                    onChange={(e) => setHazardForm({ ...hazardForm, category: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Pothole">Pothole / Crater</option>
                    <option value="Damaged Road Surface">Damaged Road Surface</option>
                    <option value="Waterlogging">Waterlogging</option>
                    <option value="Broken Streetlight">Broken Streetlight</option>
                    <option value="Missing Signage">Missing Signage</option>
                    <option value="Open Manhole">Open Manhole</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Severity
                  </label>
                  <select
                    value={hazardForm.severity}
                    onChange={(e) => setHazardForm({ ...hazardForm, severity: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Hazard Title
                </label>
                <input
                  type="text"
                  required
                  value={hazardForm.title}
                  onChange={(e) => setHazardForm({ ...hazardForm, title: e.target.value })}
                  placeholder="e.g. Deep pothole right before roundabout"
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Location / Sector
                </label>
                <input
                  type="text"
                  required
                  value={hazardForm.location_name}
                  onChange={(e) => setHazardForm({ ...hazardForm, location_name: e.target.value })}
                  placeholder="e.g. Madhya Marg, near Sector 26 Timber Market"
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Description
                </label>
                <textarea
                  rows={2}
                  value={hazardForm.description}
                  onChange={(e) => setHazardForm({ ...hazardForm, description: e.target.value })}
                  placeholder="Describe dimensions or which lane is affected..."
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <button
                type="submit"
                disabled={hazardSubmitting}
                style={{
                  width: '100%',
                  padding: '9px',
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {hazardSubmitting ? 'Submitting...' : 'Submit Hazard Report'}
              </button>
            </form>
          </div>

          {/* Right Map */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 10px 0' }}>
              Hazard Map Pinpoint
            </h3>
            <SafeRoutesMap
              height="360px"
              center={[hazardForm.latitude, hazardForm.longitude]}
              zoom={13}
              markers={hazardPins}
              onMapClick={(coords) => {
                setHazardForm((prev) => ({
                  ...prev,
                  latitude: Number(coords.lat.toFixed(5)),
                  longitude: Number(coords.lng.toFixed(5)),
                  location_name: `Point (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                }));
              }}
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: SAFER ROUTE FINDER
          ===================================================================== */}
      {activeTab === 'routes' && (
        <div>
          {/* Origin & Destination Bar */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
            <form onSubmit={handleCalculateRoute} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '12px', alignItems: 'flex-end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Starting Point (Origin)
                </label>
                <select
                  value={routeOrigin}
                  onChange={(e) => setRouteOrigin(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                >
                  {landmarks.map((lm) => (
                    <option key={lm.name} value={lm.name}>{lm.name}</option>
                  ))}
                  <option value="Sector 17 Plaza">Sector 17 Plaza</option>
                  <option value="Piccadilly Chowk (Sector 34/35)">Piccadilly Chowk (Sector 34/35)</option>
                  <option value="PGIMER Chandigarh">PGIMER Chandigarh</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Destination
                </label>
                <select
                  value={routeDest}
                  onChange={(e) => setRouteDest(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                >
                  {landmarks.map((lm) => (
                    <option key={lm.name} value={lm.name}>{lm.name}</option>
                  ))}
                  <option value="Tribune Chowk">Tribune Chowk</option>
                  <option value="Hallomajra Light Point">Hallomajra Light Point</option>
                  <option value="IT Park Chandigarh">IT Park Chandigarh</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={routeLoading}
                style={{
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  padding: '9px 18px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  height: '36px'
                }}
              >
                {routeLoading ? 'Evaluating...' : 'Find Safer Route'}
              </button>
            </form>
          </div>

          {/* Route Comparison Result */}
          {routeResult && (
            <div className="split-layout-grid">
              <div style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                    Route Comparison Map
                  </h3>
                  <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 700, background: '#dcfce7', padding: '2px 8px', borderRadius: '4px' }}>
                    🛡️ {routeResult.safety_savings_pct}% Safer
                  </span>
                </div>

                <SafeRoutesMap
                  height="340px"
                  center={routeResult.safest_route.waypoints[0] || [30.7333, 76.7794]}
                  zoom={12}
                  routes={[
                    {
                      coordinates: routeResult.shortest_route.waypoints,
                      color: '#dc2626',
                      weight: 4,
                      dashArray: '5, 5',
                      label: `Shortest Route (Risk: ${routeResult.shortest_route.risk_score})`
                    },
                    {
                      coordinates: routeResult.safest_route.waypoints,
                      color: '#16a34a',
                      weight: 5,
                      label: `Safest Recommended Route (Risk: ${routeResult.safest_route.risk_score})`
                    }
                  ]}
                  markers={hazardPins}
                />
              </div>

              {/* Route Summary Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Safest Route Card */}
                <div style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '2px solid #10b981' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                      RECOMMENDED
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#10b981' }}>
                      Risk Score: {routeResult.safest_route.risk_score} / 100
                    </span>
                  </div>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, margin: '0 0 4px 0' }}>{routeResult.safest_route.route_name}</h4>
                  <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px' }}>
                    {routeResult.safest_route.distance_km} km • {routeResult.safest_route.est_time_mins} mins • {routeResult.safest_route.active_hazards_count} active hazards
                  </div>
                  <div style={{ fontSize: '11px', color: '#166534', background: '#f0fdf4', padding: '6px 10px', borderRadius: '4px' }}>
                    ✓ Bypasses known fatal blackspots.
                  </div>
                </div>

                {/* Shortest Route Card */}
                <div style={{ background: '#ffffff', borderRadius: '8px', padding: '14px', border: '1px solid #fee2e2' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ background: '#fee2e2', color: '#991b1b', padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                      DIRECT SHORTEST
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#dc2626' }}>
                      Risk Score: {routeResult.shortest_route.risk_score} / 100
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>{routeResult.shortest_route.route_name}</div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    {routeResult.shortest_route.distance_km} km • {routeResult.shortest_route.est_time_mins} mins
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 4: TRACK COMPLAINT & REGISTER
          ===================================================================== */}
      {activeTab === 'complaints' && (
        <div className="split-layout-grid">
          {/* Track Existing */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              Track Municipal Complaint
            </h3>
            <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 12px 0' }}>
              Enter your tracking reference ID (e.g. CHD-CMP-813B) to check repair status.
            </p>

            <form onSubmit={handleTrackComplaint} style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
              <input
                type="text"
                required
                placeholder="Enter Tracking ID (e.g. CHD-CMP-813B)"
                value={trackingIdSearch}
                onChange={(e) => setTrackingIdSearch(e.target.value)}
                style={{ flex: 1, padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              />
              <button
                type="submit"
                style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
              >
                Track
              </button>
            </form>

            {trackingError && (
              <div style={{ background: '#fef2f2', color: '#991b1b', padding: '8px', borderRadius: '4px', fontSize: '11px', marginBottom: '10px' }}>
                {trackingError}
              </div>
            )}

            {trackedComplaint && (
              <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <strong style={{ color: '#2563eb', fontSize: '12px' }}>{trackedComplaint.tracking_id}</strong>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 600,
                    background: trackedComplaint.status === 'Resolved' ? '#dcfce7' : '#fef3c7',
                    color: trackedComplaint.status === 'Resolved' ? '#166534' : '#d97706'
                  }}>
                    {trackedComplaint.status}
                  </span>
                </div>
                <h4 style={{ fontSize: '13px', margin: '0 0 4px 0' }}>{trackedComplaint.title}</h4>
                <div style={{ fontSize: '11px', color: '#64748b' }}>Location: {trackedComplaint.location_name}</div>
                {trackedComplaint.authority_remarks && (
                  <div style={{ background: '#fff', padding: '8px', borderRadius: '4px', fontSize: '11px', marginTop: '8px', border: '1px solid #e2e8f0' }}>
                    <b>Authority Remarks:</b> {trackedComplaint.authority_remarks}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* New Complaint Form */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              Register Road Grievance
            </h3>

            {complaintSuccess && (
              <div style={{ background: '#f0fdf4', color: '#166534', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
                {complaintSuccess}
              </div>
            )}

            <form onSubmit={handleCreateComplaint}>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={newComplaint.title}
                  onChange={(e) => setNewComplaint({ ...newComplaint, title: e.target.value })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Category
                  </label>
                  <select
                    value={newComplaint.category}
                    onChange={(e) => setNewComplaint({ ...newComplaint, category: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Pothole & Surface Damage">Pothole & Surface Damage</option>
                    <option value="Traffic Light Outage">Traffic Light Outage</option>
                    <option value="Road Drainage & Flooding">Drainage & Flooding</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Location
                  </label>
                  <input
                    type="text"
                    required
                    value={newComplaint.location_name}
                    onChange={(e) => setNewComplaint({ ...newComplaint, location_name: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={newComplaint.description}
                  onChange={(e) => setNewComplaint({ ...newComplaint, description: e.target.value })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <button
                type="submit"
                disabled={complaintSubmitting}
                style={{ width: '100%', padding: '9px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
              >
                {complaintSubmitting ? 'Registering...' : 'Register Formal Grievance'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: WEATHER ALERTS
          ===================================================================== */}
      {activeTab === 'weather' && (
        <div className="split-layout-grid">
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 10px 0' }}>
              Chandigarh Live Weather
            </h3>
            {weatherData && (
              <div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a' }}>{weatherData.temperature_c}°C</div>
                <div style={{ fontSize: '13px', color: '#475569', marginBottom: '10px' }}>{weatherData.condition}</div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  Updated: {weatherData.updated_at || 'Just now'}<br />
                  Humidity: {weatherData.humidity_pct}% • Visibility: {weatherData.visibility_meters}m • Wind: {weatherData.wind_kmh} km/h
                </div>
              </div>
            )}
          </div>

          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 10px 0' }}>
              Active Corridor Advisories ({weatherData?.active_alerts?.length || 0})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {weatherData?.active_alerts?.map((al) => (
                <div key={al.id} style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '10px 12px', borderRadius: '6px' }}>
                  <strong style={{ fontSize: '12px', color: '#92400e' }}>{al.alert_title}</strong>
                  <div style={{ fontSize: '11px', color: '#78350f', marginTop: '2px' }}>{al.advisory_text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: MY REPORTS (Community & User Submissions)
          ===================================================================== */}
      {activeTab === 'my_reports' && (
        <div className="saas-card" style={{ padding: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                My Reports & Community Incident Feed ({hazardsList.length})
              </h3>
              <span style={{ fontSize: '11px', color: '#64748B' }}>Verified hazard reports submitted by Chandigarh residents</span>
            </div>
            <button
              onClick={() => handleTabSwitch('hazards')}
              style={{
                background: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              + Report New Hazard
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {hazardsList.map((h) => (
              <div
                key={h.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{
                      fontSize: '10px',
                      background: h.severity === 'Critical' ? '#FEE2E2' : '#FEF3C7',
                      color: h.severity === 'Critical' ? '#DC2626' : '#D97706',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontWeight: 700
                    }}>
                      {h.category}
                    </span>
                    <strong style={{ fontSize: '13px', color: '#17243A' }}>{h.title}</strong>
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '3px' }}>
                    {h.location_name} • Status: <span style={{
                      fontWeight: 700,
                      color: h.status === 'Resolved' ? '#059669' : '#2563EB'
                    }}>{h.status}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    background: '#EFF6FF',
                    color: '#2563EB',
                    padding: '3px 8px',
                    borderRadius: '6px'
                  }}>
                    👍 {h.upvotes || 0}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 7: NEARBY ROAD HAZARDS (Interactive Local Map & Feed)
          ===================================================================== */}
      {activeTab === 'nearby' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="saas-card" style={{ padding: '20px' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#17243A', margin: '0 0 12px 0' }}>
              Nearby Road Hazards Across Chandigarh
            </h3>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '0 0 16px 0' }}>
              Live map of reported potholes, signal faults, and waterlogged road corridors within Chandigarh.
            </p>
            <SafeRoutesMap
              height="400px"
              center={[30.7333, 76.7794]}
              zoom={13}
              markers={hazardsList.map((h) => ({
                lat: h.latitude || 30.7333,
                lng: h.longitude || 76.7794,
                title: h.title,
                type: h.status === 'Resolved' ? 'resolved' : 'hazard',
                badge: h.category,
                description: `${h.location_name} • Status: ${h.status}`
              }))}
            />
          </div>

          <div className="saas-card" style={{ padding: '20px' }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#17243A', margin: '0 0 14px 0' }}>
              Active Hazard Reports
            </h4>
            <div className="kpi-grid">
              {hazardsList.filter((h) => h.status !== 'Resolved').slice(0, 6).map((h) => (
                <div key={h.id} style={{ padding: '12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '10px', fontWeight: 700, color: '#D97706', background: '#FEF3C7', padding: '1px 6px', borderRadius: '4px' }}>
                      {h.category}
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>👍 {h.upvotes || 0}</span>
                  </div>
                  <strong style={{ fontSize: '12px', color: '#17243A', display: 'block', marginTop: '4px' }}>{h.title}</strong>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>{h.location_name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 8: EMERGENCY HELPLINE DIRECTORY
          ===================================================================== */}
      {activeTab === 'helplines' && (
        <div className="saas-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#17243A', margin: '0 0 6px 0' }}>
            Emergency Helpline Directory – Chandigarh
          </h3>
          <p style={{ fontSize: '12px', color: '#64748B', margin: '0 0 20px 0' }}>
            Official 24/7 direct toll-free emergency response and civic grievance hotlines.
          </p>

          <div className="kpi-grid-6">
            {[
              { number: '112', title: 'National Emergency', desc: 'Unified Police, Fire & Medical Trauma', color: '#DC2626', bg: '#FEE2E2' },
              { number: '108', title: 'Ambulance & EMS', desc: 'Direct Ambulance Dispatch to PGIMER/GMCH', color: '#2563EB', bg: '#EFF6FF' },
              { number: '1073', title: 'Traffic Police Helpline', desc: 'Chandigarh Traffic Police Control Room', color: '#D97706', bg: '#FFFBEB' },
              { number: '101', title: 'Fire & Rescue Services', desc: 'Chandigarh Fire Department', color: '#DC2626', bg: '#FEE2E2' },
              { number: '1091', title: 'Women Helpline', desc: 'Chandigarh Women Safety Assistance', color: '#7C3AED', bg: '#F5F3FF' },
              { number: '1800-180-2022', title: 'MCC Grievance Cell', desc: 'Municipal Corporation Road Repairs', color: '#059669', bg: '#ECFDF5' }
            ].map((item) => (
              <div
                key={item.number}
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 900, color: item.color }}>{item.number}</span>
                    <span style={{ fontSize: '10px', fontWeight: 700, background: item.bg, color: item.color, padding: '2px 8px', borderRadius: '4px' }}>
                      24/7 TOLL FREE
                    </span>
                  </div>
                  <strong style={{ fontSize: '13px', color: '#17243A', display: 'block', marginTop: '6px' }}>{item.title}</strong>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>{item.desc}</div>
                </div>

                <a
                  href={`tel:${item.number}`}
                  style={{
                    display: 'inline-block',
                    marginTop: '14px',
                    textAlign: 'center',
                    padding: '7px 12px',
                    borderRadius: '6px',
                    background: item.color,
                    color: '#FFFFFF',
                    textDecoration: 'none',
                    fontWeight: 700,
                    fontSize: '11px'
                  }}
                >
                  Call Now 📞
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
