import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers,
  BarChart3,
  AlertTriangle,
  FileCheck,
  Flame,
  Wrench,
  DollarSign,
  CloudSun,
  Sparkles,
  CheckCircle2,
  Clock,
  Send,
  Building2,
  TrendingUp,
  MapPin,
  RefreshCw,
  Search,
  Filter,
  Check,
  X,
  ExternalLink,
  Plus,
  Menu,
  Truck,
  Phone,
  Navigation,
  Hospital,
  AlertCircle
} from 'lucide-react';
import SafeRoutesMap from './SafeRoutesMap';
import {
  authorityApi,
  hazardApi,
  complaintApi,
  emergencyApi,
  budgetApi,
  weatherApi
} from '../services/platformApi';
import { authService } from '../services/authService';
import { wsService } from '../services/websocketService';

// SafeRoutes Analytics Sub-components
import HeaderActionBar from './HeaderActionBar';
import StatCards from './StatCards';
import ChartsSection from './ChartsSection';
import SafetyInsightsSection from './SafetyInsightsSection';
import BlackspotsSection from './BlackspotsSection';
import AccidentTable from './AccidentTable';
import DataQualitySection from './DataQualitySection';

const CHANDIGARH_HOSPITALS = [
  { name: 'PGIMER Advanced Trauma Centre', lat: 30.7650, lng: 76.7750, sector: 'Sector 12', type: 'Level-1 Apex Trauma' },
  { name: 'GMCH Hospital Sector 32', lat: 30.7100, lng: 76.7750, sector: 'Sector 32', type: 'Tertiary Care' },
  { name: 'GMSH Multi-Specialty Hospital', lat: 30.7480, lng: 76.7780, sector: 'Sector 16', type: 'Civil Hospital' }
];

