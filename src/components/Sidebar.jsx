import React from 'react';
import {
  LayoutDashboard,
  BarChart2,
  AlertTriangle,
  FileSpreadsheet,
  MapPin,
  ChevronDown,
  X,
  ShieldCheck,
  Lightbulb,
  User,
  Shield,
  LogOut,
  LogIn,
  UserCheck,
  Layers,
  FileCheck,
  DollarSign,
  CloudSun,
  Navigation,
  Flame,
  FileText,
  Sparkles,
  ListFilter,
  Clock
} from 'lucide-react';

export default function Sidebar({
  isOpen,
  onClose,
  currentPortal = 'authority',
  onSelectPortal,
  activeView = 'overview',
  onSelectView,
  currentUser,
  onOpenAuthModal,
  onLogout
}) {
  // Navigation menus configured per portal role
  const authorityNav = [
    { id: 'overview', label: 'Overview', icon: Layers },
    { id: 'map', label: 'Live Operations Map', icon: MapPin },
    { id: 'analytics', label: 'Accident Analytics', icon: BarChart2 },
    { id: 'hazards', label: 'Hazard Reports', icon: AlertTriangle },
    { id: 'emergency', label: 'Emergency Dispatch', icon: Flame },
    { id: 'complaints', label: 'Complaints', icon: FileCheck },
    { id: 'budget', label: 'Budget & Repairs', icon: DollarSign },
    { id: 'weather', label: 'Weather Alerts', icon: CloudSun },
    { id: 'ai_insights', label: 'AI Recommendations', icon: Sparkles },
  ];

  const citizenNav = [
    { id: 'sos', label: 'Emergency SOS', icon: Flame, badge: 'SOS' },
    { id: 'hazards', label: 'Report Road Hazard', icon: AlertTriangle },
    { id: 'routes', label: 'Find Safer Route', icon: Navigation },
    { id: 'complaints', label: 'Track Complaint', icon: FileText },
    { id: 'weather', label: 'Weather Alerts', icon: CloudSun },
    { id: 'my_reports', label: 'My Reports', icon: ListFilter },
  ];

  let currentNavItems = authorityNav;
  if (currentPortal === 'citizen') currentNavItems = citizenNav;

  const handleItemClick = (id) => {
    if (onSelectView) {
      onSelectView(id);
    }
    if (onClose) {
      onClose();
    }
  };

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}

      <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`} style={{ background: '#101D35', borderRight: '1px solid #1E2D4A' }}>
        {/* Brand Header */}
        <div className="sidebar-header" style={{ borderBottom: '1px solid #1E2D4A', padding: '16px 18px' }}>
          <div className="sidebar-brand">
            <div className="sidebar-title-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                color: '#fff',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '14px',
                boxShadow: '0 2px 6px rgba(37, 99, 235, 0.35)'
              }}>
                SR
              </div>
              <div>
                <span className="sidebar-title" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#F8FAFC', letterSpacing: '-0.02em' }}>
                  SafeRoutes <span style={{ color: '#60A5FA', fontSize: '0.75rem', fontWeight: 700, background: 'rgba(96, 165, 250, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>2.0</span>
                </span>
                <div style={{ fontSize: '10px', color: '#94A3B8', fontWeight: 500 }}>Chandigarh Safety Grid</div>
              </div>
            </div>
          </div>

          <button className="sidebar-close-btn" onClick={onClose} aria-label="Close navigation" style={{ color: '#94A3B8' }}>
            <X size={16} />
          </button>
        </div>

        {/* SafeRoutes 2.0 Three-Portal Role Switcher */}
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #1E2D4A' }}>
          <div style={{ fontSize: '10px', color: '#64748B', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '8px' }}>
            Active Portal
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <button
              onClick={() => {
                onSelectPortal('authority');
                onSelectView('overview');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: currentPortal === 'authority' ? '1px solid #2563EB' : '1px solid transparent',
                background: currentPortal === 'authority' ? 'rgba(37, 99, 235, 0.20)' : 'transparent',
                color: currentPortal === 'authority' ? '#93C5FD' : '#94A3B8',
                fontWeight: currentPortal === 'authority' ? 700 : 500,
                fontSize: '12px',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s ease'
              }}
            >
              <Shield size={14} color={currentPortal === 'authority' ? '#60A5FA' : '#64748B'} />
              <span>Traffic Authority</span>
            </button>

            <button
              onClick={() => {
                onSelectPortal('citizen');
                onSelectView('sos');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: currentPortal === 'citizen' ? '1px solid #059669' : '1px solid transparent',
                background: currentPortal === 'citizen' ? 'rgba(5, 150, 105, 0.20)' : 'transparent',
                color: currentPortal === 'citizen' ? '#6EE7B7' : '#94A3B8',
                fontWeight: currentPortal === 'citizen' ? 700 : 500,
                fontSize: '12px',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s ease'
              }}
            >
              <User size={14} color={currentPortal === 'citizen' ? '#34D399' : '#64748B'} />
              <span>Citizen Portal</span>
            </button>
          </div>
        </div>

        {/* Clean Sidebar Navigation Items */}
        <div className="sidebar-nav-section" style={{ padding: '12px 14px', flex: 1, overflowY: 'auto' }}>
          <div className="nav-section-title" style={{ color: '#64748B', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '8px' }}>
            Workspaces
          </div>
          <nav className="sidebar-nav" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {currentNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: isActive ? '#1C3058' : 'transparent',
                    color: isActive ? '#FFFFFF' : '#94A3B8',
                    borderLeft: isActive ? '3px solid #2563EB' : '3px solid transparent',
                    fontWeight: isActive ? 600 : 400,
                    fontSize: '12px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.12s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                    <Icon size={15} color={isActive ? '#60A5FA' : '#64748B'} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span style={{ fontSize: '9px', fontWeight: 800, background: '#DC2626', color: '#fff', padding: '1px 6px', borderRadius: '10px' }}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Account Footer */}
        <div style={{ padding: '14px 16px', borderTop: '1px solid #1E2D4A', background: '#0B1527' }}>

          {currentUser ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    background: '#1e293b',
                    color: '#38bdf8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '11px'
                  }}>
                    {currentUser.full_name?.charAt(0) || 'U'}
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '110px' }}>
                      {currentUser.full_name}
                    </div>
                    <div style={{ fontSize: '10px', color: '#38bdf8', textTransform: 'capitalize' }}>
                      {currentUser.role}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    onClick={onOpenAuthModal}
                    title="Switch Account / Role"
                    style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: '4px' }}
                  >
                    <UserCheck size={14} />
                  </button>
                  <button
                    onClick={onLogout}
                    title="Sign Out"
                    style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                  >
                    <LogOut size={14} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              onClick={onOpenAuthModal}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '6px',
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                fontWeight: 600,
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              <LogIn size={14} /> Sign In / Switch Role
            </button>
          )}

          <div style={{ fontSize: '9px', color: '#475569', textAlign: 'center', marginTop: '8px' }}>
            SafeRoutes v2.0 • B.Tech CSE
          </div>
        </div>
      </aside>
    </>
  );
}