export default function AuthorityPortal({
  currentUser,
  authorityView = 'overview', // Controlled by sidebar
  onSelectView,
  // SafeRoutes Analytics Props
  availableDatasets,
  selectedDatasetId,
  onSelectDataset,
  severityFilter,
  onSeverityFilterChange,
  onResetFilters,
  onExportCSV,
  filteredAccidents,
  accidents,
  dataSource,
  onInitiateValidation,
  onResetSample,
  overviewStats,
  monthlyData,
  dayOfWeekData,
  weatherChartData,
  severityData,
  safetyInsights,
  processedDataset,
  onToggleRecordExclusion,
  onBatchExcludeInvalid,
  onBatchRestoreAll,
  onBatchIncludeOnlyValid,
  onOpenMobileMenu
}) {
  const [masterStats, setMasterStats] = useState(null);
  const [hazards, setHazards] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [activeEmergencies, setActiveEmergencies] = useState([]);
  const [emergencyHistory, setEmergencyHistory] = useState([]);
  const [budgetData, setBudgetData] = useState(null);
  const [weatherAlerts, setWeatherAlerts] = useState([]);
  const [currentWeather, setCurrentWeather] = useState(null);

  // Integrated Emergency Dispatch & Ambulance CAD State
  const [selectedEmergency, setSelectedEmergency] = useState(null);
  const [assignedVehicle, setAssignedVehicle] = useState('CHD-EMS-108-ALPHA');
  const [destHospital, setDestHospital] = useState('PGIMER Advanced Trauma Centre');
  const [paramedicNotes, setParamedicNotes] = useState('');
  const [emergencyUpdating, setEmergencyUpdating] = useState(false);

  const [loading, setLoading] = useState(true);
  const [statusNotification, setStatusNotification] = useState('');

  // Filters & search
  const [hazardFilter, setHazardFilter] = useState('All');
  const [complaintFilter, setComplaintFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Forms
  const [showRepairModal, setShowRepairModal] = useState(false);
  const [newRepair, setNewRepair] = useState({
    project_title: '',
    department: 'Municipal Corporation (MCC)',
    location_name: '',
    estimated_cost: 250000,
    priority_level: 'High'
  });

  const [newAlert, setNewAlert] = useState({
    alert_title: '',
    severity: 'High',
    condition_type: 'Fog',
    affected_corridors: 'Madhya Marg, Dakshin Marg',
    advisory_text: ''
  });

  // Fetch all authoritative data
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const [masterRes, hazardsRes, complaintsRes, emergRes, histRes, budgetRes, alertsRes, weatherRes] = await Promise.allSettled([
        authorityApi.getMasterStats(),
        hazardApi.getHazards({ limit: 50 }),
        complaintApi.getComplaints({ limit: 50 }),
        emergencyApi.getActiveEmergencies(),
        emergencyApi.getEmergencyHistory(25),
        budgetApi.getOverview(),
        weatherApi.getAlerts(false),
        weatherApi.getCurrent()
      ]);

      if (masterRes.status === 'fulfilled') setMasterStats(masterRes.value);
      if (hazardsRes.status === 'fulfilled') setHazards(hazardsRes.value.items || hazardsRes.value || []);
      if (complaintsRes.status === 'fulfilled') setComplaints(complaintsRes.value.items || complaintsRes.value || []);
      if (emergRes.status === 'fulfilled') {
        const list = emergRes.value || [];
        setActiveEmergencies(list);
        setSelectedEmergency((prev) => {
          if (!prev && list.length > 0) return list[0];
          if (prev) {
            const found = list.find((item) => item.id === prev.id);
            return found || (list.length > 0 ? list[0] : null);
          }
          return null;
        });
      }
      if (histRes.status === 'fulfilled') setEmergencyHistory(histRes.value || []);
      if (budgetRes.status === 'fulfilled') setBudgetData(budgetRes.value);
      if (alertsRes.status === 'fulfilled') setWeatherAlerts(alertsRes.value || []);
      if (weatherRes.status === 'fulfilled') setCurrentWeather(weatherRes.value);
    } catch (e) {
      console.warn('Authority data fetch warning:', e);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    // Subscribe to live WebSocket events
    const unsubSos = wsService.subscribe('new_sos', (data) => {
      setStatusNotification(`🚨 New Emergency SOS Triggered: ${data.emergency_uid} @ ${data.location_name}`);
      loadData(true);
    });

    const unsubSosUpdate = wsService.subscribe('emergency_status_update', (data) => {
      setStatusNotification(`EMS Update: ${data.emergency_uid} is now "${data.status}"`);
      loadData(true);
    });

    const unsubHazard = wsService.subscribe('new_hazard', (data) => {
      setStatusNotification(`⚠️ New Road Hazard Reported: ${data.title} @ ${data.location_name}`);
      loadData(true);
    });

    const unsubHazardUpdate = wsService.subscribe('hazard_status_update', (data) => {
      loadData(true);
    });

    const unsubComplaint = wsService.subscribe('new_complaint', (data) => {
      setStatusNotification(`📋 New Complaint Registered: ${data.tracking_id} - ${data.title}`);
      loadData(true);
    });

    const unsubComplaintUpdate = wsService.subscribe('complaint_status_update', (data) => {
      loadData(true);
    });

    const unsubRepair = wsService.subscribe('repair_status_update', (data) => {
      loadData(true);
    });

    const unsubWeather = wsService.subscribe('new_weather_alert', (data) => {
      loadData(true);
    });

    return () => {
      unsubSos();
      unsubSosUpdate();
      unsubHazard();
      unsubHazardUpdate();
      unsubComplaint();
      unsubComplaintUpdate();
      unsubRepair();
      unsubWeather();
    };
  }, [loadData]);

  // Status Actions
  const handleUpdateHazard = async (id, status, dept = 'Municipal Corporation (MCC)') => {
    if (!authService.isAuthenticated()) {
      alert('Authentication required: Please sign in with a Traffic Authority account to resolve or update road hazards.');
      return;
    }
    if (currentUser?.role && currentUser.role !== 'authority') {
      alert(`Permission denied: Current account role '${currentUser.role}' does not have Traffic Authority authorization. Please switch to an authority account.`);
      return;
    }
    try {
      await hazardApi.updateStatus(id, {
        status,
        assigned_department: dept,
        resolution_notes: `Inspected and marked '${status}' by Traffic Authority Taskforce.`
      });
      setStatusNotification(`Hazard #${id} updated to '${status}'.`);
      loadData(true);
    } catch (err) {
      alert(`Error updating hazard: ${err.message}`);
    }
  };

  const handleUpdateEmergencyStatus = async (emergencyId, newStatus) => {
    setEmergencyUpdating(true);
    try {
      const updated = await emergencyApi.updateStatus(emergencyId, {
        status: newStatus,
        vehicle_number: assignedVehicle,
        hospital_destination: destHospital,
        notes: paramedicNotes || `Emergency status transitioned to '${newStatus}' by Traffic Authority Operations.`
      });
      setStatusNotification(`Emergency ${updated.emergency_uid} updated to "${newStatus}"!`);
      setParamedicNotes('');
      await loadData(true);
      if (newStatus === 'Completed') {
        setSelectedEmergency(null);
      } else {
        setSelectedEmergency(updated);
      }
    } catch (err) {
      alert(`Emergency status update error: ${err.message}`);
    } finally {
      setEmergencyUpdating(false);
    }
  };

  const handleUpdateComplaint = async (id, status, remarks = '') => {
    try {
      await complaintApi.updateStatus(id, {
        status,
        authority_remarks: remarks || `Status updated to '${status}' by Municipal Authority.`
      });
      setStatusNotification(`Complaint #${id} updated to '${status}'.`);
      loadData(true);
    } catch (err) {
      alert(`Error updating complaint: ${err.message}`);
    }
  };

  const handleBroadcastAlert = async (e) => {
    e.preventDefault();
    try {
      const corridors = newAlert.affected_corridors.split(',').map((c) => c.trim()).filter(Boolean);
      await weatherApi.createAlert({
        alert_title: newAlert.alert_title,
        severity: newAlert.severity,
        condition_type: newAlert.condition_type,
        affected_corridors: corridors,
        advisory_text: newAlert.advisory_text
      });
      setStatusNotification(`Weather advisory '${newAlert.alert_title}' broadcasted to Chandigarh road grid!`);
      setNewAlert({
        alert_title: '',
        severity: 'High',
        condition_type: 'Fog',
        affected_corridors: 'Madhya Marg, Dakshin Marg',
        advisory_text: ''
      });
      loadData(true);
    } catch (err) {
      alert(`Broadcast failed: ${err.message}`);
    }
  };

  const handleCreateRepair = async (e) => {
    e.preventDefault();
    try {
      await budgetApi.createRepairProject(newRepair);
      setStatusNotification(`Road repair project '${newRepair.project_title}' registered!`);
      setShowRepairModal(false);
      setNewRepair({
        project_title: '',
        department: 'Municipal Corporation (MCC)',
        location_name: '',
        estimated_cost: 250000,
        priority_level: 'High'
      });
      loadData(true);
    } catch (err) {
      alert(`Failed to create repair project: ${err.message}`);
    }
  };

  // Dynamic Time-Based Greeting
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const adminName = currentUser?.full_name?.split(' ')[0] || 'Admin';

  // Map Pins
  const hazardPins = hazards
    .filter((h) => h.latitude && h.longitude && h.status !== 'Resolved')
    .map((h) => ({
      lat: h.latitude,
      lng: h.longitude,
      title: h.title,
      type: 'hazard',
      badge: h.category,
      description: `${h.location_name} • Status: ${h.status} (${h.upvotes || 0} upvotes)`
    }));

  const resolvedPins = hazards
    .filter((h) => h.latitude && h.longitude && h.status === 'Resolved')
    .map((h) => ({
      lat: h.latitude,
      lng: h.longitude,
      title: `Resolved: ${h.title}`,
      type: 'resolved',
      badge: 'Resolved',
      description: `${h.location_name} • Work Completed`
    }));

  const emergencyPins = activeEmergencies.map((em) => ({
    lat: em.latitude,
    lng: em.longitude,
    title: `SOS: ${em.emergency_uid}`,
    type: 'emergency',
    badge: em.severity,
    description: `${em.emergency_type} @ ${em.location_name} (Status: ${em.status})`
  }));

  const blackspotPins = [
    { lat: 30.7061, lng: 76.7905, title: 'Tribune Chowk', type: 'blackspot', badge: 'High Fatality', description: 'Highest collision density intersection' },
    { lat: 30.7022, lng: 76.7928, title: 'Hallomajra Light Point', type: 'blackspot', badge: 'Pedestrian Risk', description: 'Frequent merging collisions' },
    { lat: 30.7225, lng: 76.7682, title: 'Piccadilly Chowk (Sector 34/35)', type: 'blackspot', badge: 'Roundabout Crash Site', description: 'High collision index roundabout' }
  ];

  const hospitalPins = [
    { lat: 30.7650, lng: 76.7750, title: 'PGIMER Advanced Trauma Centre', type: 'hospital', badge: 'Apex Trauma', description: 'Sector 12, Chandigarh • Level-1 Facility' },
    { lat: 30.7100, lng: 76.7750, title: 'GMCH Hospital Sector 32', type: 'hospital', badge: 'Tertiary Care', description: 'Sector 32, Chandigarh • Emergency Unit' },
    { lat: 30.7480, lng: 76.7780, title: 'GMSH Multi-Specialty Hospital', type: 'hospital', badge: 'Civil Hospital', description: 'Sector 16, Chandigarh • Trauma Unit' }
  ];

  const allMapPins = [...blackspotPins, ...hazardPins, ...emergencyPins, ...hospitalPins, ...resolvedPins];

  const selectedHospitalObj = CHANDIGARH_HOSPITALS.find((h) => h.name === destHospital) || CHANDIGARH_HOSPITALS[0];
  const dispatchRoute = selectedEmergency
    ? [
        {
          coordinates: [
            [selectedEmergency.latitude, selectedEmergency.longitude],
            [30.7350, 76.7800],
            [selectedHospitalObj.lat, selectedHospitalObj.lng]
          ],
          color: '#0284c7',
          weight: 5,
          label: `Emergency Corridor to ${selectedHospitalObj.name}`
        }
      ]
    : [];

  return (
    <div className="dashboard-container" style={{ background: '#f8fafc', minHeight: '100vh' }}>
      {/* Top Header / View Breadcrumb */}
      <div style={{
        background: '#ffffff',
        padding: '16px 20px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        marginBottom: '20px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {onOpenMobileMenu && (
            <button
              onClick={onOpenMobileMenu}
              className="mobile-menu-btn"
              title="Open Navigation"
              aria-label="Open Navigation"
            >
              <Menu size={18} />
            </button>
          )}
          <div style={{
            background: '#eff6ff',
            color: '#2563eb',
            padding: '8px',
            borderRadius: '6px'
          }}>
            <Building2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Traffic Authority Administration
            </div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              {authorityView === 'overview' && 'Operations Command & Safety Overview'}
              {authorityView === 'analytics' && 'Accident Analytics & Decision Support'}
              {authorityView === 'hazards' && 'Citizen Road Hazard Reports'}
              {authorityView === 'complaints' && 'Municipal Grievances & Resolution Desk'}
              {authorityView === 'emergency' && 'City-Wide Emergency SOS Dispatch'}
              {authorityView === 'budget' && 'Infrastructure Budget & Repair Projects'}
              {authorityView === 'weather' && 'Weather Risk Advisories & Speed Broadcasts'}
              {authorityView === 'ai_insights' && 'AI Road Safety & Maintenance Priority Engine'}
            </h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => loadData(false)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#334155',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Toast Notification */}
      {statusNotification && (
        <div style={{
          background: '#ffffff',
          borderLeft: '4px solid #2563eb',
          padding: '12px 16px',
          borderRadius: '4px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
          marginBottom: '18px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '13px',
          color: '#1e293b',
          fontWeight: 500,
          border: '1px solid #e2e8f0'
        }}>
          <span>{statusNotification}</span>
          <button
            onClick={() => setStatusNotification('')}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* =====================================================================
          VIEW 1: OVERVIEW (Command Centre Dashboard)
          Main dashboard displays:
          - Dynamic Header: "Good afternoon, Admin"
          - 6 KPI cards: Total accidents, Pending hazards, Active SOS, Active complaints, Resolved complaints, Budget utilization
          - Large interactive operations map
          - Critical alerts panel
          - Pending verification list
          - Recent activity feed
          - Road repair progress section
          ===================================================================== */}
      {authorityView === 'overview' && (
        <div>
          {/* Dashboard Header */}
          <div style={{ marginBottom: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '3px 9px',
                    borderRadius: '20px',
                    background: '#ECFDF5',
                    color: '#059669',
                    fontSize: '11px',
                    fontWeight: 700
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#059669' }} className="beacon-dot"></span>
                    Command Grid Live
                  </span>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>
                    • Chandigarh Safety Command Centre
                  </span>
                </div>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#17243A', margin: 0, letterSpacing: '-0.02em' }}>
                  {getGreeting()}, {adminName}
                </h1>
                <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 0 0' }}>
                  Here's what's happening across Chandigarh today.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => onSelectView('map')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    background: '#2563EB',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <MapPin size={14} /> Live GIS Map
                </button>
              </div>
            </div>
          </div>

          {/* 6 Minimal SaaS KPI Cards */}
          <div className="kpi-grid-6">
            {/* 1. Total Accidents */}
            <div className="saas-card" style={{ padding: '16px 18px', cursor: 'pointer' }} onClick={() => onSelectView('analytics')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Total Accidents
                </span>
                <span style={{ background: '#EFF6FF', color: '#2563EB', padding: '4px', borderRadius: '6px' }}>
                  <TrendingUp size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                {masterStats?.total_accidents ?? overviewStats.totalAccidents}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#FEE2E2', color: '#DC2626', padding: '2px 6px', borderRadius: '4px' }}>
                  {masterStats?.total_fatalities ?? overviewStats.totalFatalities} Fatalities
                </span>
                <span style={{ fontSize: '11px', color: '#64748B' }}>
                  {overviewStats.totalInjuries || 0} Injuries
                </span>
              </div>
            </div>

            {/* 2. Pending Hazards */}
            <div className="saas-card" style={{ padding: '16px 18px', cursor: 'pointer' }} onClick={() => onSelectView('hazards')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Pending Hazards
                </span>
                <span style={{ background: '#FFFBEB', color: '#D97706', padding: '4px', borderRadius: '6px' }}>
                  <AlertTriangle size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#D97706', marginTop: '6px', lineHeight: 1.1 }}>
                {masterStats?.pending_hazards ?? hazards.filter((h) => h.status === 'Pending').length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#FEF3C7', color: '#92400E', padding: '2px 6px', borderRadius: '4px' }}>
                  Awaiting Verification
                </span>
              </div>
            </div>

            {/* 3. Active SOS */}
            <div
              className="saas-card"
              style={{
                padding: '16px 18px',
                cursor: 'pointer',
                borderColor: activeEmergencies.length > 0 ? '#FECACA' : '#E2E8F0',
                background: activeEmergencies.length > 0 ? '#FFF5F5' : '#FFFFFF'
              }}
              onClick={() => onSelectView('emergency')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: activeEmergencies.length > 0 ? '#DC2626' : '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Active SOS
                </span>
                <span style={{ background: '#FEE2E2', color: '#DC2626', padding: '4px', borderRadius: '6px' }}>
                  <Flame size={14} className={activeEmergencies.length > 0 ? 'beacon-dot' : ''} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: activeEmergencies.length > 0 ? '#DC2626' : '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                {activeEmergencies.length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#F1F5F9', color: '#475569', padding: '2px 6px', borderRadius: '4px' }}>
                  Avg Response: 6.8m
                </span>
              </div>
            </div>

            {/* 4. Active Complaints */}
            <div className="saas-card" style={{ padding: '16px 18px', cursor: 'pointer' }} onClick={() => onSelectView('complaints')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Active Complaints
                </span>
                <span style={{ background: '#EFF6FF', color: '#2563EB', padding: '4px', borderRadius: '6px' }}>
                  <FileCheck size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#2563EB', marginTop: '6px', lineHeight: 1.1 }}>
                {masterStats?.active_complaints ?? complaints.filter((c) => c.status !== 'Resolved').length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#DBEAFE', color: '#1E40AF', padding: '2px 6px', borderRadius: '4px' }}>
                  Requires Action
                </span>
              </div>
            </div>

            {/* 5. Resolved Complaints */}
            <div className="saas-card" style={{ padding: '16px 18px', cursor: 'pointer' }} onClick={() => onSelectView('complaints')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Resolved Complaints
                </span>
                <span style={{ background: '#ECFDF5', color: '#059669', padding: '4px', borderRadius: '6px' }}>
                  <CheckCircle2 size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#059669', marginTop: '6px', lineHeight: 1.1 }}>
                {complaints.filter((c) => c.status === 'Resolved').length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#D1FAE5', color: '#065F46', padding: '2px 6px', borderRadius: '4px' }}>
                  {complaints.length > 0 ? Math.round((complaints.filter((c) => c.status === 'Resolved').length / complaints.length) * 100) : 100}% Rate
                </span>
              </div>
            </div>

            {/* 6. Budget Utilization */}
            <div className="saas-card" style={{ padding: '16px 18px', cursor: 'pointer' }} onClick={() => onSelectView('budget')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Budget Utilization
                </span>
                <span style={{ background: '#F1F5F9', color: '#17243A', padding: '4px', borderRadius: '6px' }}>
                  <DollarSign size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                {budgetData?.utilization_rate_pct ?? 63.4}%
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#F1F5F9', color: '#059669', padding: '2px 6px', borderRadius: '4px' }}>
                  ₹{((budgetData?.total_budget_spent || 49450000) / 10000000).toFixed(2)} Cr Spent
                </span>
              </div>
            </div>
          </div>

          {/* Large Interactive Chandigarh Operations Map */}
          <div className="saas-card" style={{ padding: '18px', marginBottom: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 style={{ fontSize: '0.98rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                  Chandigarh Interactive Operations & Incident Map
                </h2>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                  Real-time spatial correlation across blackspots, hazard reports, live SOS beacons, and hospital corridors.
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={() => onSelectView('map')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2563EB',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  Expand Full Screen GIS <ExternalLink size={12} />
                </button>
              </div>
            </div>

            <SafeRoutesMap
              height="420px"
              center={[30.7333, 76.7794]}
              zoom={12}
              markers={allMapPins}
            />
          </div>

          {/* 4-Section Command Centre Grid: Critical Alerts, Pending Verification, Activity Feed, Repair Progress */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
            {/* 1. Critical Alerts Panel */}
            <div className="saas-card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ background: '#FEE2E2', color: '#DC2626', padding: '6px', borderRadius: '6px' }}>
                    <Flame size={16} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                      Critical Alerts & Corridor Hazards
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>Real-time meteorological & traffic advisories</span>
                  </div>
                </div>
                <button
                  onClick={() => onSelectView('weather')}
                  style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Advisories →
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {activeEmergencies.length > 0 && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '8px',
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#DC2626' }} className="beacon-dot"></span>
                        <strong style={{ fontSize: '12px', color: '#DC2626' }}>
                          {activeEmergencies.length} Active Emergency SOS Dispatch In Progress
                        </strong>
                      </div>
                      <div style={{ fontSize: '11px', color: '#7F1D1D', marginTop: '2px' }}>
                        Nearest unit dispatched to {activeEmergencies[0]?.location_name || 'Chandigarh Road'}
                      </div>
                    </div>
                    <button
                      onClick={() => onSelectView('emergency')}
                      style={{
                        background: '#DC2626',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Track Dispatch
                    </button>
                  </div>
                )}

                {/* Weather Warning Card */}
                {currentWeather && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '8px',
                    background: currentWeather.overall_road_risk.includes('High') ? '#FFFBEB' : '#F8FAFC',
                    border: '1px solid #E2E8F0'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#17243A' }}>
                        ☁️ {currentWeather.city} • {currentWeather.temperature_c}°C ({currentWeather.condition})
                      </span>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '4px',
                        background: currentWeather.overall_road_risk.includes('High') ? '#FEE2E2' : '#EFF6FF',
                        color: currentWeather.overall_road_risk.includes('High') ? '#DC2626' : '#2563EB'
                      }}>
                        {currentWeather.overall_road_risk}
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
                      Visibility: {currentWeather.visibility_meters}m • High-risk Corridors: Madhya Marg, Dakshin Marg
                    </div>
                  </div>
                )}

                {/* Corridor Alerts from DB */}
                {weatherAlerts.slice(0, 2).map((alert) => (
                  <div key={alert.id} style={{ padding: '10px 12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '12px', color: '#17243A' }}>{alert.alert_title}</strong>
                      <span style={{ fontSize: '10px', fontWeight: 700, color: '#D97706', background: '#FEF3C7', padding: '1px 6px', borderRadius: '4px' }}>
                        {alert.severity}
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                      {alert.advisory_text}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Pending Verification List */}
            <div className="saas-card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ background: '#FFFBEB', color: '#D97706', padding: '6px', borderRadius: '6px' }}>
                    <AlertTriangle size={16} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                      Pending Hazard Verifications ({hazards.filter((h) => h.status === 'Pending').length})
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>Citizen reports awaiting taskforce review</span>
                  </div>
                </div>
                <button
                  onClick={() => onSelectView('hazards')}
                  style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                >
                  All Hazards →
                </button>
              </div>

              {hazards.filter((h) => h.status === 'Pending').length === 0 ? (
                <div style={{ padding: '28px 12px', textAlign: 'center', color: '#059669', fontSize: '12px', fontWeight: 600 }}>
                  ✓ All submitted hazards have been verified and processed!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {hazards
                    .filter((h) => h.status === 'Pending')
                    .slice(0, 4)
                    .map((h) => (
                      <div
                        key={h.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px'
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: h.severity === 'Critical' ? '#FEE2E2' : '#FEF3C7',
                              color: h.severity === 'Critical' ? '#DC2626' : '#D97706'
                            }}>
                              {h.category}
                            </span>
                            <strong style={{ fontSize: '12px', color: '#17243A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {h.title}
                            </strong>
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                            {h.location_name} • 👍 {h.upvotes || 0} citizen votes
                          </div>
                        </div>

                        <button
                          onClick={() => handleUpdateHazard(h.id, 'Verified')}
                          style={{
                            background: '#2563EB',
                            color: '#FFFFFF',
                            border: 'none',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Verify & Dispatch
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* 3. Recent Activity Feed */}
            <div className="saas-card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ background: '#EFF6FF', color: '#2563EB', padding: '6px', borderRadius: '6px' }}>
                    <Layers size={16} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                      Live Activity & Incident Feed
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>Unified audit stream across departments</span>
                  </div>
                </div>
                <span style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>
                  ● Streaming
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {complaints.slice(0, 3).map((comp) => (
                  <div key={comp.id} style={{ padding: '9px 12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#2563EB' }}>{comp.tracking_id}</span>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: comp.status === 'Resolved' ? '#DCFCE7' : '#FEF3C7',
                        color: comp.status === 'Resolved' ? '#166534' : '#D97706'
                      }}>
                        {comp.status}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#17243A', fontWeight: 600, marginTop: '2px' }}>
                      {comp.title}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '1px' }}>
                      {comp.location_name} • {comp.category}
                    </div>
                  </div>
                ))}

                {emergencyHistory.slice(0, 2).map((em) => (
                  <div key={em.id} style={{ padding: '9px 12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#DC2626' }}>{em.emergency_uid}</span>
                      <span style={{ fontSize: '10px', fontWeight: 700, background: '#DCFCE7', color: '#166534', padding: '1px 6px', borderRadius: '4px' }}>
                        Completed Transfer
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#17243A', fontWeight: 600, marginTop: '2px' }}>
                      {em.emergency_type} @ {em.location_name}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '1px' }}>
                      Paramedic unit resolved incident safely.
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Road Repair Progress Section */}
            <div className="saas-card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ background: '#F1F5F9', color: '#17243A', padding: '6px', borderRadius: '6px' }}>
                    <Wrench size={16} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#17243A', margin: 0 }}>
                      Road Repair & Patchwork Progress
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>MCC & PWD active infrastructure works</span>
                  </div>
                </div>
                <button
                  onClick={() => onSelectView('budget')}
                  style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Budget Desk →
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {budgetData?.active_repair_projects?.slice(0, 4).map((repair) => (
                  <div key={repair.id} style={{ padding: '10px 12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '12px', color: '#17243A' }}>{repair.project_title}</strong>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: repair.status === 'Completed' ? '#DCFCE7' : '#DBEAFE',
                        color: repair.status === 'Completed' ? '#166534' : '#1E40AF'
                      }}>
                        {repair.status}
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                      {repair.location_name} • Contractor: {repair.contractor_name || 'MCC Civil Div'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#17243A', fontWeight: 600, marginTop: '6px' }}>
                      <span>Spent: ₹{(repair.actual_cost || 0).toLocaleString()}</span>
                      <span style={{ color: '#64748B' }}>Est: ₹{(repair.estimated_cost || 0).toLocaleString()}</span>
                    </div>
                    {/* Progress Bar */}
                    <div style={{ width: '100%', height: '5px', background: '#E2E8F0', borderRadius: '3px', marginTop: '4px', overflow: 'hidden' }}>
                      <div style={{
                        width: repair.status === 'Completed' ? '100%' : '65%',
                        height: '100%',
                        background: repair.status === 'Completed' ? '#059669' : '#2563EB',
                        borderRadius: '3px'
                      }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW: LIVE OPERATIONS MAP (Dedicated Full-Page GIS View)
          ===================================================================== */}
      {authorityView === 'map' && (
        <div className="saas-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#17243A', margin: 0 }}>
                Chandigarh City-Wide Live GIS Operations Grid
              </h2>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                Full-screen spatial monitoring across collision blackspots, open hazards, active emergency SOS, and hospital routes.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                background: '#FEE2E2',
                color: '#DC2626',
                padding: '4px 10px',
                borderRadius: '6px'
              }}>
                {activeEmergencies.length} Active SOS
              </span>
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                background: '#FFFBEB',
                color: '#D97706',
                padding: '4px 10px',
                borderRadius: '6px'
              }}>
                {hazards.filter((h) => h.status !== 'Resolved').length} Active Hazards
              </span>
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                background: '#ECFDF5',
                color: '#059669',
                padding: '4px 10px',
                borderRadius: '6px'
              }}>
                {hazards.filter((h) => h.status === 'Resolved').length} Resolved
              </span>
            </div>
          </div>

          <SafeRoutesMap
            height="620px"
            center={[30.7333, 76.7794]}
            zoom={12}
            markers={allMapPins}
          />
        </div>
      )}

      {/* =====================================================================
          VIEW 2: ACCIDENT ANALYTICS (SafeRoutes 1.0 Preserved Engine)
          ===================================================================== */}
      {authorityView === 'analytics' && (
        <div>
          <HeaderActionBar
            availableDatasets={availableDatasets}
            selectedDatasetId={selectedDatasetId}
            onSelectDataset={onSelectDataset}
            severityFilter={severityFilter}
            onSeverityFilterChange={onSeverityFilterChange}
            onResetFilters={onResetFilters}
            onExportCSV={onExportCSV}
            onOpenMobileMenu={onOpenMobileMenu}
            filteredCount={filteredAccidents.length}
            totalCount={accidents.length}
            currentSource={dataSource}
            onInitiateValidation={onInitiateValidation}
            onResetSample={onResetSample}
          />

          <main className="dashboard-content" style={{ marginTop: '16px' }}>
            <StatCards stats={overviewStats} />

            <ChartsSection
              monthlyData={monthlyData}
              dayOfWeekData={dayOfWeekData}
              weatherData={weatherChartData}
              severityData={severityData}
            />

            <SafetyInsightsSection
              insights={safetyInsights}
              datasetId={selectedDatasetId}
              severityFilter={severityFilter}
            />

            <BlackspotsSection accidents={filteredAccidents} />

            <AccidentTable records={filteredAccidents} />

            <DataQualitySection
              qualityReport={processedDataset}
              onToggleRecordExclusion={onToggleRecordExclusion}
              onBatchExcludeInvalid={onBatchExcludeInvalid}
              onBatchRestoreAll={onBatchRestoreAll}
              onBatchIncludeOnlyValid={onBatchIncludeOnlyValid}
              currentSource={dataSource}
            />
          </main>
        </div>
      )}

      {/* =====================================================================
          VIEW 3: HAZARD REPORTS
          ===================================================================== */}
      {authorityView === 'hazards' && (
        <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '9px' }} />
                <input
                  type="text"
                  placeholder="Search hazard or sector..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ padding: '7px 10px 7px 30px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <select
                value={hazardFilter}
                onChange={(e) => setHazardFilter(e.target.value)}
                style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Verified">Verified</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Showing {hazards.filter((h) => (hazardFilter === 'All' || h.status === hazardFilter)).length} reports
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569', background: '#f8fafc' }}>
                  <th style={{ padding: '8px 12px' }}>UID</th>
                  <th style={{ padding: '8px 12px' }}>Category</th>
                  <th style={{ padding: '8px 12px' }}>Title & Description</th>
                  <th style={{ padding: '8px 12px' }}>Location</th>
                  <th style={{ padding: '8px 12px' }}>Severity</th>
                  <th style={{ padding: '8px 12px' }}>Upvotes</th>
                  <th style={{ padding: '8px 12px' }}>Status</th>
                  <th style={{ padding: '8px 12px' }}>Department</th>
                  <th style={{ padding: '8px 12px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {hazards
                  .filter((h) => {
                    const matchF = hazardFilter === 'All' || h.status === hazardFilter;
                    const matchQ = !searchQuery || h.title.toLowerCase().includes(searchQuery.toLowerCase()) || h.location_name.toLowerCase().includes(searchQuery.toLowerCase());
                    return matchF && matchQ;
                  })
                  .map((h) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600, color: '#2563eb' }}>{h.report_uid}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                          {h.category}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', maxWidth: '240px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{h.title}</div>
                        {h.description && (
                          <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {h.description}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 12px' }}>{h.location_name}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 700,
                          background: h.severity === 'Critical' ? '#fee2e2' : '#fef3c7',
                          color: h.severity === 'Critical' ? '#dc2626' : '#d97706'
                        }}>
                          {h.severity}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', fontWeight: 700, color: '#2563eb' }}>👍 {h.upvotes || 0}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: h.status === 'Resolved' ? '#dcfce7' : h.status === 'Verified' ? '#dbeafe' : '#fef3c7',
                          color: h.status === 'Resolved' ? '#166534' : h.status === 'Verified' ? '#1e40af' : '#d97706'
                        }}>
                          {h.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#475569' }}>{h.assigned_department || 'Unassigned'}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {h.status === 'Pending' && (
                            <button
                              onClick={() => handleUpdateHazard(h.id, 'Verified')}
                              style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Verify
                            </button>
                          )}
                          {h.status === 'Verified' && (
                            <button
                              onClick={() => handleUpdateHazard(h.id, 'Assigned')}
                              style={{ background: '#7c3aed', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Assign MCC
                            </button>
                          )}
                          {h.status !== 'Resolved' && (
                            <button
                              onClick={() => handleUpdateHazard(h.id, 'Resolved')}
                              style={{ background: '#10b981', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 4: COMPLAINTS DESK
          ===================================================================== */}
      {authorityView === 'complaints' && (
        <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Registered Road Safety Complaints ({complaints.length})
            </h2>
            <select
              value={complaintFilter}
              onChange={(e) => setComplaintFilter(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            >
              <option value="All">All Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569', background: '#f8fafc' }}>
                  <th style={{ padding: '8px 12px' }}>Tracking ID</th>
                  <th style={{ padding: '8px 12px' }}>Title</th>
                  <th style={{ padding: '8px 12px' }}>Category</th>
                  <th style={{ padding: '8px 12px' }}>Location</th>
                  <th style={{ padding: '8px 12px' }}>Priority</th>
                  <th style={{ padding: '8px 12px' }}>Status</th>
                  <th style={{ padding: '8px 12px' }}>Remarks</th>
                  <th style={{ padding: '8px 12px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {complaints
                  .filter((c) => complaintFilter === 'All' || c.status === complaintFilter)
                  .map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 700, color: '#2563eb' }}>{c.tracking_id}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{c.title}</td>
                      <td style={{ padding: '10px 12px' }}>{c.category}</td>
                      <td style={{ padding: '10px 12px' }}>{c.location_name}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 700,
                          background: c.priority === 'High' ? '#fee2e2' : '#fef3c7',
                          color: c.priority === 'High' ? '#dc2626' : '#d97706'
                        }}>
                          {c.priority}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: c.status === 'Resolved' ? '#dcfce7' : '#fef3c7',
                          color: c.status === 'Resolved' ? '#166534' : '#d97706'
                        }}>
                          {c.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#64748b' }}>{c.authority_remarks || 'Inspection queued'}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {c.status !== 'In Progress' && c.status !== 'Resolved' && (
                            <button
                              onClick={() => handleUpdateComplaint(c.id, 'In Progress')}
                              style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Start
                            </button>
                          )}
                          {c.status !== 'Resolved' && (
                            <button
                              onClick={() => handleUpdateComplaint(c.id, 'Resolved')}
                              style={{ background: '#10b981', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 5: EMERGENCY SOS & AMBULANCE DISPATCH MANAGEMENT
          Integrated Command-and-Control Emergency CAD Suite for Traffic Authority
          ===================================================================== */}
      {authorityView === 'emergency' && (
        <div>
          {/* Dispatch KPI Header Cards */}
          <div className="kpi-grid">
            {/* Active SOS Requests */}
            <div
              className="saas-card"
              style={{
                padding: '16px 18px',
                borderColor: activeEmergencies.length > 0 ? '#FECACA' : '#E2E8F0',
                background: activeEmergencies.length > 0 ? '#FFF5F5' : '#FFFFFF'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: activeEmergencies.length > 0 ? '#DC2626' : '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Active SOS Requests
                </span>
                <span style={{ background: '#FEE2E2', color: '#DC2626', padding: '4px', borderRadius: '6px' }}>
                  <Flame size={14} className={activeEmergencies.length > 0 ? 'beacon-dot' : ''} />
                </span>
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: activeEmergencies.length > 0 ? '#DC2626' : '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                {activeEmergencies.length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  background: activeEmergencies.length > 0 ? '#FEE2E2' : '#ECFDF5',
                  color: activeEmergencies.length > 0 ? '#DC2626' : '#059669',
                  padding: '2px 8px',
                  borderRadius: '4px'
                }}>
                  {activeEmergencies.length > 0 ? 'Requires Immediate Dispatch' : 'Zero Pending Distress Calls'}
                </span>
              </div>
            </div>

            {/* Average Response Time */}
            <div className="saas-card" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Average Response Time
                </span>
                <span style={{ background: '#EFF6FF', color: '#2563EB', padding: '4px', borderRadius: '6px' }}>
                  <Clock size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                6.8 min
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#EFF6FF', color: '#2563EB', padding: '2px 8px', borderRadius: '4px' }}>
                  Target &lt; 8.0 min (Gold Standard)
                </span>
              </div>
            </div>

            {/* Active Ambulance Fleet */}
            <div className="saas-card" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Ambulance Fleet Status
                </span>
                <span style={{ background: '#FFFBEB', color: '#D97706', padding: '4px', borderRadius: '6px' }}>
                  <Truck size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#17243A', marginTop: '6px', lineHeight: 1.1 }}>
                4 Units On Duty
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#FEF3C7', color: '#92400E', padding: '2px 8px', borderRadius: '4px' }}>
                  Active Unit: {assignedVehicle}
                </span>
              </div>
            </div>

            {/* Completed Emergency Responses */}
            <div className="saas-card" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Completed Responses
                </span>
                <span style={{ background: '#ECFDF5', color: '#059669', padding: '4px', borderRadius: '6px' }}>
                  <CheckCircle2 size={14} />
                </span>
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#059669', marginTop: '6px', lineHeight: 1.1 }}>
                {emergencyHistory.length}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, background: '#D1FAE5', color: '#065F46', padding: '2px 8px', borderRadius: '4px' }}>
                  100% Patient Transfer Recorded
                </span>
              </div>
            </div>
          </div>

          {/* Main CAD Layout: Incident Queue & Dispatch Controls (Left) + Live GIS Map (Right) */}
          <div className="cad-layout-grid" style={{ marginBottom: '24px' }}>
            {/* Left Column: Incident Queue & Selected Incident Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Active Queue Card */}
              <div className="saas-card" style={{ padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <div>
                    <h3 style={{ fontSize: '0.98rem', fontWeight: 800, color: '#17243A', margin: 0 }}>
                      Active SOS Incident Queue ({activeEmergencies.length})
                    </h3>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>Click ticket to inspect coordinates & dispatch ambulance</span>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#DC2626', background: '#FEE2E2', padding: '2px 8px', borderRadius: '4px' }}>
                    PRIORITY 1
                  </span>
                </div>

                {activeEmergencies.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px 12px', color: '#64748B' }}>
                    <CheckCircle2 size={36} color="#059669" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#17243A' }}>All Corridors Clear</div>
                    <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                      No active emergency SOS signals pending. Standing by for dispatch.
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
                    {activeEmergencies.map((em) => {
                      const isSelected = selectedEmergency?.id === em.id;
                      return (
                        <div
                          key={em.id}
                          onClick={() => setSelectedEmergency(em)}
                          style={{
                            padding: '14px',
                            borderRadius: '8px',
                            border: isSelected ? '2px solid #DC2626' : '1px solid #E2E8F0',
                            background: isSelected ? '#FFF5F5' : '#F8FAFC',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#DC2626' }} className="beacon-dot"></span>
                              <strong style={{ fontSize: '13px', color: '#DC2626' }}>{em.emergency_uid}</strong>
                            </div>
                            <span style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: '4px',
                              background: em.status === 'SOS Triggered' ? '#FEE2E2' : '#FEF3C7',
                              color: em.status === 'SOS Triggered' ? '#DC2626' : '#92400E'
                            }}>
                              {em.status}
                            </span>
                          </div>

                          <div style={{ fontSize: '13px', fontWeight: 700, color: '#17243A' }}>
                            {em.emergency_type} @ {em.location_name}
                          </div>

                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
                            Caller: <b>{em.contact_name}</b> • 📞 <a href={`tel:${em.contact_phone}`} style={{ color: '#2563EB', textDecoration: 'none', fontWeight: 600 }}>{em.contact_phone}</a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Incident Details & 5-Stage Status Controls */}
              {selectedEmergency ? (
                <div className="saas-card" style={{ padding: '18px', border: '1px solid #FECACA', background: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div>
                      <span style={{ fontSize: '10px', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Active Incident Focus
                      </span>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#17243A', margin: '2px 0 0' }}>
                        {selectedEmergency.emergency_uid} – {selectedEmergency.location_name}
                      </h3>
                    </div>

                    {/* Direct External Navigation Action */}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${selectedEmergency.latitude},${selectedEmergency.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        background: '#2563EB',
                        color: '#FFFFFF',
                        textDecoration: 'none',
                        fontSize: '11px',
                        fontWeight: 700,
                        boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)'
                      }}
                    >
                      <Navigation size={13} /> Open GPS
                    </a>
                  </div>

                  {/* Assignment Selectors */}
                  <div style={{ background: '#F8FAFC', padding: '12px 14px', borderRadius: '8px', border: '1px solid #E2E8F0', marginBottom: '14px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '3px' }}>
                          Assign Ambulance Unit
                        </label>
                        <input
                          type="text"
                          value={assignedVehicle}
                          onChange={(e) => setAssignedVehicle(e.target.value)}
                          placeholder="e.g. CHD-EMS-108-ALPHA"
                          style={{ width: '100%', padding: '7px 9px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '11px', fontWeight: 600 }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '3px' }}>
                          Destination Apex Hospital
                        </label>
                        <select
                          value={destHospital}
                          onChange={(e) => setDestHospital(e.target.value)}
                          style={{ width: '100%', padding: '7px 9px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '11px', fontWeight: 600 }}
                        >
                          {CHANDIGARH_HOSPITALS.map((h) => (
                            <option key={h.name} value={h.name}>{h.name} ({h.sector})</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '3px' }}>
                        Dispatch & Triage Notes
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Critical trauma, green corridor cleared on Jan Marg towards PGIMER..."
                        value={paramedicNotes}
                        onChange={(e) => setParamedicNotes(e.target.value)}
                        style={{ width: '100%', padding: '7px 9px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '11px' }}
                      />
                    </div>
                  </div>

                  {/* 5-STAGE SEQUENTIAL STATUS CONTROLS */}
                  <div>
                    <div style={{ fontSize: '10px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.04em' }}>
                      Emergency Dispatch Progression:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
                      <button
                        type="button"
                        disabled={emergencyUpdating}
                        onClick={() => handleUpdateEmergencyStatus(selectedEmergency.id, 'Acknowledged')}
                        style={{
                          padding: '8px 10px',
                          background: selectedEmergency.status === 'Acknowledged' ? '#D97706' : '#FEF3C7',
                          color: selectedEmergency.status === 'Acknowledged' ? '#FFFFFF' : '#92400E',
                          border: '1px solid #FDE68A',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        1. Acknowledge
                      </button>

                      <button
                        type="button"
                        disabled={emergencyUpdating}
                        onClick={() => handleUpdateEmergencyStatus(selectedEmergency.id, 'Ambulance Assigned')}
                        style={{
                          padding: '8px 10px',
                          background: selectedEmergency.status === 'Ambulance Assigned' ? '#2563EB' : '#DBEAFE',
                          color: selectedEmergency.status === 'Ambulance Assigned' ? '#FFFFFF' : '#1E40AF',
                          border: '1px solid #BFDBFE',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        2. Assign Unit
                      </button>

                      <button
                        type="button"
                        disabled={emergencyUpdating}
                        onClick={() => handleUpdateEmergencyStatus(selectedEmergency.id, 'En Route')}
                        style={{
                          padding: '8px 10px',
                          background: selectedEmergency.status === 'En Route' ? '#4F46E5' : '#E0E7FF',
                          color: selectedEmergency.status === 'En Route' ? '#FFFFFF' : '#3730A3',
                          border: '1px solid #C7D2FE',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        3. En Route
                      </button>

                      <button
                        type="button"
                        disabled={emergencyUpdating}
                        onClick={() => handleUpdateEmergencyStatus(selectedEmergency.id, 'Arrived')}
                        style={{
                          padding: '8px 10px',
                          background: selectedEmergency.status === 'Arrived' ? '#DB2777' : '#FCE7F3',
                          color: selectedEmergency.status === 'Arrived' ? '#FFFFFF' : '#9D174D',
                          border: '1px solid #FBCFE8',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        4. Mark Arrival
                      </button>

                      <button
                        type="button"
                        disabled={emergencyUpdating}
                        onClick={() => handleUpdateEmergencyStatus(selectedEmergency.id, 'Completed')}
                        style={{
                          padding: '8px 10px',
                          background: '#059669',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)'
                        }}
                      >
                        5. Complete Transfer ✓
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="saas-card" style={{ padding: '24px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                  Select an incident from the queue above to activate ambulance dispatch controls and hospital corridor routing.
                </div>
              )}
            </div>

            {/* Right Column: Live GIS Emergency Dispatch Map with Hospitals and Corridor Polyline */}
            <div className="saas-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '0.98rem', fontWeight: 800, color: '#17243A', margin: 0 }}>
                    Live Emergency Dispatch GIS Map
                  </h3>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>
                    Real-time incident beacons, apex trauma units (PGIMER, GMCH-32, GMSH-16), and recommended green corridors.
                  </span>
                </div>

                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  background: '#EFF6FF',
                  color: '#2563EB',
                  padding: '3px 8px',
                  borderRadius: '6px'
                }}>
                  Apex Destination: {destHospital.split(' ')[0]}
                </span>
              </div>

              <div style={{ flex: 1, minHeight: '460px' }}>
                <SafeRoutesMap
                  height="480px"
                  center={selectedEmergency ? [selectedEmergency.latitude, selectedEmergency.longitude] : [30.7333, 76.7794]}
                  zoom={13}
                  markers={[...emergencyPins, ...hospitalPins]}
                  routes={dispatchRoute}
                />
              </div>
            </div>
          </div>

          {/* Completed Emergency Transport & Response Audit Log Table */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#17243A', margin: 0 }}>
                  Completed Emergency Response Log ({emergencyHistory.length})
                </h3>
                <span style={{ fontSize: '11px', color: '#64748B' }}>Verified database audit trail of delivered patients and completed emergency transfers</span>
              </div>
              <span style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>
                ● Verified Database Records
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="saas-table">
                <thead>
                  <tr>
                    <th>Emergency UID</th>
                    <th>Incident Type</th>
                    <th>Incident Location</th>
                    <th>Caller Contact</th>
                    <th>Final Status</th>
                    <th>Delivered Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {emergencyHistory.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: '#64748B' }}>
                        No completed emergency transport records found.
                      </td>
                    </tr>
                  ) : (
                    emergencyHistory.map((h) => (
                      <tr key={h.id}>
                        <td style={{ fontWeight: 700, color: '#2563EB' }}>{h.emergency_uid}</td>
                        <td>{h.emergency_type}</td>
                        <td>{h.location_name}</td>
                        <td>{h.contact_name} ({h.contact_phone})</td>
                        <td>
                          <span style={{
                            background: '#DCFCE7',
                            color: '#065F46',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '11px'
                          }}>
                            {h.status}
                          </span>
                        </td>
                        <td style={{ color: '#64748B' }}>{new Date(h.updated_at).toLocaleTimeString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 6: BUDGET & REPAIRS
          ===================================================================== */}
      {authorityView === 'budget' && (
        <div>
          {/* Department Budgets */}
          <div className="kpi-grid">
            {budgetData?.department_budgets?.map((dept) => (
              <div key={dept.id} style={{ background: '#ffffff', borderRadius: '8px', padding: '16px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>{dept.department}</strong>
                  <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: 700 }}>{dept.fiscal_year}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
                  Allocated: <b>₹{(dept.total_allocated / 100000).toFixed(1)}L</b> • Spent: <b>₹{(dept.total_spent / 100000).toFixed(1)}L</b>
                </div>
                <div style={{ height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', marginTop: '8px' }}>
                  <div style={{ width: `${Math.min(100, dept.spent_pct)}%`, height: '100%', background: '#2563eb', borderRadius: '3px' }} />
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', textAlign: 'right' }}>
                  {dept.spent_pct}% utilized
                </div>
              </div>
            ))}
          </div>

          {/* Active Repair Projects + Add Repair Button */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Active Road Infrastructure Repair Projects ({budgetData?.active_repair_projects?.length || 0})
              </h3>
              <button
                onClick={() => setShowRepairModal(true)}
                style={{
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Plus size={14} /> New Repair Project
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569', background: '#f8fafc' }}>
                    <th style={{ padding: '8px 12px' }}>Project Title</th>
                    <th style={{ padding: '8px 12px' }}>Department</th>
                    <th style={{ padding: '8px 12px' }}>Location</th>
                    <th style={{ padding: '8px 12px' }}>Est. Cost</th>
                    <th style={{ padding: '8px 12px' }}>Actual Cost</th>
                    <th style={{ padding: '8px 12px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {budgetData?.active_repair_projects?.map((rp) => (
                    <tr key={rp.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>{rp.project_title}</td>
                      <td style={{ padding: '10px 12px' }}>{rp.department}</td>
                      <td style={{ padding: '10px 12px' }}>{rp.location_name}</td>
                      <td style={{ padding: '10px 12px' }}>₹{rp.estimated_cost?.toLocaleString()}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>₹{rp.actual_cost?.toLocaleString() || 0}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: rp.status === 'Completed' ? '#dcfce7' : '#fef3c7',
                          color: rp.status === 'Completed' ? '#166534' : '#d97706'
                        }}>
                          {rp.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 7: WEATHER ALERTS & BROADCAST
          ===================================================================== */}
      {authorityView === 'weather' && (
        <div className="split-layout-grid">
          {/* Live Open-Meteo & Broadcast Form */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              Broadcast Road Weather Advisory
            </h3>
            <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 14px 0' }}>
              Transmits dynamic speed advisories and weather warnings to citizen navigation engines.
            </p>

            {currentWeather && (
              <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '6px', marginBottom: '14px', fontSize: '11px', color: '#334155', border: '1px solid #e2e8f0' }}>
                <b>Live Chandigarh Weather:</b> {currentWeather.temperature_c}°C • {currentWeather.condition} • Visibility: {currentWeather.visibility_meters}m • Updated: {currentWeather.updated_at || 'Just now'}
              </div>
            )}

            <form onSubmit={handleBroadcastAlert}>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Advisory Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dense Fog Alert - Reduced Speed Limit"
                  value={newAlert.alert_title}
                  onChange={(e) => setNewAlert({ ...newAlert, alert_title: e.target.value })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Severity
                  </label>
                  <select
                    value={newAlert.severity}
                    onChange={(e) => setNewAlert({ ...newAlert, severity: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Condition Type
                  </label>
                  <select
                    value={newAlert.condition_type}
                    onChange={(e) => setNewAlert({ ...newAlert, condition_type: e.target.value })}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    <option value="Fog">Fog / Low Visibility</option>
                    <option value="Rain">Monsoon Rain / Waterlogging</option>
                    <option value="Storm">Storm / High Wind</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Affected Corridors (Comma-separated)
                </label>
                <input
                  type="text"
                  required
                  value={newAlert.affected_corridors}
                  onChange={(e) => setNewAlert({ ...newAlert, affected_corridors: e.target.value })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Speed & Driving Advisory
                </label>
                <textarea
                  rows={2}
                  required
                  value={newAlert.advisory_text}
                  onChange={(e) => setNewAlert({ ...newAlert, advisory_text: e.target.value })}
                  placeholder="Maintain 40 km/h speed limit and low beam headlights..."
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '9px',
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Send size={14} /> Broadcast Live Advisory
              </button>
            </form>
          </div>

          {/* Broadcasted Alerts List */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px 0' }}>
              Active Broadcasted Corridor Alerts ({weatherAlerts.length})
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {weatherAlerts.map((alert) => (
                <div key={alert.id} style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '12px', borderRadius: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '12px', color: '#92400e' }}>{alert.alert_title}</strong>
                    <span style={{ fontSize: '10px', background: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: '3px', fontWeight: 700 }}>
                      {alert.severity}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#78350f', marginBottom: '4px' }}>{alert.advisory_text}</div>
                  <div style={{ fontSize: '10px', color: '#b45309' }}>
                    Corridors: <b>{alert.affected_corridors.join(', ')}</b>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 8: AI RECOMMENDATIONS & PRIORITY SCORING
          ===================================================================== */}
      {authorityView === 'ai_insights' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Complete AI Decision Support & Safety Recommendations Module */}
          <SafetyInsightsSection
            insights={safetyInsights}
            datasetId={selectedDatasetId}
            severityFilter={severityFilter}
          />

          {/* AI Predictive Road Maintenance Priority Matrix */}
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Predictive Road Maintenance Priority Matrix
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Cross-referenced infrastructure repair priorities computed from collision volume, fatalities, and pavement distress reports.
                </p>
              </div>
              <span style={{ fontSize: '11px', fontWeight: 700, background: '#eff6ff', color: '#2563eb', padding: '3px 8px', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
                Engineering Priority Ranking
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '12px' }}>
              {budgetData?.ai_maintenance_priorities?.map((item) => (
                <div key={item.location} style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '13px', color: '#0f172a' }}>{item.location}</strong>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '4px',
                      background: item.priority_level === 'Critical' ? '#fee2e2' : '#fef3c7',
                      color: item.priority_level === 'Critical' ? '#dc2626' : '#d97706',
                      border: item.priority_level === 'Critical' ? '1px solid #fca5a5' : '1px solid #fcd34d'
                    }}>
                      Priority Score: {item.priority_score}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Crashes: <strong>{item.crashes}</strong> • Fatalities: <strong>{item.fatalities}</strong> • Est. Cost: <strong>₹{item.estimated_repair_cost?.toLocaleString() || 0}</strong>
                  </div>
                  </div>
                  <div style={{ fontSize: '12px', color: '#2563eb', fontWeight: 600, background: 'rgba(37, 99, 235, 0.05)', padding: '6px 10px', borderRadius: '4px', marginTop: '2px' }}>
                    Intervention: {item.recommended_action}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* New Repair Project Modal */}
      {showRepairModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(2px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{ background: '#ffffff', borderRadius: '8px', padding: '24px', width: '100%', maxWidth: '440px', border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Allocate New Road Repair Project
              </h3>
              <button onClick={() => setShowRepairModal(false)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleCreateRepair}>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Project Title
                </label>
                <input
                  type="text"
                  required
                  value={newRepair.project_title}
                  onChange={(e) => setNewRepair({ ...newRepair, project_title: e.target.value })}
                  placeholder="e.g. Asphalt Resurfacing & Crack Infill"
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Department
                </label>
                <select
                  value={newRepair.department}
                  onChange={(e) => setNewRepair({ ...newRepair, department: e.target.value })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                >
                  <option value="Municipal Corporation (MCC)">Municipal Corporation (MCC)</option>
                  <option value="Engineering Department (UT)">Engineering Department (UT)</option>
                  <option value="Electricity & Streetlights Dept">Electricity & Streetlights Dept</option>
                </select>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Location / Corridor
                </label>
                <input
                  type="text"
                  required
                  value={newRepair.location_name}
                  onChange={(e) => setNewRepair({ ...newRepair, location_name: e.target.value })}
                  placeholder="e.g. Tribune Chowk to Sector 32"
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Estimated Budget (₹)
                </label>
                <input
                  type="number"
                  required
                  value={newRepair.estimated_cost}
                  onChange={(e) => setNewRepair({ ...newRepair, estimated_cost: Number(e.target.value) })}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowRepairModal(false)}
                  style={{ padding: '7px 12px', background: '#f1f5f9', border: 'none', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '7px 14px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Confirm Allocation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
